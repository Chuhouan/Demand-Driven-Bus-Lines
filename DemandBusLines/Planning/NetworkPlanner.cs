using System;
using System.Collections.Generic;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public struct PlannedLine
    {
        public int FirstStop;
        public int StopCount;
        public float Flow;
        public float RunningDuration, CycleMeters;
        public float Span;
        public bool Feeder;
        public bool Express;
        public bool Connector;
        public Unity.Entities.Entity FixedHub;
        public int HubObservations;
        public int ServiceGroup;
        public int DayBuses;
        public int NightBuses;
        public int CoverageIndex;
        public RoutedTrip AnchorTrip;
        public bool DemandRoute;
    }

    // Builds the backbone: repeatedly claim the strongest unused corridor, grow it along
    // continuing high-flow roads, and place stops where people actually are. Unlike a coverage
    // sweep this spends the line budget on routes that carry commuting traffic.
    public sealed class NetworkPlanner : IDisposable
    {
        private int _nextSeed;
        private NativeArray<bool> _used;
        private NativeList<int> _seedOrder;
        private NativeList<int> _back;
        private NativeList<int> _forward;
        private NativeList<int> _chain;
        private NativeList<int> _returnLinks;
        private NativeList<int> _returnChain;
        private NativeList<RoadsideStop> _stops;
        private NativeList<PlannedLine> _lines;
        private readonly HashSet<(int, int)> _triedDemandPairs = new HashSet<(int, int)>();

        public NetworkPlanner()
        {
            _used = new NativeArray<bool>(1, Allocator.Persistent);
            _seedOrder = new NativeList<int>(4096, Allocator.Persistent);
            _back = new NativeList<int>(128, Allocator.Persistent);
            _forward = new NativeList<int>(128, Allocator.Persistent);
            _chain = new NativeList<int>(256, Allocator.Persistent);
            _returnLinks = new NativeList<int>(256, Allocator.Persistent);
            _returnChain = new NativeList<int>(256, Allocator.Persistent);
            _stops = new NativeList<RoadsideStop>(2048, Allocator.Persistent);
            _lines = new NativeList<PlannedLine>(64, Allocator.Persistent);
        }

        public NativeArray<PlannedLine> Lines => _lines.AsArray();
        public NativeArray<RoadsideStop> Stops => _stops.AsArray();

        internal void ClearRoutes()
        {
            _stops.Clear();
            _lines.Clear();
            _triedDemandPairs.Clear();
        }

        public void Build(RoadGraph graph, CorridorMap corridors, PlannerOptions options, NetworkScale scale, StopRegistry registry, PathSearch search, HashSet<int> hubs)
        {
            ClearRoutes();
            if (_used.Length != graph.LinkCount)
            {
                _used.Dispose();
                _used = new NativeArray<bool>(math.max(1, graph.LinkCount), Allocator.Persistent);
            }
            for (int i = 0; i < _used.Length; i++)
            {
                _used[i] = false;
            }

            RankSeeds(graph, corridors);
            _nextSeed = 0;
            ContinueBackbone(graph, corridors, options, scale, registry, search, hubs);
        }

        internal void ContinueBackbone(RoadGraph graph, CorridorMap corridors, PlannerOptions options,
            NetworkScale scale, StopRegistry registry, PathSearch search, HashSet<int> hubs)
        {
            int before = _lines.Length;
            float flowFloor = corridors.MaxFlow * math.saturate(options.BackboneFlowShare);
            float claimedFlow = 0f;

            while (_nextSeed < _seedOrder.Length && _lines.Length - before < options.MaxBackboneLines)
            {
                int seed = _seedOrder[_nextSeed++];
                if (_used[seed])
                {
                    continue;
                }
                float seedFlow = corridors.Flow(seed);
                if (seedFlow < flowFloor)
                {
                    _nextSeed = _seedOrder.Length;
                    break;
                }

                // The loop runs the corridor out and back, so the corridor may only use half the budget.
                float duration = 0f;
                GrowChain(graph, corridors, seed, scale.ChainBudget, ref duration);
                if (_chain.Length < 3)
                {
                    continue;
                }

                int firstStop = _stops.Length;
                int registryMark = registry.Count;
                StopPlacement.Append(_chain, graph, search, options, scale, registry, _stops, firstStop, hubs, corridors);

                // The return leg is pathfound rather than mirrored: on a one-way street the way
                // back runs over different roads, and a corridor that cannot close is not a line.
                int outboundEnd = _chain[_chain.Length - 1];
                int outboundStart = _chain[0];
                if (!search.Find(graph, outboundEnd, outboundStart, _returnLinks))
                {
                    _stops.ResizeUninitialized(firstStop);
                    registry.Rollback(registryMark);
                    continue;
                }
                graph.BuildChain(outboundEnd, _returnLinks, _returnChain);
                duration += graph.ChainDuration(_returnChain);
                StopPlacement.Append(_returnChain, graph, search, options, scale, registry, _stops, firstStop, hubs, corridors);
                StopPlacement.CloseLoop(_stops, firstStop, scale, registry);

                int stopCount = _stops.Length - firstStop;
                if (stopCount < options.MinStopsPerLine)
                {
                    // Not worth a line; drop the stops but keep the corridor claimed so a
                    // later seed cannot rebuild the same rejected span.
                    _stops.ResizeUninitialized(firstStop);
                    registry.Rollback(registryMark);
                    continue;
                }

                _lines.Add(new PlannedLine
                {
                    FirstStop = firstStop,
                    StopCount = stopCount,
                    Flow = seedFlow,
                    RunningDuration = duration,
                    Feeder = false
                });
                claimedFlow += seedFlow;
            }

            ModEntry.Log.Info($"Backbone: {_lines.Length} lines, {_stops.Length} stops, claimed flow {claimedFlow:F0}.");
        }

        private sealed class JourneyCorridor
        {
            public float Weight;
            public readonly List<RoutedTrip> Pairs = new List<RoutedTrip>();
        }

        internal void AddDemandRoutes(RoadGraph graph, CorridorMap corridors, PlannerOptions options,
            NetworkScale scale, StopRegistry registry, PathSearch search, HashSet<int> hubs, bool[] served = null,
            int auditCandidateLimit = 0, bool expand = false)
        {
            foreach (int _ in DemandRouteSteps(graph, corridors, options, scale, registry, search,
                hubs, served, auditCandidateLimit, expand)) { }
        }

        // Pause only between path searches. Never carry a temporary native buffer into another frame.
        internal IEnumerable<int> DemandRouteSteps(RoadGraph graph, CorridorMap corridors, PlannerOptions options,
            NetworkScale scale, StopRegistry registry, PathSearch search, HashSet<int> hubs, bool[] served = null,
            int auditCandidateLimit = 0, bool expand = false)
        {
            NativeArray<RoutedTrip> trips = corridors.Trips;
            float observedBonus = 0f;
            if (auditCandidateLimit > 0 && served != null)
            {
                float weight = 0f;
                int observations = 0;
                for (int i = 0; i < trips.Length; i++)
                {
                    if (served[i]) continue;
                    RoutedTrip trip = trips[i];
                    weight += trip.Day + trip.Night;
                    observations += trip.Observed;
                }
                if (observations > 0) observedBonus = 0.25f * weight / observations;
            }
            var activity = new Dictionary<int, float>();
            for (int i = 0; i < trips.Length; i++)
            {
                if (served != null && served[i]) continue;
                RoutedTrip trip = trips[i];
                WeightEndpoint(activity, trip, CandidateDemand(trip, observedBonus));
            }

            var seeds = new List<int>(activity.Keys);
            seeds.Sort((a, b) =>
            {
                int order = activity[b].CompareTo(activity[a]);
                return order != 0 ? order : a.CompareTo(b);
            });
            var anchors = new Dictionary<int, int>();
            using (var walked = new NativeList<int>(64, Allocator.Temp))
            {
                foreach (int seed in seeds)
                {
                    if (anchors.ContainsKey(seed)) continue;
                    search.WalkFromNode(graph, seed, 0.75f * scale.Reach, walked);
                    for (int i = 0; i < walked.Length; i++)
                    {
                        int node = walked[i];
                        if (activity.ContainsKey(node) && !anchors.ContainsKey(node)) anchors.Add(node, seed);
                    }
                }
            }
            yield return -1;

            var byPair = new Dictionary<(int, int), JourneyCorridor>();
            for (int i = 0; i < trips.Length; i++)
            {
                if (served != null && served[i]) continue;
                RoutedTrip trip = trips[i];
                int from = anchors[trip.From], to = anchors[trip.To];
                if (from == to) continue;
                var key = (math.min(from, to), math.max(from, to));
                if (!byPair.TryGetValue(key, out JourneyCorridor group))
                {
                    group = new JourneyCorridor();
                    byPair.Add(key, group);
                }
                group.Weight += CandidateDemand(trip, observedBonus);
                group.Pairs.Add(trip);
            }

            var ranked = new List<KeyValuePair<(int, int), JourneyCorridor>>(byPair);
            ranked.Sort((a, b) =>
            {
                int weight = b.Value.Weight.CompareTo(a.Value.Weight);
                return weight != 0 ? weight : a.Key.CompareTo(b.Key);
            });
            int initial = _lines.Length;
            int connectors = 0;
            int limit = auditCandidateLimit > 0 ? auditCandidateLimit :
                math.max(8, options.MaxBackboneLines * 3);
            int connectorLimit = expand ? limit : limit * 2 / 3;
            float connectorSpan = RouteQuality.ConnectorSpan(scale, graph.BlockLength);
            foreach (var entry in ranked)
            {
                if (_lines.Length - initial >= limit) break;
                JourneyCorridor group = entry.Value;
                group.Pairs.Sort((a, b) => CandidateDemand(b, observedBonus).CompareTo(CandidateDemand(a, observedBonus)));
                int checkedPairs = 0, added = 0;
                var demand = new Dictionary<int, float>();
                foreach (RoutedTrip trip in group.Pairs) WeightEndpoint(demand, trip, CandidateDemand(trip, observedBonus));
                float highest = 0f;
                foreach (float weight in demand.Values) highest = math.max(highest, weight);
                var normalized = new Dictionary<int, float>(demand.Count);
                foreach (var endpoint in demand)
                    normalized.Add(endpoint.Key, math.sqrt(endpoint.Value / highest));
                foreach (RoutedTrip trip in group.Pairs)
                {
                    if ((!expand && (added >= 2 || checkedPairs >= 6)) || _lines.Length - initial >= limit) break;
                    float span = math.distance(graph.NodePosition(trip.From), graph.NodePosition(trip.To));
                    bool connector = span >= connectorSpan;
                    if ((connector && connectors >= connectorLimit) ||
                        span < math.max(2f * graph.BlockLength, scale.StopSpacing)) continue;
                    if (!_triedDemandPairs.Add((math.min(trip.From, trip.To), math.max(trip.From, trip.To)))) continue;
                    checkedPairs++;
                    yield return -1;
                    if (!TryAddBetween(graph, corridors, options, scale, registry, search, hubs, trip,
                        group.Weight, connector, normalized)) continue;
                    added++;
                    if (connector) connectors++;
                }
            }
            string source = expand ? "additional OD pairs" : auditCandidateLimit > 0 ? "unserved proposal" :
                served == null ? "all demand" : "unserved demand";
            ModEntry.Log.Info($"Demand routes ({source}): {_lines.Length - initial} candidates from {ranked.Count} corridors, {connectors} long connections.");
        }

        private static float CandidateDemand(RoutedTrip trip, float observedBonus) =>
            trip.Day + trip.Night + observedBonus * trip.Observed;

        private static void WeightEndpoint(Dictionary<int, float> activity, RoutedTrip trip, float weight)
        {
            activity.TryGetValue(trip.From, out float departures);
            activity.TryGetValue(trip.To, out float arrivals);
            activity[trip.From] = departures + weight;
            activity[trip.To] = arrivals + weight;
        }

        private bool TryAddBetween(RoadGraph graph, CorridorMap corridors, PlannerOptions options,
            NetworkScale scale, StopRegistry registry, PathSearch search, HashSet<int> hubs,
            RoutedTrip trip, float flow, bool connector, Dictionary<int, float> demand)
        {
            int from = trip.From, to = trip.To;
            if (!search.Find(graph, from, to, _returnLinks)) return false;
            graph.BuildChain(from, _returnLinks, _chain);
            if (!search.Find(graph, to, from, _returnLinks)) return false;
            graph.BuildChain(to, _returnLinks, _returnChain);

            int first = _stops.Length;
            int mark = registry.Count;
            StopPlacement.Append(_chain, graph, search, options, scale, registry, _stops, first, hubs, corridors, demand);
            StopPlacement.Append(_returnChain, graph, search, options, scale, registry, _stops, first, hubs, corridors, demand);
            StopPlacement.CloseLoop(_stops, first, scale, registry);
            int count = _stops.Length - first;
            if (!connector && count < options.MinStopsPerLine &&
                _chain.Length + _returnChain.Length >= options.MinStopsPerLine)
            {
                _stops.ResizeUninitialized(first);
                registry.Rollback(mark);
                StopPlacement.Append(_chain, graph, search, options, scale, registry, _stops, first, hubs, corridors, demand, fillGaps: true);
                StopPlacement.Append(_returnChain, graph, search, options, scale, registry, _stops, first, hubs, corridors, demand, fillGaps: true);
                StopPlacement.CloseLoop(_stops, first, scale, registry);
                count = _stops.Length - first;
            }
            if (count < (connector ? 3 : options.MinStopsPerLine))
            {
                _stops.ResizeUninitialized(first);
                registry.Rollback(mark);
                return false;
            }

            _lines.Add(new PlannedLine { FirstStop = first, StopCount = count, Flow = flow,
                Connector = connector, AnchorTrip = trip, DemandRoute = true });
            return true;
        }

        private void RankSeeds(RoadGraph graph, CorridorMap corridors)
        {
            _seedOrder.Clear();
            for (int i = 0; i < graph.LinkCount; i++)
            {
                if (graph.Link(i).Open && corridors.Flow(i) > 0f)
                {
                    _seedOrder.Add(i);
                }
            }
            _seedOrder.Sort(new FlowComparer(corridors));
        }

        private struct FlowComparer : IComparer<int>
        {
            private CorridorMap _corridors;
            public FlowComparer(CorridorMap corridors) { _corridors = corridors; }
            public int Compare(int a, int b) => _corridors.Flow(b).CompareTo(_corridors.Flow(a));
        }

        private void Claim(RoadGraph graph, int link)
        {
            _used[link] = true;
            _used[graph.Link(link).Twin] = true;
        }

        // Grows a corridor in both directions from the seed link, preferring busy roads that
        // keep heading the same way so lines stay rideable instead of zig-zagging.
        private void GrowChain(RoadGraph graph, CorridorMap corridors, int seed, float maxLength, ref float duration)
        {
            RoadLink start = graph.Link(seed);
            Claim(graph, seed);

            _back.Clear();
            _forward.Clear();
            float length = start.Length;
            duration = graph.LinkDuration(seed);

            length += Extend(graph, corridors, start.From, start.To, maxLength - length, _back, ref duration, true);
            length += Extend(graph, corridors, start.To, start.From, maxLength - length, _forward, ref duration, false);

            _chain.Clear();
            for (int i = _back.Length - 1; i >= 0; i--)
            {
                _chain.Add(_back[i]);
            }
            _chain.Add(start.From);
            _chain.Add(start.To);
            for (int i = 0; i < _forward.Length; i++)
            {
                _chain.Add(_forward[i]);
            }
        }

        // Growing upstream walks the adjacency backwards, but the chain still has to travel
        // forwards over every link it contains. The link that will be driven is therefore the
        // twin of the one the adjacency offers, and that is the one whose direction and flow
        // decide whether the extension is legal. Straightness is unchanged: both the heading
        // and the candidate direction flip, so their dot product does not.
        private float Extend(RoadGraph graph, CorridorMap corridors, int from, int cameFrom, float budget, NativeList<int> nodes, ref float duration, bool backwards)
        {
            float added = 0f;
            int current = from;
            int previous = cameFrom;

            while (added < budget)
            {
                float3 here = graph.NodePosition(current);
                float3 heading = math.normalizesafe(here - graph.NodePosition(previous));

                int bestLink = -1;
                int bestNode = -1;
                float bestScore = 0f;
                int degree = graph.Degree(current);
                for (int slot = 0; slot < degree; slot++)
                {
                    int offered = graph.LinkAt(current, slot);
                    int candidate = graph.Link(offered).To;
                    int travel = backwards ? graph.Link(offered).Twin : offered;
                    if (_used[travel])
                    {
                        continue;
                    }
                    RoadLink link = graph.Link(travel);
                    if (!link.Open || candidate == previous || link.Length > budget - added)
                    {
                        continue;
                    }
                    float flow = corridors.Flow(travel);
                    if (flow <= 0f)
                    {
                        continue;
                    }
                    float3 direction = math.normalizesafe(graph.NodePosition(candidate) - here);
                    float straightness = math.clamp(math.dot(heading, direction), -1f, 1f);
                    float score = flow * (0.35f + 0.65f * math.max(0f, straightness));
                    if (score > bestScore)
                    {
                        bestScore = score;
                        bestLink = travel;
                        bestNode = candidate;
                    }
                }

                if (bestLink < 0)
                {
                    break;
                }

                Claim(graph, bestLink);
                nodes.Add(bestNode);
                added += graph.Link(bestLink).Length;
                duration += graph.LinkDuration(bestLink);
                previous = current;
                current = bestNode;
            }

            return added;
        }

        public void Dispose()
        {
            _used.Dispose();
            _seedOrder.Dispose();
            _back.Dispose();
            _forward.Dispose();
            _chain.Dispose();
            _returnLinks.Dispose();
            _returnChain.Dispose();
            _stops.Dispose();
            _lines.Dispose();
        }
    }
}
