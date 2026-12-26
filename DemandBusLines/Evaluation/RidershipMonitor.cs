using System.Collections.Generic;
using DemandBusLines.Demand;
using DemandBusLines.Planning;
using Game;
using Game.Pathfind;
using Game.Policies;
using Game.Routes;
using Game.Simulation;
using Game.Vehicles;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine.Scripting;

namespace DemandBusLines.Evaluation
{
    public partial class RidershipMonitor : GameSystemBase
    {
        private struct LineLoad
        {
            public int Stops, Waiting, Vehicles, Aboard, BoardingVehicles;
            public bool Valid, Running, Crowded;
            public float AverageWait;
        }

        private PlannerSystem _planner;
        private TimeSystem _time;
        private Dictionary<Entity, float> _pressure = new Dictionary<Entity, float>();
        private Dictionary<Entity, float> _nextPressure = new Dictionary<Entity, float>();
        private int _ticks;
        private bool? _wasNight;

        public override int GetUpdateInterval(SystemUpdatePhase phase) => 2048;

        [Preserve]
        protected override void OnCreate()
        {
            base.OnCreate();
            _planner = World.GetOrCreateSystemManaged<PlannerSystem>();
            _time = World.GetOrCreateSystemManaged<TimeSystem>();
            CreatePassengerPathQueries();
        }

