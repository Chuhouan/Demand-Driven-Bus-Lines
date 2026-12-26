using System;
using System.Collections.Generic;
using System.Diagnostics;
using DemandBusLines.Demand;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public struct RoutedTrip
    {
        public int From, To, Observed, Component;
        public float Day, Night, DirectLength, OriginAccess, DestinationAccess;
    }

    public sealed class CorridorMap : IDisposable
    {
        private struct AccessPair
        {
            public float OriginWalk, DestinationWalk, Day, Night;
            public float3 Origin;
            public int Observed;
        }

        private struct RoadPair
        {
            public int From, To, Observed;
            public float Day, Night, AccessFrom, AccessTo;
            public List<AccessPair> Buildings;
            public float Weight => Day + Night;
        }

        private NativeArray<float> _linkFlow;
        private NativeArray<float4> _nodeDemand;
        private NativeList<RoutedTrip> _trips;
        private NativeList<RoutedTrip> _selectionTrips;
        private readonly List<int> _selectionStart = new List<int>();
        private List<RoadPair> _ordered;
        private readonly HashSet<int> _destinations = new HashSet<int>();
        private int _cursor, _routedObserved, _oneWayBlocked, _unresolved, _disconnected, _shortTrips;
        private int _originEnd, _reconnected;
        private bool _hasTree;
        private int _split, _outside, _missing, _beyondReach, _fromOnly, _toOnly, _both, _excluded, _walkIns, _nearby;
        private readonly Dictionary<float3, int> _missedOrigins = new Dictionary<float3,int>();
        internal IReadOnlyDictionary<float3, int> MissedOrigins => _missedOrigins;
        // A road pair can combine journeys from many different buildings.
        // Keep the original locations linked to the final coverage mask.
        private readonly List<(int Trip, int Detail, float3 Position, int Count)> _origins =
            new List<(int, int, float3, int)>();
        internal Dictionary<float3, (int Served, int Missed)> MapOrigins(bool[] included)
        {
            var result = new Dictionary<float3, (int Served, int Missed)>();
            bool detailed = included != null && included.Length == _selectionTrips.Length;
            foreach (var missed in _missedOrigins) result[missed.Key] = (0, missed.Value);
            foreach (var origin in _origins)
            {
                result.TryGetValue(origin.Position, out var totals);
                int index = detailed ? origin.Detail : origin.Trip;
                if (included != null && index < included.Length && included[index])
                    totals.Served += origin.Count;
                else
                    totals.Missed += origin.Count;
                result[origin.Position] = totals;
            }
            return result;
        }
        internal int NoAccess => _unresolved;
        internal int Shared => _shortTrips;
        internal int Separate => _disconnected;
        internal int NoDrive => _oneWayBlocked;
        internal int Excluded => _excluded;
        private void Miss(float3 position, int count)
        {
            if (count <= 0) return;
            _missedOrigins.TryGetValue(position, out int prior);
            _missedOrigins[position] = prior + count;
        }

        public float UnroutedWeight { get; private set; }
        public int ObservedTotal { get; private set; }
        internal int RoutedObserved => _routedObserved;
        internal int CheckedPairs => _ordered == null ? 0 : _cursor;
        internal int PairsToCheck => _ordered?.Count ?? 0;
        internal float Progress => _ordered == null || _ordered.Count == 0 ? 1f : (float)_cursor / _ordered.Count;

        public CorridorMap()
        {
            _linkFlow = new NativeArray<float>(1, Allocator.Persistent);
            _nodeDemand = new NativeArray<float4>(1, Allocator.Persistent);
            _trips = new NativeList<RoutedTrip>(600, Allocator.Persistent);
            _selectionTrips = new NativeList<RoutedTrip>(600, Allocator.Persistent);
        }

        public float MaxFlow { get; private set; }
        public float MaxStopDemand { get; private set; }
        public NativeArray<RoutedTrip> Trips => _trips.AsArray();
        // Keep the high-volume route search on one row per road pair. Only final
        // selection and existing-network comparisons need each building's access.
        internal NativeArray<RoutedTrip> SelectionTrips => _selectionTrips.AsArray();
        internal NativeArray<RoutedTrip> TripsForMask(bool[] mask) =>
            mask != null && mask.Length == _selectionTrips.Length ? SelectionTrips : Trips;

        // The recommendation pass uses coarse road pairs. If even one building is
        // outside the baseline, leave that road pair eligible for improvements.
        internal float[] RankingCosts(float[] detailed)
        {
            if (detailed.Length == _trips.Length) return detailed;
            var costs = new float[_trips.Length];
            for (int i = 0; i < costs.Length; i++)
            {
                int end = i + 1 < costs.Length ? _selectionStart[i + 1] : detailed.Length;
                for (int k = _selectionStart[i]; k < end; k++)
                    costs[i] = math.max(costs[i], detailed[k]);
            }
            return costs;
        }

        public float Flow(int link) => _linkFlow[link];
        public float StopDemand(int node) => _nodeDemand[node].w;
        public float3 StopDemandPosition(int node, float3 fallback) =>
            _nodeDemand[node].w > 0f ? _nodeDemand[node].xyz / _nodeDemand[node].w : fallback;

        internal void Begin(RoadGraph graph, PathSearch search, OdMatrix od, float reach,
            float preferredObservedShare = 0.8f, Dictionary<Entity, StreetAccess> capturedAccess = null)
        {
            if (_linkFlow.Length != graph.LinkCount)
            {
                _linkFlow.Dispose();
                _linkFlow = new NativeArray<float>(graph.LinkCount, Allocator.Persistent);
            }
            for (int i = 0; i < _linkFlow.Length; i++) _linkFlow[i] = 0f;
            if (_nodeDemand.Length != graph.NodeCount)
            {
                _nodeDemand.Dispose();
                _nodeDemand = new NativeArray<float4>(graph.NodeCount, Allocator.Persistent);
            }
            for (int i = 0; i < _nodeDemand.Length; i++) _nodeDemand[i] = default;
            MaxFlow = 0f;
            MaxStopDemand = 0f;
            _trips.Clear();
            _selectionTrips.Clear();
            _selectionStart.Clear();

            float confidence = math.saturate(od.Observed / math.max(64f, 0.008f * od.Scheduled));
            float share = math.saturate(preferredObservedShare) * confidence;
            float observedWeight = od.ObservedWeight > 0f
                ? (od.Scheduled > 0f ? share * od.Scheduled / od.ObservedWeight : 1f) : 0f;
            float scheduledWeight = 1f - share;
            var access = capturedAccess ?? new Dictionary<Entity, StreetAccess>();
            access.Clear();
            var alternateAccess = new Dictionary<Entity, Dictionary<int, (int Node, float Distance)>>();
            var pairs = new Dictionary<(int From, int To), RoadPair>();
            using var walked = new NativeList<int>(128, Allocator.Temp);
            _cursor = _routedObserved = _oneWayBlocked = _unresolved = _disconnected = _shortTrips = 0;
            _originEnd = _reconnected = 0;
            _hasTree = false;
            ObservedTotal = od.Recorded;
            _split = _outside = _missing = _beyondReach = _fromOnly = _toOnly = _both = _walkIns = _nearby = 0;
            _excluded = od.Recorded - od.Observed;
            _missedOrigins.Clear();
            _origins.Clear();
            foreach (var item in od.ExcludedOrigins) Miss(item.Key, item.Value);
            UnroutedWeight = 0f;
            foreach (OdPair pair in od.Pairs)
            {
                int observed = pair.ObservedDay + pair.ObservedNight;
                float day = scheduledWeight * pair.Day + observedWeight * pair.ObservedDayWeight;
                float night = scheduledWeight * pair.Night + observedWeight * pair.ObservedNightWeight;
                float weight = day + night;
                var origin = Resolve(graph, pair.Origin, reach, access);
                var destination = Resolve(graph, pair.Destination, reach, access);
                int from = origin.Node, to = destination.Node;
                if (weight <= 0f)
                {
                    _excluded += observed;
                    Miss(pair.Origin.Position, observed);
                    continue;
                }
                if (from < 0 || to < 0)
                {
                    _unresolved += observed;
                    if (from < 0 && to < 0) _both += observed;
                    else if (from < 0) _fromOnly += observed;
                    else _toOnly += observed;
                    if (origin.Kind == AccessKind.Outside || destination.Kind == AccessKind.Outside) _outside += observed;
                    else if (origin.Kind == AccessKind.Missing || destination.Kind == AccessKind.Missing) _missing += observed;
                    else if (origin.Kind == AccessKind.BeyondReach || destination.Kind == AccessKind.BeyondReach) _beyondReach += observed;
                    Miss(pair.Origin.Position, observed);
                    UnroutedWeight += weight;
                    continue;
                }
                if (origin.Kind == AccessKind.Walk || destination.Kind == AccessKind.Walk) _walkIns += observed;
                if (origin.Kind == AccessKind.Nearby || destination.Kind == AccessKind.Nearby) _nearby += observed;
                float fromDistance = origin.Walk, toDistance = destination.Walk;
                if (from == to && StreetAccess.SplitSharedAccess(graph, origin, destination,
                    ref from, ref to, ref fromDistance, ref toDistance)) _split += observed;
                if (!graph.ShareComponent(from, to))
                {
                    var origins = AccessByComponent(graph, search, walked, pair.Origin.Building, from, fromDistance, reach, alternateAccess);
                    var destinations = AccessByComponent(graph, search, walked, pair.Destination.Building, to, toDistance, reach, alternateAccess);
                    float best = float.PositiveInfinity;
                    foreach (var originOption in origins)
                    {
                        if (!destinations.TryGetValue(originOption.Key, out var destinationOption) || originOption.Value.Node == destinationOption.Node) continue;
                        float distance = originOption.Value.Distance + destinationOption.Distance;
                        if (distance >= best) continue;
                        best = distance;
                        (from, fromDistance) = originOption.Value;
                        (to, toDistance) = destinationOption;
                    }
                    if (float.IsPositiveInfinity(best)) { _disconnected += observed; Miss(pair.Origin.Position, observed); UnroutedWeight += weight; continue; }
                    _reconnected += observed;
                }
                if (from == to) { _shortTrips += observed; Miss(pair.Origin.Position, observed); UnroutedWeight += weight; continue; }
                var key = (from, to);
                if (!pairs.TryGetValue(key, out RoadPair roadPair)) roadPair = new RoadPair { From = from, To = to };
                roadPair.Day += day;
                roadPair.Night += night;
                roadPair.Observed += observed;
                if (roadPair.Buildings == null) roadPair.Buildings = new List<AccessPair>(1);
                roadPair.Buildings.Add(new AccessPair { OriginWalk = fromDistance, DestinationWalk = toDistance,
                    Origin = pair.Origin.Position, Day = day, Night = night, Observed = observed });
                roadPair.AccessFrom += weight * fromDistance;
                roadPair.AccessTo += weight * toDistance;
                pairs[key] = roadPair;
                _nodeDemand[from] += new float4(pair.Origin.Position * weight, weight);
                _nodeDemand[to] += new float4(pair.Destination.Position * weight, weight);
            }
            for (int i = 0; i < _nodeDemand.Length; i++) MaxStopDemand = math.max(MaxStopDemand, _nodeDemand[i].w);

            _ordered = new List<RoadPair>(pairs.Values);
            _ordered.Sort((a, b) =>
            {
                int order = a.From.CompareTo(b.From);
                return order != 0 ? order : a.To.CompareTo(b.To);
            });
        }

        internal bool Step(RoadGraph graph, PathSearch search, double milliseconds = 6)
        {
            long start = Stopwatch.GetTimestamp();
            using var path = new NativeList<int>(256, Allocator.Temp);
            while (_cursor < _ordered.Count)
            {
                if ((Stopwatch.GetTimestamp() - start) * 1000d / Stopwatch.Frequency >= milliseconds) return false;
                RoadPair pair = _ordered[_cursor];
                if (_cursor == _originEnd)
                {
                    _originEnd++;
                    while (_originEnd < _ordered.Count && _ordered[_originEnd].From == pair.From) _originEnd++;
                    _hasTree = _originEnd - _cursor >= 12;
                    if (_hasTree)
                    {
                        _destinations.Clear();
                        for (int index = _cursor; index < _originEnd; index++) _destinations.Add(_ordered[index].To);
                        search.FindFrom(graph, pair.From, _destinations);
                    }
                }
                _cursor++;
                bool reachable = _hasTree ? search.ReadPathFrom(graph, pair.From, pair.To, path) :
                    search.Find(graph, pair.From, pair.To, path);
                if (!reachable || path.Length == 0)
                {
                    _oneWayBlocked += pair.Observed;
                    foreach (var building in pair.Buildings) Miss(building.Origin, building.Observed);
                    UnroutedWeight += pair.Weight;
                    continue;
                }

                float weight = pair.Weight;
                if (weight <= 0f) continue;
                float length = 0f;
                for (int j = 0; j < path.Length; j++)
                {
                    int index = path[j];
                    RoadLink link = graph.Link(index);
                    length += link.Length;
                    _linkFlow[index] += weight;
                    if (graph.Link(link.Twin).Open) _linkFlow[link.Twin] += weight;
                    MaxFlow = math.max(MaxFlow, math.max(_linkFlow[index], _linkFlow[link.Twin]));
                }
                if (length <= 0f)
                {
                    _oneWayBlocked += pair.Observed;
                    foreach (var building in pair.Buildings) Miss(building.Origin, building.Observed);
                    UnroutedWeight += pair.Weight;
                    continue;
                }
                var trip = new RoutedTrip { From = pair.From, To = pair.To, Component = graph.ComponentOf(pair.From),
                    Day = pair.Day, Night = pair.Night, Observed = pair.Observed, DirectLength = length,
                    OriginAccess = pair.AccessFrom / weight, DestinationAccess = pair.AccessTo / weight };
                AddBuildingAccess(pair.Buildings, trip);
                _trips.Add(trip);
                _routedObserved += pair.Observed;
            }

            ModEntry.Log.Info($"Journey corridors: all {_ordered.Count} road-access pairs checked, {_trips.Length} routable; {_routedObserved}/{ObservedTotal} observed journeys represented; {_reconnected} changed access through pedestrian links. Outside routing: {_unresolved} without street access, {_shortTrips} with same access node, {_disconnected} across road components, {_oneWayBlocked} without a road path.");
            int accounted = _routedObserved + _unresolved + _disconnected + _shortTrips + _oneWayBlocked + _excluded;
            ModEntry.Log.Info($"Demand reconciliation: {accounted}/{ObservedTotal} observed. Access failures: origin only {_fromOnly}, destination only {_toOnly}, both {_both}. By cause: external {_outside}, removed {_missing}, beyond walking network/reach {_beyondReach}, no matching street {_unresolved-_outside-_missing-_beyondReach}. Walk access {_walkIns}, proximity estimate {_nearby}, alternate frontage {_split}, excluded by preferences {_excluded}.");
            ModEntry.Log.Info($"Doorstep access: {_selectionTrips.Length} distinct walk pairs share {_trips.Length} road paths for final comparisons.");
            _ordered = null;
            return true;
        }

        private void AddBuildingAccess(List<AccessPair> buildings, RoutedTrip road)
        {
            _selectionStart.Add(_selectionTrips.Length);
            // Collapse only exactly equal walks on both sides. Older snapshots
            // often use zero for every offset, so this avoids expanding them.
            if (buildings.Count > 1) buildings.Sort(CompareWalks);
            int i = 0;
            while (i < buildings.Count)
            {
                var trip = road;
                trip.OriginAccess = buildings[i].OriginWalk;
                trip.DestinationAccess = buildings[i].DestinationWalk;
                trip.Observed = 0;
                trip.Day = trip.Night = 0f;
                do
                {
                    var building = buildings[i++];
                    trip.Observed += building.Observed;
                    trip.Day += building.Day;
                    trip.Night += building.Night;
                    if (building.Observed > 0)
                        _origins.Add((_trips.Length, _selectionTrips.Length, building.Origin, building.Observed));
                } while (i < buildings.Count && buildings[i].OriginWalk == trip.OriginAccess &&
                    buildings[i].DestinationWalk == trip.DestinationAccess);
                _selectionTrips.Add(trip);
            }
        }

        private static int CompareWalks(AccessPair a, AccessPair b)
        {
            int order = a.OriginWalk.CompareTo(b.OriginWalk);
            return order != 0 ? order : a.DestinationWalk.CompareTo(b.DestinationWalk);
        }

        private static Dictionary<int, (int Node, float Distance)> AccessByComponent(RoadGraph graph, PathSearch search,
            NativeList<int> walked, Entity building, int start, float distance, float reach,
            Dictionary<Entity, Dictionary<int, (int Node, float Distance)>> cache)
        {
            if (cache.TryGetValue(building, out var known)) return known;
            var result = new Dictionary<int, (int Node, float Distance)> { [graph.ComponentOf(start)] = (start, distance) };
            search.WalkFromNode(graph, start, math.max(0f, reach - distance), walked);
            for (int i = 0; i < walked.Length; i++)
            {
                int node = walked[i];
                float access = distance + search.ReachedCost(node);
                int component = graph.ComponentOf(node);
                if (!result.TryGetValue(component, out var prior) || access < prior.Distance)
                    result[component] = (node, access);
            }
            cache.Add(building, result);
            return result;
        }

        private static StreetAccess Resolve(RoadGraph graph, JourneyEndpoint endpoint, float reach, Dictionary<Entity, StreetAccess> cache)
        {
            if (cache.TryGetValue(endpoint.Building, out var existing)) return existing;
            var access = graph.ResolveStreetAccess(endpoint.Building, endpoint.Position, reach);
            cache.Add(endpoint.Building, access);
            return access;
        }

        public void Dispose()
        {
            _linkFlow.Dispose();
            _nodeDemand.Dispose();
            _trips.Dispose();
            _selectionTrips.Dispose();
        }
    }
}
