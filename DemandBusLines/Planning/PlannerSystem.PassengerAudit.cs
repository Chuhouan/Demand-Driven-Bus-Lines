using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Demand;
using Game;
using Game.Common;
using Game.Pathfind;
using Game.Prefabs;
using Game.Routes;
using Game.Simulation;
using Unity.Collections;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private const PathMethod PassengerMethods = PathMethod.PublicTransportDay | PathMethod.PublicTransportNight;
        private readonly List<KeyValuePair<Entity, int>> _passengerDrafts = new List<KeyValuePair<Entity, int>>();
        private uint _passengerStartFrame;
        private uint _nextPassengerCheck;
        private bool _passengerRepairQueued;
        private float _auditedNetworkLength;

        private void BeginPassengerAudit(List<KeyValuePair<Entity, int>> routes, float nativeLength)
        {
            _passengerDrafts.AddRange(routes);
            _auditedNetworkLength = nativeLength;
            _passengerRepairQueued = false;
            _passengerStartFrame = World.GetExistingSystemManaged<SimulationSystem>().frameIndex;
            _nextPassengerCheck = _passengerStartFrame + 320;
            bool night = DemandSampler.IsNight(_time.normalizedTime);
            foreach (var route in routes) _writer.Activate(route.Key, _allLines[route.Value], night);
            _stage = Stage.PassengerAudit;
            Status = PlannerStatus.CheckingPassengers;
            Progress = 0.98f;
            ModEntry.Log.Info($"Checking native passenger access on {routes.Count} newly generated routes before replacing the existing network.");
        }

        private void AuditPassengerNetwork()
        {
            uint frame = World.GetExistingSystemManaged<SimulationSystem>().frameIndex;
            if (frame < _nextPassengerCheck) return;
            _nextPassengerCheck = frame + 128;

            var queue = World.GetExistingSystemManaged<PathfindQueueSystem>();
            var data = queue.GetDataContainer(out var graphWriter);
            graphWriter.Complete();
            var graph = data.GetReadOnlyData();
            var missingEdges = new List<CreateActionData>();
            bool canRepair = !_passengerRepairQueued;
            bool timedOut = frame - _passengerStartFrame >= 1024;
            var incompleteRebuildRoutes = timedOut && _activeRebuild != null ? new List<string>() : null;
            int rideReady = 0, rideTotal = 0, stopsReady = 0, stopsTotal = 0, unusableRoutes = 0;
            foreach (var draft in _passengerDrafts)
            {
                Entity line = draft.Key;
                if (!EntityManager.Exists(line) || EntityManager.HasComponent<Deleted>(line))
                {
                    unusableRoutes++;
                    incompleteRebuildRoutes?.Add($"candidate {_previewCommitIds[draft.Value] + 1}, route {line}: draft no longer exists.");
                    continue;
                }

                var waypoints = EntityManager.GetBuffer<RouteWaypoint>(line, true);
                var segments = EntityManager.GetBuffer<RouteSegment>(line, true);
                var prefab = EntityManager.GetComponentData<PrefabRef>(line).m_Prefab;
                var lineData = EntityManager.GetComponentData<TransportLineData>(prefab);
                var service = EntityManager.GetComponentData<TransportLine>(line);
                EntityManager.TryGetComponent(lineData.m_PathfindPrefab, out PathfindTransportData costs);
                int readyBoardingStops = 0, boardingStops = 0, readyRideLegs = 0;
                for (int i = 0; i < waypoints.Length; i++)
                {
                    Entity waypoint = waypoints[i].m_Waypoint;
                    if (!EntityManager.TryGetComponent(waypoint, out Connected connection)) continue;
                    stopsTotal++;
                    boardingStops++;
                    if (!TryGetPassengerEntrance(graph, waypoint, out PathNode entrance)) continue;
                    if (!graph.GetEdge(waypoint, out EdgeID boardingEdge))
                    {
                        if (!canRepair || !EntityManager.TryGetComponent(connection.m_Connected,
                            out Game.Routes.TransportStop stop)) continue;
                        EntityManager.TryGetComponent(waypoint, out WaitingPassengers waiting);
                        PathSpecification boarding = PathUtils.GetTransportStopSpecification(
                            stop, service, waiting, lineData, costs, isWaypoint: false);
                        if (!IsPassengerEdge(boarding)) continue;
                        missingEdges.Add(new CreateActionData
                        {
                            m_Owner = waypoint,
                            m_StartNode = entrance,
                            m_MiddleNode = new PathNode(waypoint, 1),
                            m_EndNode = new PathNode(waypoint, 0),
                            m_Specification = boarding,
                            m_Location = PathUtils.GetLocationSpecification(
                                EntityManager.GetComponentData<Position>(waypoint).m_Position)
                        });
                        continue;
                    }
                    if (!IsPassengerEdge(graph.GetEdge(boardingEdge).m_Specification)) continue;
                    stopsReady++;
                    readyBoardingStops++;
                }
                int requiredBoardingStops = _allLines[draft.Value].FixedHub == Entity.Null ? 3 : 2;
                if (readyBoardingStops < requiredBoardingStops) unusableRoutes++;

                for (int i = 0; i < segments.Length; i++)
                {
                    Entity segment = segments[i].m_Segment;
                    rideTotal++;
                    if (graph.GetEdge(segment, out EdgeID id))
                    {
                        if (IsPassengerEdge(graph.GetEdge(id).m_Specification))
                        {
                            rideReady++;
                            readyRideLegs++;
                        }
                        continue;
                    }
                    if (!canRepair || !EntityManager.TryGetComponent(segment, out RouteInfo info)) continue;
                    PathSpecification specification = PathUtils.GetTransportLineSpecification(lineData, costs, info);
                    if (!IsPassengerEdge(specification)) continue;
                    Entity from = waypoints[i].m_Waypoint;
                    Entity to = waypoints[(i + 1) % waypoints.Length].m_Waypoint;
                    missingEdges.Add(new CreateActionData
                    {
                        m_Owner = segment,
                        m_StartNode = new PathNode(from, 0),
                        m_MiddleNode = new PathNode(segment, 0),
                        m_EndNode = new PathNode(to, 0),
                        m_Specification = specification,
                        m_Location = PathUtils.GetLocationSpecification(
                            EntityManager.GetComponentData<Position>(from).m_Position,
                            EntityManager.GetComponentData<Position>(to).m_Position)
                    });
                }
                if (incompleteRebuildRoutes != null && (readyBoardingStops < requiredBoardingStops ||
                    readyBoardingStops != boardingStops || readyRideLegs != segments.Length))
                {
                    incompleteRebuildRoutes.Add($"candidate {_previewCommitIds[draft.Value] + 1}, route {line}: " +
                        $"ride legs {readyRideLegs}/{segments.Length}, boarding stops {readyBoardingStops}/{boardingStops}, " +
                        $"required boarding stops {requiredBoardingStops}.");
                }
            }

            string progress = $"Native passenger access: {rideReady}/{rideTotal} ride legs and {stopsReady}/{stopsTotal} boarding stops ready; {unusableRoutes} routes below the minimum number of accessible stops";
            if (rideTotal > 0 && rideReady == rideTotal && stopsReady == stopsTotal && unusableRoutes == 0)
            {
                ModEntry.Log.Info(progress + ".");
                if (_activeRebuild != null && !MatchesRebuildScope(_activeRebuild, "afterPassengerAudit", afterAudit: true))
                {
                    AbortPlan(PlannerStatus.PreviewStale, "rebuildScopeChanged");
                    return;
                }
                CommitNetwork(_passengerDrafts, _auditedNetworkLength);
                _passengerDrafts.Clear();
                return;
            }
            if (missingEdges.Count > 0)
            {
                // The game's update action skips absent edges. The worker owns the create
                // action and registers these missing edges using vanilla route specifications.
                var action = new CreateAction(missingEdges.Count, Allocator.Persistent);
                for (int i = 0; i < missingEdges.Count; i++) action.m_CreateData[i] = missingEdges[i];
                queue.Enqueue(action, default);
                _passengerRepairQueued = true;
                ModEntry.Log.Info($"Requested native creation of {missingEdges.Count} missing passenger edges. {progress}.");
                return;
            }
            if (!timedOut) return;
            if (_activeRebuild != null)
            {
                ModEntry.Log.Warn($"City bus rebuild passenger audit timed out. {progress}.");
                foreach (string route in incompleteRebuildRoutes) ModEntry.Log.Warn($"City bus rebuild passenger audit: {route}");
                AbortPlan(PlannerStatus.PassengerCheckFailed);
                return;
            }
            foreach (var draft in _passengerDrafts)
            {
                if (EntityManager.Exists(draft.Key) && !EntityManager.HasComponent<Deleted>(draft.Key))
                    _writer.Retire(draft.Key);
            }
            _passengerDrafts.Clear();
            FinishWithoutReplacement(PlannerStatus.PassengerCheckFailed, progress);
        }

        private bool TryGetPassengerEntrance(UnsafePathfindData graph, Entity waypoint, out PathNode entrance)
        {
            entrance = default;
            if (!EntityManager.TryGetComponent(waypoint, out AccessLane access) ||
                !graph.GetEdge(access.m_Lane, out EdgeID id) ||
                (graph.GetEdge(id).m_Specification.m_Methods & PathMethod.Pedestrian) == 0) return false;
            if (EntityManager.TryGetComponent(access.m_Lane, out Game.Net.Lane lane))
            {
                entrance = new PathNode(lane.m_MiddleNode, access.m_CurvePos);
                return true;
            }
            if (!EntityManager.HasComponent<Game.Routes.TransportStop>(access.m_Lane)) return false;
            entrance = new PathNode(access.m_Lane, 2);
            return true;
        }

        private static bool IsPassengerEdge(PathSpecification specification)
        {
            return (specification.m_Flags & EdgeFlags.Forward) != 0 &&
                   (specification.m_Methods & PassengerMethods) == PassengerMethods;
        }
    }
}
