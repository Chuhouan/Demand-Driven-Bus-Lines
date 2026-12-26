using System;
using System.Collections.Generic;
using Colossal.Entities;
using Game.Common;
using Game.Pathfind;
using Game.Policies;
using Game.Prefabs;
using Game.Routes;
using Game.Simulation;
using Game.UI.InGame;
using Unity.Entities;
using Unity.Mathematics;
using Refresh = Game.Policies.RouteModifierInitializeSystem.RouteModifierRefreshData;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private Entity _farePolicy, _fleetPolicy;
        private readonly Dictionary<Entity,ServiceRequest> _serviceRequests = new Dictionary<Entity,ServiceRequest>();
        private readonly Dictionary<Entity,string> _serviceResult = new Dictionary<Entity,string>();

        private void TrackService(Entity route, string action, int value)
        {
            _serviceRequests[route] = new ServiceRequest(action,value,_clock.frameIndex);
            _serviceResult[route] = "servicePending";
        }

        private void ConfirmService(Entity route, ServiceReadout read)
        {
            if (!_serviceRequests.TryGetValue(route,out var request) || _clock == null) return;
            string result = request.Check(_clock.frameIndex,read.hasFleetPolicy,read.count,read.fare,read.charged);
            if (result == "servicePending") return;
            _serviceRequests.Remove(route);
            ConfirmPrice(route,request,result);
            _serviceResult[route] = result;
            RecordActivity(result,EntityManager.TryGetComponent(route,out RouteNumber number) ? number.m_Number : 0, route);
        }

        private void ReviewServiceRequests()
        {
            if (_serviceRequests.Count == 0) return;
            foreach (Entity route in new List<Entity>(_serviceRequests.Keys))
            {
                if (!IsServiceBus(route))
                {
                    _serviceRequests.Remove(route);
                    _serviceResult.Remove(route);
                    if(_bulkTargets.Remove(route))_fareFailed++;
                    continue;
                }
                ConfirmService(route,ReadService(route,EntityManager.GetComponentData<Route>(route)));
            }
        }

        internal int AdaptiveFloor(Entity route, int baseline, bool night, bool empty, int assigned, int normalFloor)
        {
            if (!_controls.TryGetValue(route,out var control) || _clock == null) return baseline;
            var usage=_ops.For(route);
            bool eligible = usage.Age>=LineUsage.Samples(_ops.Protection) && !usage.Terminal && empty && baseline >= 4 && assigned > 0 && normalFloor < baseline &&
                Fault(route,out _,out bool routing) == 0 && !routing;
            return control.History.DemandFloor(baseline,night,_clock.frameIndex,eligible,assigned,normalFloor);
        }
        internal void ConfigureServicePolicies(Entity fare, Entity fleet)
        {
            _farePolicy = fare;
            _fleetPolicy = fleet;
        }

        // Unmanaged buses are visible only for native player edits. They never join _emitted.
        internal bool HasServiceRequests => _serviceRequests.Count != 0;

        internal bool IsServiceBus(Entity e)
        {
            return Live(e) && !IsSwapBackup(e) && !_savedDrafts.Contains(e) && !_pendingRoutes.Exists(pair => pair.Key == e)
                && !EntityManager.HasComponent<Game.Tools.Temp>(e)
                && EntityManager.HasComponent<TransportLine>(e)
                && EntityManager.TryGetComponent(e, out PrefabRef prefab)
                && EntityManager.TryGetComponent(prefab.m_Prefab, out TransportLineData data)
                && data.m_TransportType == TransportType.Bus && !data.m_CargoTransport;
        }

        private struct ServiceReadout
        {
            public int fare, charged, fareMax, fareMin, count, min, max;
            public bool hasFarePolicy, hasFleetPolicy, otherFleet, canPrice, canCount;
            internal float cycle, interval;
        }

        private static float NativeInterval(RouteModifierData data, float delta, float interval)
        {
            RouteModifier modifier = default;
            Refresh.AddModifierData(ref modifier, data, delta);
            return (interval + modifier.m_Delta.x) * (1f + modifier.m_Delta.y);
        }

        private bool VehicleModifier(out RouteModifierData data)
        {
            if (EntityManager.TryGetBuffer(_fleetPolicy, true, out DynamicBuffer<RouteModifierData> modifiers))
                foreach (var item in modifiers)
                    if (item.m_Type == RouteModifierType.VehicleInterval) { data = item; return true; }
            data = default;
            return false;
        }

        private ServiceReadout ReadService(Entity e, Route route)
        {
            var result = new ServiceReadout { charged = EntityManager.GetComponentData<TransportLine>(e).m_TicketPrice };
            if (!EntityManager.TryGetBuffer(e, true, out DynamicBuffer<RouteModifier> mods)) return result;
            float price = 0;
            if (RouteUtils.CheckOption(route, RouteOption.PaidTicket))
                RouteUtils.ApplyModifier(ref price, mods, RouteModifierType.TicketPrice);
            result.fare = math.clamp((int)math.round(price), 0, 65535);
            if (EntityManager.TryGetBuffer(e, true, out DynamicBuffer<Policy> policies))
            {
                foreach (var policy in policies)
                {
                    if ((policy.m_Flags & PolicyFlags.Active) == 0) continue;
                    if (policy.m_Policy == _farePolicy) result.hasFarePolicy = true;
                    if (policy.m_Policy == _fleetPolicy) result.hasFleetPolicy = true;
                    else if (EntityManager.TryGetBuffer(policy.m_Policy, true, out DynamicBuffer<RouteModifierData> rules))
                        foreach (var rule in rules)
                            if (rule.m_Type == RouteModifierType.VehicleInterval) result.otherFleet = true;
                }
                if (_farePolicy != Entity.Null && EntityManager.TryGetComponent(_farePolicy, out PolicySliderData slider))
                {
                    result.fareMax = math.min(65535,(int)math.floor(slider.m_Range.max));
                    result.fareMin = math.max(1,(int)math.ceil(slider.m_Range.min));
                    result.canPrice = result.fareMax >= result.fareMin;
                }
            }
            if (!EntityManager.TryGetBuffer(e,true,out DynamicBuffer<RouteWaypoint> stops) ||
                !EntityManager.TryGetBuffer(e,true,out DynamicBuffer<RouteSegment> legs) ||
                stops.Length != legs.Length || stops.Length < 2) return result;
            var prefab = EntityManager.GetComponentData<PrefabRef>(e).m_Prefab;
            var line = EntityManager.GetComponentData<TransportLineData>(prefab);
            float cycle = 0;
            for (int i = 0; i < legs.Length; i++)
            {
                if (!EntityManager.TryGetComponent(legs[i].m_Segment, out PathInformation path) ||
                    (path.m_State & (PathFlags.Pending|PathFlags.Scheduled|PathFlags.Failed|PathFlags.Obsolete|PathFlags.CachedObsolete)) != 0 ||
                    !(path.m_Duration > 0f)) return result;
                cycle += path.m_Duration;
                if (EntityManager.HasComponent<VehicleTiming>(stops[i].m_Waypoint)) cycle += line.m_StopDuration;
            }
            if (!math.isfinite(cycle) || !(line.m_DefaultVehicleInterval > 0)) return result;
            result.cycle = cycle;
            result.interval = line.m_DefaultVehicleInterval;
            float current = result.interval;
            RouteUtils.ApplyModifier(ref current, mods, RouteModifierType.VehicleInterval);
            result.count = TransportLineSystem.CalculateVehicleCount(current, cycle);
            if (_fleetPolicy == Entity.Null || !policies.IsCreated ||
                !EntityManager.HasComponent<PolicySliderData>(_fleetPolicy) || !VehicleModifier(out var data)) return result;
            var range = EntityManager.GetComponentData<PolicySliderData>(_fleetPolicy).m_Range;
            var sliders = GetComponentLookup<PolicySliderData>(true);
            float low = Refresh.GetModifierDelta(data,range.min,_fleetPolicy,sliders);
            float high = Refresh.GetModifierDelta(data,range.max,_fleetPolicy,sliders);
            int a = TransportLineSystem.CalculateVehicleCount(NativeInterval(data,low,result.interval),cycle);
            int b = TransportLineSystem.CalculateVehicleCount(NativeInterval(data,high,result.interval),cycle);
            result.min = math.min(a,b);
            result.max = math.max(a,b);
            result.canCount = true;
            return result;
        }

        // Called exclusively from the game UI trigger, like VehicleCountSection and TicketPriceSection.
        internal void EditService(Entity e, bool owned, string action, int value, int night, PoliciesUISystem policies)
        {
            // Protection prevents automatic changes. A direct fare or vehicle policy
            // edit does not transfer ownership, alter stops or unlock the line.
            bool schedule = action == "plan" || action == "adaptivePlan";
            if (_clock == null || IsBusy || _needsReclaim || !IsServiceBus(e) || _handoffs.Contains(e)
                || owned != _servicePlans.ContainsKey(e))
            {
                Notify("线路正在更新，请稍后重试。", "Line updating. Try again shortly.");
                return;
            }
            if (_swapNew.Contains(e))
            {
                Notify("请先决定是否保留这条试运行线路。", "Decide whether to keep the trial lines or restore the original lines before changing service.");
                return;
            }
            if (schedule && owned && IsProtectedRoute(e))
            {
                Notify("启用昼夜调度前，请先解除线路保护。", "Remove protection before scheduling this line.");
                return;
            }
            var read = ReadService(e,EntityManager.GetComponentData<Route>(e));
            ConfirmService(e,read);
            if (_serviceRequests.ContainsKey(e))
            {
                Notify("上次修改还在等待游戏确认。","Waiting for the previous change to take effect.");
                return;
            }
            if (action == "autoService")
            {
                if (!owned || IsProtectedRoute(e) || read.otherFleet || !_controls.TryGetValue(e, out var settings) ||
                    (read.hasFleetPolicy && policies == null))
                {
                    NotifyAction("restoreDispatchBlocked");
                    return;
                }
                // Keep the original per-line day/night or adaptive selection whenever possible.
                if (settings.FleetMode == ManualFleet || (settings.FleetMode < 0 && _cityFleetMode == ManualFleet))
                    settings.FleetMode = _cityFleetMode == ManualFleet ? AdaptiveFleet : -1;
                if (!read.hasFleetPolicy)
                {
                    RestoreActiveFleetTarget();
                    _serviceResult[e] = "fleetReleased";
                    return;
                }
                action = "releaseCount";
            }
            if (action == "count" && !read.hasFleetPolicy &&
                Evaluation.RidershipMonitor.HasManualVehicleCount(e,GetBufferLookup<Policy>(true),GetBufferLookup<RouteModifierData>(true)))
            {
                Notify("其他配车策略正在管理本线。请先解除该设置。","Another vehicle policy is active. Clear it first.");
                return;
            }
            if(action=="inheritPrice")value=_ops.Price;
            if ((action == "price" || action=="inheritPrice") && read.canPrice && policies != null &&
                (value == 0 || (value >= read.fareMin && value <= read.fareMax)))
            {
                SetPrice(e,read,value,action=="price",policies);
                Notify("已提交票价。请查看游戏实际扣费金额。","Fare requested. Check the effective price.");
                return;
            }
            if (action == "count" && read.canCount && policies != null && value >= read.min && value <= read.max &&
                VehicleModifier(out var data))
            {
                var slider = EntityManager.GetComponentData<PolicySliderData>(_fleetPolicy);
                float interval = TransportLineSystem.CalculateVehicleInterval(read.cycle,value);
                RouteModifier modifier = default;
                if (data.m_Mode == ModifierValueMode.Absolute) modifier.m_Delta.x = interval - read.interval;
                else modifier.m_Delta.y = (interval - read.interval) / read.interval;
                float adjustment = Refresh.GetPolicyAdjustmentFromModifierDelta(data,Refresh.GetDeltaFromModifier(modifier,data),slider);
                if (!math.isfinite(adjustment))
                {
                    Notify("游戏未提供有效的车辆设置。","Vehicle settings are unavailable.");
                    return;
                }
                float delta = Refresh.GetModifierDelta(data,adjustment,_fleetPolicy,GetComponentLookup<PolicySliderData>(true));
                if (TransportLineSystem.CalculateVehicleCount(NativeInterval(data,delta,read.interval),read.cycle) != value)
                {
                    Notify("当前线路不能精确设置这个数量，请刷新范围。","This target is unavailable. Refresh the range.");
                    return;
                }
                PreserveFare(e,read,policies);
                policies.SetPolicy(e,_fleetPolicy,true,adjustment);
                TrackService(e,action,value);
                Notify("已向游戏提交配车目标。实际派车由车库和路况决定。","Requested a fleet target. Availability and roads affect dispatch.");
                return;
            }
            if (action == "releaseCount" && read.hasFleetPolicy && policies != null)
            {
                PreserveFare(e,read,policies);
                policies.SetPolicy(e,_fleetPolicy,false,0);
                TrackService(e,action,value);
                Notify("已请求解除游戏的固定配车设置。","Requested removal of the game fleet override.");
                return;
            }
            if (owned && (action == "plan" || action == "adaptivePlan") && !_pausedByPlayer &&
                _controls.TryGetValue(e,out var control) && !read.hasFleetPolicy &&
                value >= 1 && night >= 1 && value <= ServiceProfile.MaxVehiclesPerLine && night <= ServiceProfile.MaxVehiclesPerLine &&
                !Evaluation.RidershipMonitor.HasManualVehicleCount(e,GetBufferLookup<Policy>(true),GetBufferLookup<RouteModifierData>(true)))
            {
                _servicePlans[e] = (_servicePlans[e] & ServiceProfile.CapacityHold) | ServiceProfile.Encode(new PlannedLine { DayBuses=value, NightBuses=night });
                _serviceResult.Remove(e);
                control.FleetMode = action == "plan" ? BaselineFleet : AdaptiveFleet;
                RestoreActiveFleetTarget();
                Notify("昼夜配车已保存，下一轮运营检查时按新计划调车。","Day and night targets saved for the next service check.");
                return;
            }
            Notify("设置未应用。请核对当前范围、线路状态或游戏的配车设置。","Not applied. Check limits, route state and game policy.");
        }

        private void PreserveFare(Entity e,ServiceReadout read,PoliciesUISystem policies)
        {
            if (read.canPrice && !read.hasFarePolicy && read.fare >= read.fareMin && read.fare <= read.fareMax)
                policies.SetPolicy(e,_farePolicy,true,read.fare);
        }
    }
}
