using DemandBusLines.Planning;
using Game;
using Game.Common;
using Game.Pathfind;
using Game.Rendering;
using Game.Routes;
using Game.UI.InGame;
using Game.Vehicles;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine.Scripting;

namespace DemandBusLines.Evaluation
{
    // Reads back what the game actually did with the entities we created. A line only works if
    // the game numbered it, snapped every stop to a lane, pathfound every leg and dispatched
    // vehicles; this turns each of those into a logged number instead of a guess from the map.
    public class LineVerifier : GameSystemBase
    {
        private PlannerSystem _planner;
        private EntityQuery _depotQuery;
        private EntityQuery _renderedRoutes;
        private Entity _firstRoute;
        private int _lastCount = -1;
        private int _checksSinceChange;

        public override int GetUpdateInterval(SystemUpdatePhase phase) => 256;

        [Preserve]
        protected override void OnCreate()
        {
            base.OnCreate();
            _planner = World.GetOrCreateSystemManaged<PlannerSystem>();
            _renderedRoutes = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Route>(), ComponentType.ReadOnly<RouteBufferIndex>() },
                None = new[] { ComponentType.ReadOnly<Deleted>() }
            });
            _depotQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[]
                {
                    ComponentType.ReadOnly<Game.Buildings.TransportDepot>(),
                    ComponentType.ReadOnly<Game.Prefabs.PrefabRef>()
                },
                None = new[]
                {
                    ComponentType.ReadOnly<Game.Common.Deleted>(),
                    ComponentType.ReadOnly<Game.Tools.Temp>()
                }
            });
        }

        // Vehicles only come from a bus depot or an idle bus, so a city without one will show
        // perfectly drawn lines that never run. Say so plainly instead of leaving it a mystery.
        private int CountBusDepots(out int capacity)
        {
            ComponentLookup<Game.Prefabs.TransportDepotData> depots = GetComponentLookup<Game.Prefabs.TransportDepotData>(true);
            NativeArray<Game.Prefabs.PrefabRef> prefabs = _depotQuery.ToComponentDataArray<Game.Prefabs.PrefabRef>(Allocator.Temp);
            int count = 0;
            capacity = 0;
            for (int i = 0; i < prefabs.Length; i++)
            {
                if (depots.TryGetComponent(prefabs[i].m_Prefab, out Game.Prefabs.TransportDepotData data) &&
                    data.m_TransportType == Game.Prefabs.TransportType.Bus)
                {
                    count++;
                    capacity += data.m_VehicleCapacity;
                }
            }
            prefabs.Dispose();
            return count;
        }

        [Preserve]
        protected override void OnUpdate()
        {
            if (_planner.Progress < 1f)
            {
                _lastCount = -1;
                return;
            }

            NativeArray<Entity> routes = _planner.EmittedRoutes;
            Entity firstRoute = routes.Length > 0 ? routes[0] : Entity.Null;
            if (routes.Length != _lastCount || firstRoute != _firstRoute)
            {
                _lastCount = routes.Length;
                _firstRoute = firstRoute;
                _checksSinceChange = 0;
            }
            _checksSinceChange++;

            // Let the first render pass allocate slots, then sample again after pathfinding
            // and dispatch have had more time to run.
            if (routes.Length == 0 || (_checksSinceChange != 2 && _checksSinceChange != 6 && _checksSinceChange != 18))
            {
                return;
            }
            Dependency.Complete();

            ComponentLookup<RouteNumber> numbers = GetComponentLookup<RouteNumber>(true);
            ComponentLookup<RouteBufferIndex> renderSlots = GetComponentLookup<RouteBufferIndex>(true);
            ComponentLookup<RouteLane> routeLanes = GetComponentLookup<RouteLane>(true);
            ComponentLookup<AccessLane> accessLanes = GetComponentLookup<AccessLane>(true);
            ComponentLookup<Connected> connections = GetComponentLookup<Connected>(true);
            ComponentLookup<BusStop> nativeBusStops = GetComponentLookup<BusStop>(true);
            ComponentLookup<Game.Objects.Transform> objectTransforms = GetComponentLookup<Game.Objects.Transform>(true);
            ComponentLookup<PathInformation> pathInfo = GetComponentLookup<PathInformation>(true);
            BufferLookup<RouteVehicle> fleets = GetBufferLookup<RouteVehicle>(true);
            BufferLookup<Passenger> passengers = GetBufferLookup<Passenger>(true);
            BufferLookup<RouteWaypoint> waypointBuffers = GetBufferLookup<RouteWaypoint>(true);
            BufferLookup<RouteSegment> segmentBuffers = GetBufferLookup<RouteSegment>(true);
            BufferLookup<PathElement> paths = GetBufferLookup<PathElement>(true);

            int numbered = 0;
            int repeatedNumbers = 0;
            using var lineNumbers = new NativeHashSet<int>(routes.Length, Allocator.Temp);
            int slotted = 0;
            int duplicateSlots = 0;
            using NativeArray<RouteBufferIndex> occupiedSlots = _renderedRoutes.ToComponentDataArray<RouteBufferIndex>(Allocator.Temp);
            using var slots = new NativeHashSet<int>(math.max(1, occupiedSlots.Length), Allocator.Temp);
            using var sharedSlots = new NativeHashSet<int>(math.max(1, occupiedSlots.Length), Allocator.Temp);
            for (int i = 0; i < occupiedSlots.Length; i++)
            {
                int index = occupiedSlots[i].m_Index;
                if (index >= 0 && !slots.Add(index))
                {
                    sharedSlots.Add(index);
                }
            }
            int withVehicles = 0;
            int vehicles = 0;
            int passengersAboard = 0;
            int incompleteLoops = 0;
            int stops = 0;
            int boardingStops = 0;
            int nativeCalls = 0;
            using var nativeStops = new NativeHashSet<Entity>(64, Allocator.Temp);
            int stopsOnLane = 0;
            int stopsWithAccess = 0;
            int stopsActiveForPassengers = 0;
            int stopsWithPedestrianLinks = 0;
            int stopsLinkedToPlatforms = 0;
            int passengerLegsDay = 0, passengerLegsNight = 0;
            var stopData = GetComponentLookup<TransportStop>(true);
            var pedestrianLanes = GetComponentLookup<Game.Net.PedestrianLane>(true);
            var routeInfo = GetComponentLookup<RouteInfo>(true);
            int legs = 0;
            int legsPathfound = 0;
            int legsMeasured = 0;
            float measuredDistance = 0f;
            float measuredDuration = 0f;

            for (int i = 0; i < routes.Length; i++)
            {
                Entity route = routes[i];
                if (!EntityManager.Exists(route))
                {
                    continue;
                }
                if (numbers.TryGetComponent(route, out RouteNumber number) && number.m_Number > 0)
                {
                    numbered++;
                    if (!lineNumbers.Add(number.m_Number))
                    {
                        repeatedNumbers++;
                    }
                }
                if (renderSlots.TryGetComponent(route, out RouteBufferIndex slot) && slot.m_Index >= 0)
                {
                    slotted++;
                    if (sharedSlots.Contains(slot.m_Index))
                    {
                        duplicateSlots++;
                    }
                }
                if (fleets.HasBuffer(route))
                {
                    DynamicBuffer<RouteVehicle> fleet = fleets[route];
                    vehicles += fleet.Length;
                    if (fleet.Length > 0)
                    {
                        withVehicles++;
                    }
                    for (int j = 0; j < fleet.Length; j++)
                    {
                        if (passengers.TryGetBuffer(fleet[j].m_Vehicle, out DynamicBuffer<Passenger> onboard))
                        {
                            passengersAboard += onboard.Length;
                        }
                    }
                }

                bool hasWaypoints = waypointBuffers.TryGetBuffer(route, out DynamicBuffer<RouteWaypoint> waypoints);
                bool hasSegments = segmentBuffers.TryGetBuffer(route, out DynamicBuffer<RouteSegment> segments);
                if (!hasWaypoints || !hasSegments || waypoints.Length < 2 || segments.Length != waypoints.Length)
                {
                    incompleteLoops++;
                }
                if (hasWaypoints)
                {
                    boardingStops += TransportUIUtils.GetStopCount(EntityManager, route);
                    for (int j = 0; j < waypoints.Length; j++)
                    {
                        Entity stop = waypoints[j].m_Waypoint;
                        if (!connections.TryGetComponent(stop, out Connected connected)) continue;
                        stops++;
                        if (nativeBusStops.HasComponent(connected.m_Connected) &&
                            objectTransforms.HasComponent(connected.m_Connected))
                        {
                            nativeCalls++;
                            nativeStops.Add(connected.m_Connected);
                        }
                        if (routeLanes.TryGetComponent(stop, out RouteLane lane) &&
                            EntityManager.Exists(lane.m_StartLane) && EntityManager.Exists(lane.m_EndLane))
                        {
                            stopsOnLane++;
                        }
                        if (accessLanes.TryGetComponent(stop, out AccessLane access) && EntityManager.Exists(access.m_Lane))
                        {
                            stopsWithAccess++;
                            if (pedestrianLanes.HasComponent(access.m_Lane)) stopsWithPedestrianLinks++;
                            if (access.m_Lane == connected.m_Connected) stopsLinkedToPlatforms++;
                        }
                        if (stopData.TryGetComponent(connected.m_Connected, out TransportStop platform) &&
                            (platform.m_Flags & StopFlags.Active) != 0)
                        {
                            stopsActiveForPassengers++;
                        }
                    }
                }

                if (hasSegments)
                {
                    for (int j = 0; j < segments.Length; j++)
                    {
                        Entity leg = segments[j].m_Segment;
                        legs++;
                        if (routeInfo.TryGetComponent(leg, out RouteInfo info) && info.m_Distance > 0f && info.m_Duration > 0f)
                        {
                            if ((info.m_Flags & RouteInfoFlags.InactiveDay) == 0) passengerLegsDay++;
                            if ((info.m_Flags & RouteInfoFlags.InactiveNight) == 0) passengerLegsNight++;
                        }
                        if (paths.TryGetBuffer(leg, out DynamicBuffer<PathElement> path) && path.Length > 0)
                        {
                            legsPathfound++;
                        }
                        if (pathInfo.TryGetComponent(leg, out PathInformation measured) && measured.m_Duration > 0f && measured.m_Distance > 0f)
                        {
                            legsMeasured++;
                            measuredDistance += measured.m_Distance;
                            measuredDuration += measured.m_Duration;
                        }
                    }
                }
            }

            int busDepots = CountBusDepots(out int depotCapacity);
            float block = math.max(1f, _planner.Graph.BlockLength);
            ModEntry.Log.Info(
                $"Verify #{_checksSinceChange - 1}: {routes.Length} lines, {numbered} numbered ({repeatedNumbers} repeated), {withVehicles} with vehicles ({vehicles} total), {passengersAboard} passengers aboard; " +
                $"stops {boardingStops}/{stops} boardable, {stopsOnLane} on lane, {stopsWithAccess} with access; " +
                $"legs {legsPathfound}/{legs} pathfound, {legsMeasured} measured, {measuredDistance / block:F1} blocks of route; " +
                $"{incompleteLoops} incomplete loops; {busDepots} bus depots.");
            ModEntry.Log.Info($"Passenger path inputs: {stopsActiveForPassengers}/{stops} active platforms, " +
                $"{stopsWithPedestrianLinks} direct pedestrian links, {stopsLinkedToPlatforms} platform links; " +
                $"eligible legs {passengerLegsDay}/{legs} day, {passengerLegsNight}/{legs} night.");
            ModEntry.Log.Info($"Render slots: {slotted}/{routes.Length} assigned, {duplicateSlots} shared.");
            ModEntry.Log.Info($"Physical bus stops: {nativeCalls}/{stops} calls at {nativeStops.Count} unique map stops.");
            if (duplicateSlots > 0 || slotted < routes.Length)
            {
                ModEntry.Log.Warn("Lines without a private render buffer slot alias another route's geometry and can crash the route buffer job. Do not use this build.");
            }

            // Cross-checks the graph's speed reading against what the game actually measured.
            // PathfindJobs.CreatePath sums length / speed limit into m_Duration, so the observed
            // distance over duration should land on the lane limit median; a large gap means the
            // graph is reading the wrong lanes.
            if (measuredDuration > 0f && _checksSinceChange == 6)
            {
                float observed = measuredDistance / measuredDuration;
                ModEntry.Log.Info($"Speed calibration: measured {observed:F4} units per duration over {measuredDistance / block:F1} blocks, lane limit median {_planner.Graph.MedianSpeed:F4}, ratio {( _planner.Graph.MedianSpeed > 0f ? observed / _planner.Graph.MedianSpeed : 0f):F3}.");
            }
            if (busDepots == 0)
            {
                ModEntry.Log.Warn("No bus depot in this city: the lines exist but the game has nowhere to spawn buses from. Build a bus depot.");
            }
            else if (depotCapacity < _planner.PlannedVehicles)
            {
                // Capacity is an upper bound: efficiency and maintenance only reduce it further.
                ModEntry.Log.Warn($"Game dispatch: {depotCapacity} depot slots for an estimated {_planner.PlannedVehicles} buses at peak service.");
            }
        }

        protected override void OnGameLoaded(Colossal.Serialization.Entities.Context serializationContext)
        {
            base.OnGameLoaded(serializationContext);
            _lastCount = -1;
        }

        [Preserve]
        public LineVerifier() { }
    }
}