        [Preserve]
        protected override void OnUpdate()
        {
            var routes = _planner.EmittedRoutes;
            if (!_planner.CanCheckRoutes || routes.Length == 0)
            {
                _pressure.Clear();
                return;
            }

            Dependency.Complete();
            PlannerOptions options = _planner.CityPreferences;
            var waypoints = GetBufferLookup<RouteWaypoint>(true);
            var queues = GetComponentLookup<WaitingPassengers>(true);
            var modifiers = GetBufferLookup<RouteModifier>(false);
            var segments = GetBufferLookup<RouteSegment>(true);
            var paths = GetComponentLookup<PathInformation>(true);
            var timing = GetComponentLookup<VehicleTiming>(true);
            var routeData = GetComponentLookup<Route>(true);
            var vehicles = GetBufferLookup<RouteVehicle>(true);
            var transport = GetComponentLookup<PublicTransport>(true);
            var policies = GetBufferLookup<Policy>(true);
            var policyModifiers = GetBufferLookup<Game.Prefabs.RouteModifierData>(true);
            bool night = DemandSampler.IsNight(_time.normalizedTime);
            if (_wasNight != night) _pressure.Clear();
            _wasNight = night;
            int slot = math.clamp((int)(_time.normalizedTime * 128), 0, 127);
            int daysPerYear = _time.daysPerYear;
            int? day = daysPerYear > 0
                ? _time.year * daysPerYear + math.clamp((int)(_time.normalizedDate * daysPerYear), 0, daysPerYear - 1)
                : (int?)null;
            int reservedManaged=0;
            var requests = new FleetBudget.Request[routes.Length];
            var cycles = new float[routes.Length];
            var loads = new LineLoad[routes.Length];
            _nextPressure.Clear();
            float defaultInterval = _planner.DefaultInterval;
            float waitGoal = math.max(1f, options.TargetWaitFactor * defaultInterval);

            int totalWaiting = 0, totalAboard = 0, totalVehicles = 0, withVehicles = 0, boarding = 0, longestQueue = 0, lineCount = 0;
            float passengerWaitSum = 0f;
            for (int i = 0; i < routes.Length; i++)
            {
                Entity route = routes[i];
                if (EntityManager.HasComponent<Game.Common.Deleted>(route) ||
                    !waypoints.TryGetBuffer(route, out DynamicBuffer<RouteWaypoint> stops) ||
                    !routeData.TryGetComponent(route, out Route settings)) continue;

                var load = new LineLoad { Valid = true };
                lineCount++;
                int seats=0;
                float elapsed = 0f;
                float dwell = 0f;
                bool completeReadings = true;
                for (int j = 0; j < stops.Length; j++)
                {
                    Entity stop = stops[j].m_Waypoint;
                    if (timing.HasComponent(stop))
                    {
                        dwell += _planner.DefaultStopDuration;
                        load.Stops++;
                    }
                    if (!queues.TryGetComponent(stop, out WaitingPassengers queue))
                    {
                        if (timing.HasComponent(stop)) completeReadings = false;
                        continue;
                    }
                    if (queue.m_Count <= 0) continue;
                    load.Waiting += queue.m_Count;
                    elapsed += math.max(0, queue.m_OngoingAccumulation);
                    longestQueue = math.max(longestQueue, queue.m_Count);
                }
                load.AverageWait = load.Waiting > 0 ? elapsed / load.Waiting : 0f;
                if (vehicles.TryGetBuffer(route, out DynamicBuffer<RouteVehicle> fleet))
                {
                    for (int j = 0; j < fleet.Length; j++)
                    {
                        Entity vehicle = fleet[j].m_Vehicle;
                        if (!EntityManager.Exists(vehicle) || EntityManager.HasComponent<Game.Common.Deleted>(vehicle)) { completeReadings=false;continue; }
                        load.Vehicles++;
                        int onboard = 0, vehicleSeats = 0;
                        if (!_planner.VehicleLoad(vehicle, ref onboard, ref vehicleSeats)) completeReadings = false;
                        load.Aboard += onboard;
                        seats += vehicleSeats;
                        if (transport.TryGetComponent(vehicle, out PublicTransport bus) &&
                            (bus.m_State & PublicTransportFlags.Boarding) != 0) load.BoardingVehicles++;
                    }
                }
                totalWaiting += load.Waiting;
                totalAboard += load.Aboard;
                totalVehicles += load.Vehicles;
                passengerWaitSum += elapsed;
                withVehicles += load.Vehicles > 0 ? 1 : 0;
                boarding += load.BoardingVehicles;
                float cycle = MeasuredCycle(route, dwell, segments, paths, out float meters);
                cycles[i] = cycle;
                bool held=_planner.IsCapacityHeld(route);
                int mode = _planner.FleetModeFor(route, HasManualVehicleCount(route, policies, policyModifiers));
                if (held && mode!=PlannerSystem.AdaptiveFleet) _planner.RequestCapacityHold(route,false);
                load.Running = cycle > 0f && (settings.m_Flags & RouteFlags.Complete) != 0 &&
                    (held || !RouteUtils.CheckOption(settings, RouteOption.Inactive)) &&
                    !RouteUtils.CheckOption(settings, night ? RouteOption.Day : RouteOption.Night);
                load.Crowded = load.Waiting >= 12 || load.AverageWait > waitGoal;
                loads[i] = load;
                if (!load.Running || (held && _planner.DispatchSuspended))
                {
                    _planner.ObserveLoad(route,0,0,0,false,false,false,0,cycle,night,day,slot,ref requests[i]);
                    reservedManaged+=load.Vehicles;
                    continue;
                }
                bool valid=!held && completeReadings && load.Stops>=2 && load.Vehicles>0 && seats>0;
                if (mode == PlannerSystem.ManualFleet)
                {
                    reservedManaged+=_planner.ReservedTarget(route,load.Vehicles);
                    _planner.ObserveLoad(route,load.Aboard,seats,load.Waiting,valid,load.Crowded,false,0,cycle,night,day,slot,ref requests[i]);
                    continue;
                }
                int baseline = math.max(1, ServiceProfile.Decode(_planner.PlanFor(route, settings.m_OptionMask), night));
                float demand = 0f;
                if (mode == PlannerSystem.AdaptiveFleet && load.Crowded)
                {
                    demand = math.min(20f, load.Waiting / 12f * math.clamp(load.AverageWait / waitGoal, 1f, 3f));
                }
                if (mode == PlannerSystem.AdaptiveFleet && _pressure.TryGetValue(route, out float prior))
                    demand = 0.6f * prior + 0.4f * demand;
                if (mode == PlannerSystem.AdaptiveFleet)
                {
                    _nextPressure[route] = demand;
                    baseline = _planner.AdaptiveFloor(route, baseline, night,
                        completeReadings && load.Stops >= 2 && load.Waiting == 0 && load.Aboard == 0 && demand < 0.5f,
                        load.Vehicles, (int)math.ceil(cycle / math.max(1f, defaultInterval)));
                }
                requests[i] = new FleetBudget.Request { Baseline = baseline, Ceiling = baseline,
                    Meters=meters, Actual=load.Vehicles, Pressure = demand >= 0.5f ? demand : 0f };
                _planner.ObserveLoad(route,load.Aboard,seats,load.Waiting,valid,load.Crowded,mode==PlannerSystem.AdaptiveFleet,
                    (int)math.ceil(cycle/math.max(1f,defaultInterval)),cycle,night,day,slot,ref requests[i]);
            }
            var previous = _pressure;
            _pressure = _nextPressure;
            _nextPressure = previous;

            int capacity=_planner.BusDepotCapacity();
            int external=_planner.BusFleetReservedByOtherLines();
            int reserved=external+reservedManaged;
            int available=math.max(0,capacity-reserved);
            FleetBudget.Assign(requests, available, _planner.DispatchPriority);
            _planner.CaptureSupply(capacity,reserved,requests);
            int target = 0, adjusted = 0, aboveBaseline = 0;
            for (int i = 0; i < routes.Length; i++)
            {
                int wanted = requests[i].Target;
                LineLoad load = loads[i];
                if (!load.Valid) continue;
                if(requests[i].Adjustable) _planner.RequestCapacityHold(routes[i],wanted==0);
                if(_planner.IsCapacityHeld(routes[i]) || (requests[i].Adjustable&&wanted==0))
                    load.Running=false;
                _planner.ObserveAllocation(routes[i],requests[i]);
                _planner.RecordOperation(routes[i], new OperationSample
                {
                    Waiting = load.Waiting, Aboard = load.Aboard, Vehicles = load.Vehicles,
                    Wait = math.round(GameUnits.ToMinutes(load.AverageWait) * 10f) / 10f,
                    Target = wanted, Running = load.Running, Crowded = load.Crowded
                });
                _planner.ObserveExpansion(routes[i],load.Running,load.Aboard,load.Vehicles);
                if (wanted == 0) continue;
                target += wanted;
                aboveBaseline += math.max(0, wanted - requests[i].Baseline);
                if (cycles[i] > 0f && SetInterval(routes[i], ServiceProfile.IntervalFactor(cycles[i], defaultInterval, wanted), modifiers))
                    adjusted++;
            }

            _planner.CollectTrialSample();
            if (adjusted > 0) _planner.RecordDispatch(adjusted);
            if (_ticks++ % 4 == 0)
            {
                float mean = totalWaiting > 0 ? GameUnits.ToMinutes(passengerWaitSum / totalWaiting) : 0f;
                // Native worker synchronization and a citywide path scan are diagnostic
                // tools, never prerequisites for the automatic service controller.
                if (_planner.DeepDiagnostics) LogPassengerPaths();
                ModEntry.Log.Info($"Ridership: {lineCount} lines, {totalVehicles} buses on {withVehicles} lines, {totalAboard} passengers aboard, {boarding} buses boarding. {totalWaiting} waiting (largest queue {longestQueue}, current mean {mean:F1} game min). Fleet target {target}, {available} available depot slots ({capacity} operating, {reserved} reserved for manual and other routes), {aboveBaseline} buses above base service, {adjusted} intervals changed.");
                int requestedBeforeAllocation = 0;
                foreach (var request in requests) requestedBeforeAllocation += request.Desired;
                if (requestedBeforeAllocation > available)
                    ModEntry.Log.Info($"Fleet demand before allocation: {requestedBeforeAllocation} buses for {available} slots; assigned target {target}.");
                if (requestedBeforeAllocation > available)
                    ModEntry.Log.Info($"Fleet shortfall: {available} slots, {requestedBeforeAllocation} requested, {target} assigned including fixed service.");
                var numbers = GetComponentLookup<RouteNumber>(true);
                for (int rank = 0; rank < 3; rank++)
                {
                    int busiest = -1;
                    int waiting = 0;
                    for (int i = 0; i < loads.Length; i++)
                    {
                        if (loads[i].Waiting <= waiting) continue;
                        waiting = loads[i].Waiting;
                        busiest = i;
                    }
                    if (busiest < 0) break;
                    LineLoad load = loads[busiest];
                    int number = numbers.TryGetComponent(routes[busiest], out RouteNumber lineNumber) ? lineNumber.m_Number : 0;
                    ModEntry.Log.Info($"Busy route #{number}: {load.Stops} stops, {load.Waiting} waiting, {load.Aboard} aboard, buses {load.Vehicles}/{requests[busiest].Target} assigned/target, need {requests[busiest].Desired}, capacity {requests[busiest].Seats}, baseline {requests[busiest].Baseline}, limit {requests[busiest].Ceiling}, meters {requests[busiest].Meters:F0}, measured cycle {GameUnits.ToMinutes(cycles[busiest]):F1} game min.");
                    loads[busiest].Waiting = 0;
                }
            }
        }

