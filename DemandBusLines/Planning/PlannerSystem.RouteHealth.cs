using System.Collections.Generic;
using Game.Vehicles;
using DemandBusLines.Demand;
using DemandBusLines.Evaluation;
using Colossal.Entities;
using Game.Common;
using Game.Pathfind;
using Game.Policies;
using Game.Routes;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private bool PassengerLegReady(Entity segment, bool night) =>
            EntityManager.TryGetComponent(segment, out RouteInfo ride) &&
            ride.m_Duration > 0f && ride.m_Distance > 0f &&
            (ride.m_Flags & (night ? RouteInfoFlags.InactiveNight : RouteInfoFlags.InactiveDay)) == 0;

        private bool PlatformReady(Entity platform) =>
            EntityManager.TryGetComponent(platform, out TransportStop stop) && (stop.m_Flags & StopFlags.Active) != 0;

        private bool InServicePeriod(Route route, bool night) =>
            !RouteUtils.CheckOption(route, RouteOption.Inactive) &&
            !RouteUtils.CheckOption(route, night ? RouteOption.Day : RouteOption.Night);

        internal object[] OperationsSnapshot()
        {
            var rows = new List<object>();
            var names = World.GetExistingSystemManaged<Game.UI.NameSystem>();
            bool night = DemandSampler.IsNight(_time.normalizedTime);
            var policies = GetBufferLookup<Policy>(true);
            var policyModifiers = GetBufferLookup<Game.Prefabs.RouteModifierData>(true);
            using var candidates = _allTransportQuery.ToEntityArray(Unity.Collections.Allocator.Temp);
            foreach (Entity entity in candidates)
            {
                if (!EntityManager.TryGetComponent(entity, out Route route) || EntityManager.HasComponent<Deleted>(entity)) continue;
                if (!IsServiceBus(entity)) continue;
                bool owned = _servicePlans.ContainsKey(entity);
                var service = ReadService(entity,route);
                ConfirmService(entity, service);
                _serviceResult.TryGetValue(entity,out var serviceResult);
                int stops = 0, access = 0, waiting = 0, aboard = 0, vehicles = 0, boarding = 0;
                int legs = 0, failed = 0, pending = 0, firstFailure = 0;
                int firstAccessProblem = 0, firstRideProblem = 0, activePlatforms = 0, rideLegs = 0;
                int points = 0;
                if (EntityManager.TryGetBuffer(entity, true, out DynamicBuffer<RouteWaypoint> waypoints))
                    foreach (var item in waypoints)
                    {
                        points++;
                        Entity stop = item.m_Waypoint;
                        if (!EntityManager.TryGetComponent(stop, out Connected connected)) continue;
                        stops++;
                        bool exists = EntityManager.Exists(connected.m_Connected) &&
                            !EntityManager.HasComponent<Deleted>(connected.m_Connected);
                        bool accessible = exists && EntityManager.TryGetComponent(stop, out AccessLane lane) &&
                            EntityManager.Exists(lane.m_Lane) && !EntityManager.HasComponent<Deleted>(lane.m_Lane);
                        bool active = exists && PlatformReady(connected.m_Connected);
                        if (accessible) access++;
                        if (active) activePlatforms++;
                        if ((!accessible || !active) && firstAccessProblem == 0) firstAccessProblem = points;
                        if (EntityManager.TryGetComponent(stop, out WaitingPassengers queue)) waiting += queue.m_Count;
                    }
                if (EntityManager.TryGetBuffer(entity, true, out DynamicBuffer<RouteVehicle> fleet))
                    foreach (var item in fleet)
                    {
                        Entity vehicle = item.m_Vehicle;
                        if (!EntityManager.Exists(vehicle) || EntityManager.HasComponent<Deleted>(vehicle)) continue;
                        vehicles++;
                        int seats=0;
                        VehicleLoad(vehicle,ref aboard,ref seats);
                        if (EntityManager.TryGetComponent(vehicle, out PublicTransport bus) &&
                            (bus.m_State & PublicTransportFlags.Boarding) != 0) boarding++;
                    }
                if (EntityManager.TryGetBuffer(entity, true, out DynamicBuffer<RouteSegment> segments))
                    foreach (var item in segments)
                    {
                        legs++;
                        if (!EntityManager.TryGetComponent(item.m_Segment, out PathInformation leg) ||
                            (leg.m_State & (PathFlags.Pending | PathFlags.Scheduled | PathFlags.Obsolete | PathFlags.CachedObsolete)) != 0)
                            pending++;
                        else if ((leg.m_State & PathFlags.Failed) != 0 || leg.m_Distance < 0f)
                        {
                            failed++;
                            if (firstFailure == 0) firstFailure = legs;
                        }
                        else if (PassengerLegReady(item.m_Segment, night)) rideLegs++;
                        else if (firstRideProblem == 0) firstRideProblem = legs;
                    }
                var profile = owned ? PlanFor(entity, route.m_OptionMask) : 0u;
                int target = ServiceProfile.Decode(profile, night);
                int number = EntityManager.TryGetComponent(entity, out RouteNumber n) ? n.m_Number : 0;
                bool inactive = !InServicePeriod(route, night);
                bool manualPolicy = RidershipMonitor.HasManualVehicleCount(entity, policies, policyModifiers);
                bool dispatchProtected = owned && IsProtectedRoute(entity);
                int effectiveMode = owned ? FleetModeFor(entity, manualPolicy, dispatchProtected) : ManualFleet;
                _controls.TryGetValue(entity, out var control);
                OperationHistory history = control?.History;
                string status = owned && IsCapacityHeld(entity) ? "capacityHold" : inactive ? "offDuty" : failed > 0 || legs == 0 || points != legs || stops < 2 ||
                    (route.m_Flags & RouteFlags.Complete) == 0 ? "pathBroken" : pending > 0 ? "routing" :
                    access < stops || activePlatforms < stops || rideLegs < legs ? "missingAccess" :
                    vehicles == 0 ? "noVehicle" : "inService";
                string issue = status == "missingAccess" ? "inaccessible" : status != "inService" ? status :
                    history?.ZeroSamples >= 4 && waiting == 0 && aboard == 0 ? "noPassengers" : "";
                bool managed = !inactive && effectiveMode != ManualFleet;
                _repairStatus.TryGetValue(entity, out var repairState);
                string name = names != null && names.TryGetCustomName(entity, out string customName)
                    ? customName : names?.GetRenderedLabelName(entity);
                rows.Add(new { number, name, owned, ops=LineSettings(entity,service.fare), service, serviceResult, repairState, inTrial = _swapNew.Contains(entity), day = ServiceProfile.Decode(profile,false), night = ServiceProfile.Decode(profile,true),
                    maxPlan = ServiceProfile.MaxVehiclesPerLine, key = entity.Index, version = entity.Version, stops, access, waiting, aboard, vehicles, boarding,
                    legs, failed, pending, firstFailure, target, status, activePlatforms, rideLegs, issue,
                    issueLeg = firstFailure > 0 ? firstFailure : firstAccessProblem > 0 ? firstAccessProblem : firstRideProblem,
                    locked = control?.Locked ?? false, edited = control?.Edited ?? false, managed, manualPolicy, dispatchProtected,
                    fleetMode = control?.FleetMode ?? -1, effectiveMode,
                    dynamicTarget = managed ? (history?.Latest.Target ?? 0) : 0,
                    avgWait = history?.Latest.Wait ?? 0f, samples = history?.Recent.Count ?? 0,
                    peakWaiting = history?.PeakWaiting ?? 0, peakAboard = history?.PeakAboard ?? 0,
                    zeroSamples = history?.ZeroSamples ?? 0, history = history?.Snapshot() ?? System.Array.Empty<object>() });
            }
            return rows.ToArray();
        }

        internal (int Lines, int Interrupted, int Recalculating) ReadRouteHealth()
        {
            int lines = 0, interrupted = 0, recalculating = 0;
            foreach (Entity entity in _emitted)
            {
                if (!EntityManager.TryGetComponent(entity, out Route route) ||
                    EntityManager.HasComponent<Deleted>(entity)) continue;
                lines++;
                if ((route.m_Flags & RouteFlags.Complete) == 0 ||
                    !EntityManager.HasBuffer<RouteWaypoint>(entity) || !EntityManager.HasBuffer<RouteSegment>(entity))
                {
                    interrupted++;
                    continue;
                }
                bool broken = false, pending = false;
                int stops = 0;
                var waypoints = EntityManager.GetBuffer<RouteWaypoint>(entity, true);
                var segments = EntityManager.GetBuffer<RouteSegment>(entity, true);
                if (segments.Length != waypoints.Length) broken = true;
                foreach (RouteWaypoint waypoint in waypoints)
                {
                    if (!EntityManager.TryGetComponent(waypoint.m_Waypoint, out Connected stop)) continue;
                    if (!EntityManager.Exists(stop.m_Connected) || EntityManager.HasComponent<Deleted>(stop.m_Connected))
                        broken = true;
                    else stops++;
                }
                foreach (RouteSegment segment in segments)
                {
                    if (!EntityManager.TryGetComponent(segment.m_Segment, out PathInformation path) ||
                        (path.m_State & (PathFlags.Pending | PathFlags.Scheduled | PathFlags.Obsolete | PathFlags.CachedObsolete)) != 0)
                        pending = true;
                    else if ((path.m_State & PathFlags.Failed) != 0 || path.m_Distance < 0f)
                        broken = true;
                }
                if (broken || stops < 2) interrupted++;
                else if (pending) recalculating++;
            }
            return (lines, interrupted, recalculating);
        }
    }
}
