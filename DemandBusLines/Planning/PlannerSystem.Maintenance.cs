using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Game.Common;
using Game.Pathfind;
using Game.Routes;
using Game.SceneFlow;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private Game.Simulation.SimulationSystem _clock;
        private bool _automaticPlan, _backgroundPreview, _maintenanceSuspended, _timersSet;
        private uint _lastCheck, _lastPlan, _lastServiceCheck;
        private ulong _lastAdded;
        private int _autoTrial = -1;
        private readonly Queue<int> _autoCandidates = new Queue<int>();
        private readonly Dictionary<Entity, uint> _brokenSince = new Dictionary<Entity,uint>();
        private readonly Dictionary<Entity, uint> _lastRepair = new Dictionary<Entity,uint>();
        private readonly Dictionary<Entity, int> _repairCount = new Dictionary<Entity,int>();
        private readonly Dictionary<Entity, string> _repairStatus = new Dictionary<Entity,string>();
        private void ReportRepair(Entity route, string state, string activity)
        {
            if (_repairStatus.TryGetValue(route, out var previous) && previous == state) return;
            _repairStatus[route] = state;
            RecordActivity(activity, EntityManager.TryGetComponent(route, out RouteNumber n) ? n.m_Number : 0, route);
        }
        private (Entity, Entity) _lastCorridor;
        private Entity _repairTarget;
        private EntityQuery _allTransportQuery;
        internal int RoadsideCount
        {
            get
            {
                int count = 0;
                using var stops = _roadsideStopQuery.ToEntityArray(Allocator.Temp);
                foreach (var stop in stops) if (IsRoadsideStop(stop)) count++;
                return count;
            }
        }

        // Session controls never change the saved service choices or the save format.
        internal object AutomationSnapshot(int protectedLineCount = -1) => new
        {
            autoImprove=_autoImprove,autoStructure=_autoStructure,autoRelocate=_autoRelocate,autoJudge=_autoJudge,
            operations=CitySettings(), evolution=EvolutionView(),
            fleetMode = _cityFleetMode, fleetModeLocked = IsBusy || _needsReclaim,
            trialInspectionBlocked = TrialInspectionBlocked,
            autoRepair = AutoRepair, autoExpand = AutoExpand,
            paused = _pausedByPlayer, suspended = _maintenanceSuspended,
            lastScan = _lastScanFrame.HasValue ? ElapsedMinutes(_lastScanFrame.Value) : -1,
            nextScan = _timersSet ? MinutesLeft(_lastCheck, 1024) : -1,
            nextPlan = _timersSet ? MinutesLeft(_lastPlan, GameUnits.TicksPerDay / 4) : -1,
            newDemand = _sampler != null && _sampler.AddedSinceLoad > _lastAdded,
            recent = ActivitySnapshot(),
            autoSuggest = AutoSuggest, deepDiagnostics = DeepDiagnostics,
            protectedLines = protectedLineCount < 0 ? ProtectedLineCount() : protectedLineCount
        };

        private uint? _lastScanFrame;
        private readonly List<(uint Frame, string Key, int Line, Entity Route)> _activity = new List<(uint, string, int, Entity)>();
        private int ElapsedMinutes(uint frame) => _clock == null ? 0 :
            (int)(unchecked(_clock.frameIndex - frame) / GameUnits.TicksPerMinute);
        private int MinutesLeft(uint frame, uint interval)
        {
            if (_clock == null) return -1;
            uint elapsed = unchecked(_clock.frameIndex - frame);
            return elapsed >= interval ? 0 : (int)Math.Ceiling((interval - elapsed) / GameUnits.TicksPerMinute);
        }
        private object ActivitySnapshot() => _activity.Select(e =>
            new { key = e.Key, line = e.Line, routeKey = e.Route.Index, routeVersion = e.Route.Version, ago = ElapsedMinutes(e.Frame) }).ToArray();
        // Keep frequent interval updates from displacing repair and planning events.
        internal void RecordDispatch(int changes)
        {
            if (_clock == null || _pausedByPlayer || changes <= 0) return;
            if (_activity.Count > 0 && _activity[0].Key == "dispatchChanged" &&
                unchecked(_clock.frameIndex - _activity[0].Frame) < GameUnits.TicksPerDay / 24)
            {
                var recent = _activity[0];
                _activity[0] = (recent.Frame, recent.Key, recent.Line + changes, Entity.Null);
                return;
            }
            RecordActivity("dispatchChanged", changes);
        }
        private void RecordActivity(string key, int line = 0, Entity route = default)
        {
            if (_clock == null) return;
            if (_activity.Count == 12) _activity.RemoveAt(11);
            _activity.Insert(0, (_clock.frameIndex, key, line, route));
            switch (key)
            {
                case "suggestReady":
                case "repairVerified":
                case "additionCreated":
                case "additionUsed":
                case "additionEmpty":
                case "additionNoBus":
                case "keptTrial":
                case "undoneTrial":
                    ModEntry.Log.Info($"Operations activity: {key}, route {line}.");
                    break;
            }
        }

        private void ResetMaintenance()
        {
            CancelCleanup();
            _lastCorridor = default;
            _backgroundPreview = _automaticPlan = _timersSet = _maintenanceSuspended = PanelOpen = false;
            _lastCheck = _lastPlan = _lastServiceCheck = 0;
            _pausedByPlayer = false;
            _lastScanFrame = null;
            _activity.Clear();
            ResetOperationsSession();
            _serviceRequests.Clear();
            _serviceResult.Clear();
            _expansionFollowup.Clear();
            _lastAdded = 0;
            _brokenSince.Clear();
            _lastRepair.Clear();
            _repairCount.Clear(); _repairStatus.Clear();
            _autoCandidates.Clear();
            _repairTarget = Entity.Null;
            _resolveSwap = null;
            Notice = "";
        }

        private void StaleNetwork()
        {
            InvalidatePreview();
            Notify("预览后线路、站序或保护状态有变。旧网保留，请重新计算。",
                "Routes, calls or protections changed. Existing service kept. Calculate a new preview.");
        }

        internal bool ChangeAutomation(string key, int value)
        {
            bool trialOption=key=="autoImprove" || key=="autoStructure" || key=="autoRelocate" || key=="autoJudge";
            if ((IsBusy && !(_building!=null && (key=="paused" || (trialOption && value==0)))) ||
                _needsReclaim) return false;
            if (key == "paused")
            {
                if (value != 0 && value != 1) return false;
                _pausedByPlayer = value == 1;
                if (_pausedByPlayer) _lastCorridor = default;
                RecordActivity(_pausedByPlayer ? "pausedNow" : "resumedNow");
                return true;
            }
            if (!SetAutomation(key, value)) return false;
            if (trialOption || key == "autoRepair" || key == "autoExpand" || key == "autoSuggest")
            {
                _maintenanceSuspended = false;
                if (key == "autoExpand") _lastCorridor = default;
                if (key == "autoRepair") { _brokenSince.Clear(); _repairCount.Clear(); _repairStatus.Clear(); }
            }
            Notice = "";
            return true;
        }

        internal void Manage(int key, int version, string action, int value)
        {
            var route = new Entity { Index = key, Version = version };
            if (IsBusy || _needsReclaim || !Live(route) || !_servicePlans.ContainsKey(route) || IsSwapBackup(route))
            {
                Notify("线路正在更新，请重新选择。", "Line updating. Select it again.");
                return;
            }
            if (action == "repair")
            {
                if (_swapNew.Contains(route))
                {
                    NotifyAction("lineTrial");
                    return;
                }
                if (IsProtectedRoute(route))
                {
                    Notify("线路已保护，请先解除锁定或确认名称及站序。","Protected line. Unlock it or accept the edited name and stops first.");
                    return;
                }
                _repairTarget = route;
                return;
            }
            if (PendingSwap && action == "release")
            {
                Notify("先完成替换或恢复旧网，再移交线路。","Finish or undo the pending replacement first.");
                return;
            }
            if (action == "fleetMode" && (_serviceRequests.ContainsKey(route) ||
                Evaluation.RidershipMonitor.HasManualVehicleCount(route, GetBufferLookup<Game.Policies.Policy>(true),
                    GetBufferLookup<Game.Prefabs.RouteModifierData>(true))))
            {
                Notify("请先解除手动配车或等待上次修改生效。", "Clear the manual override or wait for the previous change.");
                return;
            }
            if (SetRouteControl(key, version, action, value))
            {
                if (_previewMode && (action == "locked" || action == "acceptEdits" || action == "release"))
                    StaleNetwork();
                else Notice = "";
            }
            else Notify("操作未生效，请检查线路保护或调度状态。", "Not applied. Check protection and dispatch settings.");
        }

        // 0 healthy, 1 path or access needs refreshing, 2 missing infrastructure.
        private int Fault(Entity route, out int at, out bool routing)
        {
            at = 0;
            routing = false;
            if (!Live(route) || !EntityManager.TryGetBuffer(route, true, out DynamicBuffer<RouteSegment> legs) ||
                !EntityManager.TryGetBuffer(route, true, out DynamicBuffer<RouteWaypoint> calls) ||
                calls.Length < 2 || calls.Length != legs.Length) return 2;
            bool night = Demand.DemandSampler.IsNight(_time.normalizedTime);
            bool service = InServicePeriod(EntityManager.GetComponentData<Route>(route), night);
            int fault = 0, connected = 0;
            for (int i = 0; i < calls.Length; i++)
            {
                var waypoint = calls[i].m_Waypoint;
                if (!EntityManager.Exists(waypoint) || EntityManager.HasComponent<Deleted>(waypoint)) { at = i; return 2; }
                if (EntityManager.TryGetComponent(waypoint, out Connected link))
                {
                    connected++;
                    if (!EntityManager.Exists(link.m_Connected) || EntityManager.HasComponent<Deleted>(link.m_Connected))
                    { at = i; return 2; }
                    if (fault == 0 && (!EntityManager.TryGetComponent(waypoint, out AccessLane access) ||
                        !EntityManager.Exists(access.m_Lane) || (service && !PlatformReady(link.m_Connected)))) { at = i; fault = 1; }
                }
                var segment = legs[i].m_Segment;
                if (!EntityManager.Exists(segment) || EntityManager.HasComponent<Deleted>(segment)) { at = i; return 2; }
                if (!EntityManager.TryGetComponent(segment, out PathInformation path) ||
                    (path.m_State & (PathFlags.Pending | PathFlags.Scheduled | PathFlags.Obsolete | PathFlags.CachedObsolete)) != 0)
                    routing = true;
                else if (fault == 0 && ((path.m_State & PathFlags.Failed) != 0 || path.m_Distance < 0f ||
                    (service && !PassengerLegReady(segment, night)))) { fault = 1; at = i; }
            }
            if (connected < 2 || (EntityManager.GetComponentData<Route>(route).m_Flags & RouteFlags.Complete) == 0)
                return 2;
            return fault;
        }

        private void MarkUpdated(Entity entity)
        {
            if (entity != Entity.Null && EntityManager.Exists(entity) && !EntityManager.HasComponent<Deleted>(entity)
                && !EntityManager.HasComponent<Updated>(entity)) EntityManager.AddComponent<Updated>(entity);
        }

        private void RetryFault(Entity route, bool automatic)
        {
            if (!Live(route) || IsProtectedRoute(route)) return;
            int issue = Fault(route, out int at, out bool routing);
            if (issue == 2 || routing)
            {
                if (!automatic)
                    Notify(routing ? "游戏仍在寻路，请稍后检查。" : "站点缺失或线路不完整，请在“试改线路”里选择“寻找替代站”。",
                        routing ? "Routing still in progress." : "A stop is missing or the line is incomplete. Open Try changes and choose Find a replacement.");
                return;
            }
            // Copy the affected handles before structural changes invalidate buffers.
            var calls = EntityManager.GetBuffer<RouteWaypoint>(route, true);
            var legs = EntityManager.GetBuffer<RouteSegment>(route, true);
            Entity current = calls[at].m_Waypoint, next = calls[(at+1)%calls.Length].m_Waypoint;
            Entity before = legs[(at+legs.Length-1)%legs.Length].m_Segment, leg = legs[at].m_Segment;
            if (issue == 1)
            {
                MarkUpdated(current); MarkUpdated(next);
                MarkUpdated(before); MarkUpdated(leg);
            }
            MarkUpdated(route);
            _writer.RefreshPassengerPaths(route);
            ReportRepair(route,"repairPending","repairRequested");
            ModEntry.Log.Info($"Requested route path repair: line {BusNo(route)}, automatic={automatic}.");
            _lastRepair[route] = _clock.frameIndex;
            _repairCount.TryGetValue(route, out int attempts);
            _repairCount[route] = attempts+1;
            if (issue == 1)
                Notify("已请求重算第 {0} 段及相邻连接，保留原站序。",
                    "Requested a path refresh for section {0} and nearby connections. Stops unchanged.", at + 1);
            else
                Notify("已请求刷新乘客寻路连接，站序未变。",
                    "Requested a refresh of passenger paths. Stops unchanged.");
        }

        private void MaintainNetwork()
        {
            if (_resolveSwap.HasValue)
            {
                bool keep=_resolveSwap.Value;
                bool trial=_trialKind!=0;
                ResolveSwap(keep);
                if (trial && !PendingSwap)
                {
                    _evolutionMessage=keep?"keptTrial":"undoneTrial";
                    RecordActivity(_evolutionMessage);
                    _lastEvolution=_clock.frameIndex;
                }
                return;
            }
            if (_orphanCheck.Count != 0) { CleanAbandonedStops(); return; }
            if (_repairTarget != Entity.Null)
            {
                Entity route = _repairTarget;
                _repairTarget = Entity.Null;
                RetryFault(route, false);
                return;
            }
            if (_clock == null) return;
            if (_serviceRequests.Count > 0 && unchecked(_clock.frameIndex - _lastServiceCheck) >= 64)
            {
                _lastServiceCheck = _clock.frameIndex;
                ReviewServiceRequests();
            }
            if (ReviewLightRoutes()) return;
            if (ProcessEvolution(_clock.frameIndex)) return;
            if (_pausedByPlayer || _maintenanceSuspended || PendingSwap) return;

            if (_automaticPlan && _previewMode && Status == PlannerStatus.PreviewReady)
            {
                if (AutoExpand && !PanelOpen) AdvanceExpansion();
                else
                {
                    _automaticPlan = false;
                    RecordActivity("suggestReady");
                    Notify("近期出行建议已更新，等待你选择。","Updated recommendations are ready for review.");
                }
                return;
            }
            uint frame = _clock.frameIndex;
            if (!_timersSet)
            {
                _lastCheck = _lastPlan = frame;
                _timersSet = true;
                return;
            }
            if (unchecked(frame - _lastCheck) < 1024) return;
            _lastCheck = frame;
            if (AutoRepair || AutoSuggest || AutoExpand || _autoRelocate || _autoImprove || _autoStructure) _lastScanFrame = frame;
            if (AutoRepair || _autoRelocate || _repairStatus.Count != 0) ScanDamage(frame);
            if (_offer!=null || !AutomationRules.CanPlan(AutoSuggest, AutoExpand, PanelOpen, _previewMode && !_backgroundPreview,
                unchecked(frame - _lastPlan), GameUnits.TicksPerDay, ObservedJourneyCount,
                _sampler.AddedSinceLoad, _lastAdded)) return;
            if (!RequestPreview(AutomationRules.RecommendationLimit)) return;
            _extension = true;
            _lastPlan = frame;
            _lastAdded = _sampler.AddedSinceLoad;
            _automaticPlan = _backgroundPreview = true;
            RecordActivity("startPlan");
            Notify("正在根据近期出行计算建议。", "Planning from recent trips.");
        }

        private void ScanDamage(uint frame)
        {
            foreach (Entity route in _emitted)
            {
                if ((!AutoRepair && !_autoRelocate && !_repairStatus.ContainsKey(route)) || !Live(route) || IsProtectedRoute(route) ||
                    !InServicePeriod(EntityManager.GetComponentData<Route>(route),Demand.DemandSampler.IsNight(_time.normalizedTime))) continue;
                int issue = Fault(route, out _, out bool routing);
                if (routing) { _brokenSince.Remove(route); continue; }
                if (issue != 1)
                {
                    _brokenSince.Remove(route);
                    if (issue == 2) ReportRepair(route,"stopMissing","stopMissing");
                    else
                    {
                        if (_repairStatus.Remove(route))
                            RecordActivity("repairVerified", EntityManager.TryGetComponent(route,out RouteNumber number) ? number.m_Number : 0, route);
                        _repairCount.Remove(route);
                    }
                    continue;
                }
                if (!_brokenSince.TryGetValue(route, out uint since)) { _brokenSince[route] = frame; continue; }
                bool attempted = _lastRepair.TryGetValue(route, out uint last);
                _repairCount.TryGetValue(route, out int n);
                if (n >= 2 && attempted && unchecked(frame - last) >= 4096)
                    ReportRepair(route,"repairLimit","repairLimit");
                if (!AutoRepair || !AutomationRules.CanRepair(unchecked(frame - since), attempted, unchecked(frame - last),
                    GameUnits.TicksPerDay, n)) continue;
                RetryFault(route, true);
                break;
            }
        }

        // A successful install is not a ridership observation. Check the next
        // twelve operating samples without ever retiring a line based on a snapshot.
        private readonly Dictionary<Entity,int> _expansionFollowup = new Dictionary<Entity,int>();
        private void TrackExpansion(Entity line)
        {
            _expansionFollowup[line] = OperationHistory.Limit;
            RecordActivity("additionCreated", EntityManager.TryGetComponent(line,out RouteNumber number) ? number.m_Number : 0, line);
        }

        internal void ObserveExpansion(Entity route, bool running, int aboard, int vehicles)
        {
            if (_pausedByPlayer || !_expansionFollowup.TryGetValue(route,out int remaining)) return;
            if (IsProtectedRoute(route)) { _expansionFollowup.Remove(route); return; }
            if (!running) return;
            if (aboard == 0 && remaining > 1) { _expansionFollowup[route] = remaining - 1; return; }
            _expansionFollowup.Remove(route);
            RecordActivity(aboard > 0 ? "additionUsed" : vehicles > 0 ? "additionEmpty" : "additionNoBus",
                EntityManager.TryGetComponent(route,out RouteNumber number) ? number.m_Number : 0, route);
        }

        private void AdvanceExpansion()
        {
            if (_baseline == null || _baseline.Skipped > 0)
            {
                _automaticPlan = false;
                _lastCorridor = default;
                RecordActivity("partialPlan");
                Notify("现有线路有未能评估的站段，本轮仅提供建议。","Some existing service could not be assessed. Suggestions only.");
                return;
            }
            if (AutomationRules.MatchesTrial(_autoTrial, _sizingIds?.Count ?? 0,
                _sizingIds?.FirstOrDefault() ?? -1, _sizingReplace, _sizingToken, _previewScenario.Token,
                _selectionWork != null) &&
                _sizingImpact != null && _sizingImpact.Gained > 0 &&
                _sizingImpact.Lost == 0 && _sizingImpact.Duplicated == 0 && !IsExistingDuplicate(_autoTrial))
            {
                var line = _allLines[_autoTrial];
                var first = _allStops[line.FirstStop];
                var far = first;
                for (int j = 1; j < line.StopCount; j++)
                {
                    var stop = _allStops[line.FirstStop + j];
                    if (math.distancesq(first.Position, stop.Position) > math.distancesq(first.Position, far.Position)) far = stop;
                }
                var key = first.Road.Index < far.Road.Index ? (first.Road,far.Road) : (far.Road,first.Road);
                if (_lastCorridor.Equals(key) && first.Road != Entity.Null && far.Road != first.Road)
                {
                    _lastCorridor = default;
                    ApplyPreview(_previewScenario.Token, new[] { _autoTrial }, null, false);
                    if (_stage == Stage.PreviewCommit)
                    {
                        RecordActivity("addRequested");
                        Notify("连续两次检测到同一缺口，正在追加 1 条线路。","Persistent gap detected twice. Adding one line.");
                    }
                }
                else
                {
                    _lastCorridor = key;
                    _automaticPlan = false;
                    StopSizing();
                    RecordActivity("repeatPlan");
                    Notify("发现可补充的走廊，下一轮会再次核对。","New corridor suggested. Will recheck next cycle.");
                }
                return;
            }
            while (_autoCandidates.Count > 0)
            {
                int id = _autoCandidates.Dequeue();
                if (IsExistingDuplicate(id)) continue;
                _autoTrial = id;
                ScheduleSelection(_previewScenario.Token, new[]{id});
                return;
            }
            _lastCorridor = default;
            _automaticPlan = false;
            StopSizing();
            RecordActivity("noImprovement");
            Notify("本轮没有找到可增加覆盖的线路。","No additional coverage found this cycle.");
        }
    }
}