        internal static bool HasManualVehicleCount(Entity route, BufferLookup<Policy> policies,
            BufferLookup<Game.Prefabs.RouteModifierData> policyModifiers)
        {
            if (!policies.TryGetBuffer(route, out var activePolicies)) return false;
            foreach (Policy policy in activePolicies)
            {
                if ((policy.m_Flags & PolicyFlags.Active) == 0 ||
                    !policyModifiers.TryGetBuffer(policy.m_Policy, out var modifiers)) continue;
                foreach (var modifier in modifiers)
                    if (modifier.m_Type == RouteModifierType.VehicleInterval) return true;
            }
            return false;
        }

        private static float MeasuredCycle(Entity route, float dwell, BufferLookup<RouteSegment> segments,
            ComponentLookup<PathInformation> paths, out float meters)
        {
            meters = 0f;
            if (!segments.TryGetBuffer(route, out DynamicBuffer<RouteSegment> legs) || legs.Length == 0) return 0f;
            float cycle = dwell;
            for (int i = 0; i < legs.Length; i++)
            {
                if (!paths.TryGetComponent(legs[i].m_Segment, out PathInformation path) || path.m_Duration <= 0f ||
                    (path.m_State & (PathFlags.Pending | PathFlags.Scheduled | PathFlags.Failed |
                        PathFlags.Obsolete | PathFlags.CachedObsolete)) != 0) return 0f;
                cycle += path.m_Duration;
                meters += math.max(0f, path.m_Distance);
            }
            return cycle;
        }

        internal static bool SetInterval(Entity route, float factor, BufferLookup<RouteModifier> modifiers)
        {
            int index = (int)RouteModifierType.VehicleInterval;
            if (!modifiers.TryGetBuffer(route, out DynamicBuffer<RouteModifier> buffer)) return false;
            // Changing a ticket policy can clear or truncate the native modifier buffer.
            while (buffer.Length <= index) buffer.Add(default);
            RouteModifier modifier = buffer[index];
            if (math.abs(modifier.m_Delta.x) < 0.001f && math.abs(modifier.m_Delta.y - (factor - 1f)) < 0.000001f) return false;
            modifier.m_Delta = new float2(0f, factor - 1f);
            buffer[index] = modifier;
            return true;
        }

        protected override void OnGameLoaded(Colossal.Serialization.Entities.Context serializationContext)
        {
            base.OnGameLoaded(serializationContext);
            _pressure.Clear();
            _nextPressure.Clear();
            _ticks = 0;
            _wasNight = null;
        }

        [Preserve]
        public RidershipMonitor() { }
    }
}
