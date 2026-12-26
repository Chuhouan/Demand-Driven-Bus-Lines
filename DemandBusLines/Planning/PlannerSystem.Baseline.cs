using System.Collections.Generic;
using Colossal.Entities;
using Colossal.Mathematics;
using DemandBusLines.Network;
using Game.Common;
using Game.Pathfind;
using Game.Prefabs;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private NetworkDesign.Baseline _baseline;
        private IEnumerator<int> _baselineWork;
        private Dictionary<Entity, BusSnapshot> _baselineRoutes;

        private sealed class BusSnapshot
        {
            public Entity[] Calls;
            public RoadsideStop[] Stops;
            public float[] Lengths;
            public bool Removable, Active, Day, Night;

            public bool Matches(BusSnapshot other)
            {
                if (Removable != other.Removable || Active != other.Active || Day != other.Day || Night != other.Night ||
                    (Calls == null) != (other.Calls == null) || (Stops == null) != (other.Stops == null) ||
                    (Lengths == null) != (other.Lengths == null)) return false;
                if (Calls == null) return true;
                if (Calls.Length != other.Calls.Length) return false;
                for (int i = 0; i < Calls.Length; i++)
                    if (Calls[i] != other.Calls[i]) return false;
                if (Stops == null) return true;
                if (Stops.Length != other.Stops.Length) return false;
                for (int i = 0; i < Stops.Length; i++)
                    if (Stops[i].Road != other.Stops[i].Road ||
                        math.distancesq(Stops[i].Position, other.Stops[i].Position) > 0.01f ||
                        (Lengths != null && math.abs(Lengths[i] - other.Lengths[i]) > 0.1f)) return false;
                return true;
            }
        }

        private void ClearBaseline()
        {
            _baselineWork?.Dispose();
            _baselineWork = null;
            _baseline = null;
            _baselineRoutes = null;
        }

        private void CaptureBaseline()
        {
            ClearBaseline();
            _baseline = new NetworkDesign.Baseline();
            _baselineRoutes = ReadBusNetwork();
            foreach (var route in _baselineRoutes.Values)
            {
                if (route.Lengths == null) _baseline.Skipped++;
                // Keep legible stop orders for duplicate detection even if a path
                // is currently broken. Do not credit their coverage.
                if (route.Stops != null)
                    _baseline.Routes.Add((route.Stops, route.Lengths, route.Removable));
            }
        }

        private bool PrepareBaselineStep()
        {
            if (_baseline == null) CaptureBaseline();
            if (_baselineWork == null)
            {
                if (_baseline.All != null) return true;
                _baselineWork = NetworkDesign.PrepareBaseline(_baseline, _graph, _search, _corridors.SelectionTrips,
                    _scale, _planOptions.MaxDetourRatio).GetEnumerator();
            }
            if (!Advance(ref _baselineWork)) return false;
            _baseline.Ranking = _corridors.RankingCosts(_baseline.All);
            ModEntry.Log.Info($"Existing bus network: {_baseline.Lines.Count} assessed, {_baseline.Skipped} unavailable.");
            return true;
        }

        internal bool IsExistingDuplicate(int id) =>
            _baseline != null && id >= 0 && id < _allLines.Length &&
            _baseline.Duplicate(_allLines[id], _allStops, false, _graph.BlockLength);

        // Match the preview's flat world x/z coordinates. This is explicitly a
        // stop-order diagram, not an invented drive path over roads or waterways.
        private object[] ExistingRoutesForMap()
        {
            if (_cityRebuildPreview || _baseline == null) return System.Array.Empty<object>();
            var routes = new List<object>(_baseline.Routes.Count);
            foreach (var route in _baseline.Routes)
            {
                if (route.Lengths == null) continue;
                var points = new int[2 * (route.Stops.Length + 1)];
                for (int i = 0; i <= route.Stops.Length; i++)
                {
                    var position = route.Stops[i % route.Stops.Length].Position;
                    points[2 * i] = (int)math.round(position.x);
                    points[2 * i + 1] = (int)math.round(position.z);
                }
                routes.Add(new { points, removable = route.Removable });
            }
            return routes.ToArray();
        }

        // Re-check native identities, ordered calls, player locks and measured legs.
        // The entity query order is not stable, even if no service has changed.
        internal bool IsRepeatableBaseline()
        {
            if (_baselineRoutes == null) return false;
            var current = ReadBusNetwork();
            if (_baselineRoutes.Count != current.Count) return false;
            foreach (var item in _baselineRoutes)
                if (!current.TryGetValue(item.Key, out var route) || !item.Value.Matches(route)) return false;
            return true;
        }

        private Dictionary<Entity, BusSnapshot> ReadBusNetwork()
        {
            var result = new Dictionary<Entity, BusSnapshot>();
            var generated = new HashSet<Entity>();
            foreach (Entity entity in _emitted) generated.Add(entity);
            var drafts = new HashSet<Entity>();
            foreach (var draft in _pendingRoutes) drafts.Add(draft.Key);
            using var routes = _routeQuery.ToEntityArray(Allocator.Temp);
            foreach (Entity entity in routes)
            {
                if (drafts.Contains(entity) || !EntityManager.HasComponent<TransportLine>(entity) ||
                    !EntityManager.TryGetComponent(entity, out PrefabRef prefab) ||
                    !EntityManager.TryGetComponent(prefab.m_Prefab, out TransportLineData data) ||
                    data.m_TransportType != TransportType.Bus || data.m_CargoTransport) continue;
                var route = EntityManager.GetComponentData<Route>(entity);
                var snapshot = new BusSnapshot
                {
                    Removable = _cityRebuildPreview || (generated.Contains(entity) && !IsProtectedRoute(entity)),
                    Active = (route.m_Flags & RouteFlags.Complete) != 0 &&
                             !RouteUtils.CheckOption(route, RouteOption.Inactive),
                    Day = RouteUtils.CheckOption(route, RouteOption.Day),
                    Night = RouteUtils.CheckOption(route, RouteOption.Night),
                    Calls = ReadCalls(entity)
                };
                result.Add(entity, snapshot);
                if (snapshot.Calls != null) ReadNativeLegs(entity, snapshot);
            }
            return result;
        }

        private void ReadNativeLegs(Entity entity, BusSnapshot snapshot)
        {
            var points = EntityManager.GetBuffer<RouteWaypoint>(entity, true);
            var stops = new List<RoadsideStop>();
            var starts = new List<int>();
            for (int j = 0; j < points.Length; j++)
            {
                if (!EntityManager.TryGetComponent(points[j].m_Waypoint, out Connected call)) continue;
                if (!ReadRoadsideStop(call.m_Connected, out var site)) return;
                stops.Add(site);
                starts.Add(j);
            }
            if (stops.Count < 2) return;
            snapshot.Stops = stops.ToArray();
            if (!snapshot.Active || !EntityManager.TryGetBuffer(entity, true, out DynamicBuffer<RouteSegment> segments) ||
                segments.Length != points.Length) return;
            var lengths = new float[stops.Count];
            // A line may start with via points. Fold every native segment into its
            // preceding passenger call, including the final leg through index zero.
            for (int j = 0; j < starts.Count; j++)
            {
                int end = j + 1 == starts.Count ? starts[0] + points.Length : starts[j + 1];
                for (int k = starts[j]; k < end; k++)
                {
                    Entity leg = segments[k % points.Length].m_Segment;
                    if (!EntityManager.TryGetComponent(leg, out PathInformation path) ||
                        (path.m_State & (PathFlags.Pending | PathFlags.Obsolete | PathFlags.CachedObsolete |
                                         PathFlags.Scheduled | PathFlags.Failed)) != 0 ||
                        !math.isfinite(path.m_Distance) || path.m_Distance < 0f) return;
                    lengths[j] += path.m_Distance;
                }
                if (lengths[j] <= 0f) return;
            }
            snapshot.Lengths = lengths;
        }

        private bool ReadRoadsideStop(Entity stop, out RoadsideStop site)
        {
            site = default;
            // Never project an unsupported station onto a street across a barrier.
            if (!EntityManager.TryGetComponent(stop, out Game.Objects.Attached attached) ||
                !EntityManager.TryGetComponent(stop, out Game.Objects.Transform transform) ||
                !EntityManager.TryGetComponent(attached.m_Parent, out Game.Net.Curve road) ||
                EntityManager.HasComponent<Deleted>(attached.m_Parent) ||
                EntityManager.HasComponent<Destroyed>(attached.m_Parent) || road.m_Length <= 0f) return false;
            float3 position = transform.m_Position;
            MathUtils.DistanceSquared(road.m_Bezier, position, out float t);
            float3 center = MathUtils.Position(road.m_Bezier, t);
            float2 side = math.normalizesafe(position.xz - center.xz);
            site = new RoadsideStop
            {
                Road = attached.m_Parent, Position = position, RoadFraction = t, RoadCenter = center,
                Outward = new float3(side.x, 0f, side.y),
                // Measured legs never query travel links. Walking uses road + fraction.
                TravelLink = -1
            };
            return _graph.TryStopRoad(site, out _, out _, out _);
        }
    }
}
