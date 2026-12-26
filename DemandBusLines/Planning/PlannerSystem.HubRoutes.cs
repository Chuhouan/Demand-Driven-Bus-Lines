using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Colossal.Mathematics;
using DemandBusLines.Demand;
using DemandBusLines.Network;
using Game.Buildings;
using Game.Common;
using Game.Objects;
using Game.Prefabs;
using Game.Routes;
using Game.UI;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private HashSet<string> _selectedHubs = new HashSet<string>();
        private readonly List<object> _hubResults = new List<object>();

        private struct PassengerHub
        {
            public Entity Building;
            public string Kind;
            public string Id => $"{Building.Index}:{Building.Version}:{Kind}";
        }

        private List<PassengerHub> FindSelectableHubs()
        {
            using var stops = _hubQuery.ToEntityArray(Allocator.Temp);
            var hubs = new List<PassengerHub>();
            var seen = new HashSet<string>();
            foreach (Entity stop in stops)
            {
                if (!EntityManager.TryGetComponent(stop, out PrefabRef prefab) ||
                    !EntityManager.TryGetComponent(prefab.m_Prefab, out TransportStopData data) ||
                    !data.m_PassengerTransport) continue;
                string kind;
                switch (data.m_TransportType)
                {
                    case TransportType.Airplane: kind = "airport"; break;
                    case TransportType.Ship:
                    case TransportType.Ferry: kind = "port"; break;
                    case TransportType.Train: kind = "rail"; break;
                    default: continue;
                }
                Entity root = stop;
                Entity building = Entity.Null;
                for (int level = 0; level < 16 && root != Entity.Null; level++)
                {
                    if (EntityManager.HasComponent<Building>(root)) building = root;
                    if (!EntityManager.TryGetComponent(root, out Owner owner) || owner.m_Owner == root) break;
                    root = owner.m_Owner;
                }
                if (building == Entity.Null || !EntityManager.HasComponent<Transform>(building) ||
                    EntityManager.HasComponent<Deleted>(building) || EntityManager.HasComponent<Destroyed>(building) ||
                    EntityManager.HasComponent<Game.Tools.Temp>(building) ||
                    EntityManager.HasComponent<Game.Objects.OutsideConnection>(building)) continue;
                var hub = new PassengerHub { Building = building, Kind = kind };
                if (seen.Add(hub.Id)) hubs.Add(hub);
            }
            return hubs;
        }

        internal void LocateHub(string id)
        {
            foreach (var hub in FindSelectableHubs())
            {
                if (hub.Id != id || !EntityManager.HasComponent<Transform>(hub.Building)) continue;
                var camera = World.GetExistingSystemManaged<Game.Rendering.CameraUpdateSystem>();
                if (camera?.gamePlayController == null) return;
                camera.gamePlayController.pivot = EntityManager.GetComponentData<Transform>(hub.Building).m_Position;
                camera.activeCameraController = camera.gamePlayController;
                return;
            }
        }

        internal object[] ReadHubChoices() => FindSelectableHubs()
            .Select(hub =>
            {
                float3 position = EntityManager.GetComponentData<Transform>(hub.Building).m_Position;
                return new { id = hub.Id, kind = hub.Kind, name = DisplayHubName(hub.Building),
                    x = math.round(position.x), z = math.round(position.z) };
            })
            .OrderBy(hub => hub.kind).ThenBy(hub => hub.name).ThenBy(hub => hub.id)
            .Cast<object>().ToArray();

        private string DisplayHubName(Entity building)
        {
            var names = World.GetExistingSystemManaged<NameSystem>();
            if (names != null && names.TryGetCustomName(building, out string customName)) return customName;
            return names?.GetRenderedLabelName(building) ?? string.Empty;
        }

        private void AddSelectedHubRoutes(PlannerOptions options)
        {
            if (_selectedHubs.Count == 0) return;
            int first = _allLines.Length;
            var chosen = FindSelectableHubs().Where(hub => _selectedHubs.Contains(hub.Id)).ToList();
            var observedByBuilding = new Dictionary<Entity, Dictionary<int, int>>();
            foreach (var hub in chosen) observedByBuilding.TryAdd(hub.Building, new Dictionary<int, int>());
            var access = new Dictionary<Entity, int>();
            foreach (OdPair pair in _sampler.Od.Pairs)
            {
                int observed = pair.ObservedDay + pair.ObservedNight;
                if (observed <= 0) continue;
                if (observedByBuilding.TryGetValue(pair.Origin.Building, out var departures))
                    AddObservedEndpoint(departures, pair.Destination, observed, access);
                if (observedByBuilding.TryGetValue(pair.Destination.Building, out var arrivals))
                    AddObservedEndpoint(arrivals, pair.Origin, observed, access);
            }
            var found = new HashSet<string>();
            foreach (var hub in chosen)
            {
                found.Add(hub.Id);
                var demand = observedByBuilding[hub.Building];
                string status = demand.Count == 0 ? "noObservedHubTrips"
                    : TryBuildHubRoute(hub, demand, options) ? "hubRouteReady" : "noHubRoadRoute";
                _hubResults.Add(new { id = hub.Id, name = DisplayHubName(hub.Building), status });
            }
            foreach (string id in _selectedHubs)
                if (!found.Contains(id)) _hubResults.Add(new { id, name = "", status = "hubGone" });
            MeasurePreviewLegs(first);
        }

        private void AddObservedEndpoint(Dictionary<int, int> demand, JourneyEndpoint endpoint, int observed,
            Dictionary<Entity, int> access)
        {
            if (!access.TryGetValue(endpoint.Building, out int node))
            {
                node = _graph.ResolveBuildingAccess(endpoint.Building, endpoint.Position, _scale.Reach);
                access.Add(endpoint.Building, node);
            }
            if (node < 0) return;
            demand.TryGetValue(node, out int count);
            demand[node] = count + observed;
        }

        private bool TryBuildHubRoute(PassengerHub hub, Dictionary<int, int> observed, PlannerOptions options)
        {
            Building building = EntityManager.GetComponentData<Building>(hub.Building);
            float3 position = EntityManager.GetComponentData<Transform>(hub.Building).m_Position;
            if (!EntityManager.TryGetComponent(building.m_RoadEdge, out Game.Net.Curve frontage) ||
                !EntityManager.TryGetComponent(building.m_RoadEdge, out Game.Net.Edge edge)) return false;
            float t = math.saturate(building.m_CurvePosition);
            position = MathUtils.Position(frontage.m_Bezier, t);
            bool hasStart = _graph.TryFindNode(edge.m_Start, out int startNode);
            bool hasEnd = _graph.TryFindNode(edge.m_End, out int endNode);
            using var access = new NativeList<int>(64, Allocator.Temp);
            using var nearby = new NativeList<int>(64, Allocator.Temp);
            _graph.CollectNodesNear(position, math.min(_scale.Reach, _graph.BlockLength * 2f), nearby);
            RoadsideStop terminal = default;
            int anchor = -1;
            float best = float.PositiveInfinity;
            for (int i = 0; i < nearby.Length; i++)
            {
                int node = nearby[i];
                for (int j = 0; j < _graph.Degree(node); j++)
                {
                    RoadLink link = _graph.Link(_graph.LinkAt(node, j));
                    if (!_graph.TryStopSite(node, -1, link.To, position, out var site)) continue;
                    float distance = math.distance(position, site.Position);
                    if (distance > _scale.Reach) continue;
                    // Walk via the building's frontage. A close street across a river,
                    // railway or motorway is not a usable interchange on proximity alone.
                    float walk = float.PositiveInfinity;
                    if (site.Road == building.m_RoadEdge)
                        walk = math.abs(site.RoadFraction - t) * frontage.m_Length;
                    else
                    {
                        _search.WalkFromStop(_graph, site, _scale.Reach, access);
                        foreach (int via in access)
                        {
                            if (hasStart && via == startNode)
                                walk = math.min(walk, _search.ReachedCost(via) + t * frontage.m_Length);
                            if (hasEnd && via == endNode)
                                walk = math.min(walk, _search.ReachedCost(via) + (1f - t) * frontage.m_Length);
                        }
                    }
                    if (walk > _scale.Reach) continue;
                    float score = walk + (site.Road == building.m_RoadEdge ? 0f : _graph.BlockLength);
                    if (score >= best) continue;
                    anchor = node;
                    terminal = site;
                    best = score;
                }
            }
            if (anchor < 0) return false;

            using var links = new NativeList<int>(128, Allocator.Temp);
            using var outbound = new NativeList<int>(128, Allocator.Temp);
            using var inbound = new NativeList<int>(128, Allocator.Temp);
            var catchments = new List<(int Node, int Count)>();
            var claimed = new HashSet<int>();
            foreach (var seed in observed.OrderByDescending(pair => pair.Value).ThenBy(pair => pair.Key))
            {
                int node = seed.Key;
                if (node == anchor || claimed.Contains(node) || !_graph.ShareComponent(anchor, node) ||
                    math.distance(_graph.NodePosition(node), terminal.Position) < _graph.BlockLength) continue;
                _search.WalkFromNode(_graph, node, _scale.Reach * 0.75f, nearby);
                int count = 0;
                for (int i = 0; i < nearby.Length; i++)
                    if (observed.TryGetValue(nearby[i], out int weight) && claimed.Add(nearby[i])) count += weight;
                if (count > 0) catchments.Add((node, count));
            }

            float peak = observed.Values.Max();
            var stopDemand = observed.ToDictionary(pair => pair.Key, pair => math.sqrt(pair.Value / peak));
            var terminalNodes = new HashSet<int> { anchor };
            var directions = new List<float2>();
            foreach (var candidate in catchments.OrderByDescending(value => value.Count).ThenBy(value => value.Node))
            {
                int other = candidate.Node;
                float2 direction = math.normalizesafe(_graph.NodePosition(other).xz - terminal.Position.xz);
                // Retain the busiest feasible catchment in each distinct direction.
                if (directions.Any(prior => math.dot(prior, direction) > 0.94f)) continue;
                if (!_search.Find(_graph, anchor, other, links)) continue;
                _graph.BuildChain(anchor, links, outbound);
                if (!_search.Find(_graph, other, anchor, links)) continue;
                _graph.BuildChain(other, links, inbound);
                if (!_graph.TryStopSite(other, outbound[outbound.Length - 2], inbound[1],
                    _graph.NodePosition(other), out var cityEnd)) continue;
                int start = _allStops.Length;
                int registryMark = _registry.Count;
                _allStops.Add(terminal);
                StopPlacement.Append(outbound, _graph, _search, options, _scale, _registry, _allStops,
                    start, terminalNodes, _corridors, stopDemand, observedOnly: true, lineStart: start);
                int split = _allStops.Length;
                _allStops.Add(cityEnd);
                StopPlacement.Append(inbound, _graph, _search, options, _scale, _registry, _allStops,
                    split, terminalNodes, _corridors, stopDemand, observedOnly: true, lineStart: start);
                _registry.Rollback(registryMark);
                int end = _allStops.Length;
                int write = start;
                float separation = StopPlacement.MergeDistance(_scale);
                for (int i = start; i < end; i++)
                {
                    RoadsideStop site = _allStops[i];
                    if (i != start && i != split && (math.distance(site.Position, terminal.Position) <= separation ||
                        math.distance(site.Position, cityEnd.Position) <= separation)) continue;
                    bool duplicate = false;
                    for (int j = start; j < write; j++) duplicate |= site.Equals(_allStops[j]);
                    if (!duplicate) _allStops[write++] = site;
                }
                _allStops.ResizeUninitialized(write);
                int count = write - start;
                float duration = 0f, cycleMeters = 0f;
                bool valid = count >= 2 && !_allStops[start].Equals(_allStops[start + 1]);
                for (int i = 0; valid && i < count; i++)
                {
                    valid = _search.DriveBetweenStops(_graph, _allStops[start + i],
                        _allStops[start + (i + 1) % count], links, out float legMeters, out float legTime);
                    cycleMeters += legMeters;
                    duration += legTime;
                }
                if (!valid)
                {
                    _allStops.ResizeUninitialized(start);
                    continue;
                }
                var line = new PlannedLine { FixedHub = hub.Building, HubObservations = candidate.Count,
                    FirstStop = start, StopCount = count, RunningDuration = duration, CycleMeters = cycleMeters,
                    Span = math.distance(terminal.Position, cityEnd.Position),
                    Flow = candidate.Count };
                line.DayBuses = line.NightBuses = FleetBudget.EstimateVehicles(line, DefaultInterval, DefaultStopDuration);
                _allLines.Add(line);
                directions.Add(direction);
            }
            return directions.Count > 0;
        }
    }
}
