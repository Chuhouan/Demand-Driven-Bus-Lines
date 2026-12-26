using System;
using System.Linq;
using System.Reflection;
using Colossal.UI.Binding;
using DemandBusLines.Planning;
using Game;
using Game.SceneFlow;
using Game.Settings;
using Game.UI;
using Game.UI.InGame;
using Game.Prefabs;
using Unity.Entities;
using Newtonsoft.Json;
using Unity.Mathematics;
using UnityEngine.Scripting;

namespace DemandBusLines.UI
{
    public sealed partial class PlannerPanelSystem : UISystemBase
    {
        private sealed class SettingEdit
        {
            public string Key { get; set; }
            public float Value { get; set; }
        }

        private sealed class PreviewSelection
        {
            public int Token { get; set; }
            public int[] Routes { get; set; }
            public int Epoch { get; set; }
            public string[] StopModels { get; set; }
            public string[] VehicleModels { get; set; }
            public bool Replace { get; set; }
            public bool Addition { get; set; }
            public bool? RoadNaming { get; set; }
            public int RebuildToken { get; set; }
            public int Existing { get; set; }
        }

        private sealed class PreviewRequest
        {
            public int Limit { get; set; }
            public int Epoch { get; set; }
            public string[] Hubs { get; set; }
        }

        private sealed class RouteEdit
        {
            public int Token { get; set; }
            public int Id { get; set; }
            public int[] Indices { get; set; }
        }
        private sealed class RouteChange
        {
            public int Key { get; set; }
            public int Version { get; set; }
            public int Epoch { get; set; }
            public int Night { get; set; }
            public bool Owned { get; set; }
            public string[] Targets { get; set; }
            public string Action { get; set; }
            public int Value { get; set; }
            public int? Hours { get; set; }
            public int? Protection { get; set; }
            public int? Threshold { get; set; }
            public int? PeakLimit { get; set; }
            public int? QueueLimit { get; set; }
        }

        private const string Group = "demandBusLines";
        // The save codec must still round-trip advanced values from earlier cities.
        private static readonly string[] Retired = {
            nameof(PlannerOptions.JobWeight),
            nameof(PlannerOptions.SchoolWeight),
            nameof(PlannerOptions.ObservedWorkWeight),
            nameof(PlannerOptions.ObservedSchoolWeight),
            nameof(PlannerOptions.ObservedShoppingWeight),
            nameof(PlannerOptions.ObservedLeisureWeight),
            nameof(PlannerOptions.ObservedHomeWeight),
            nameof(PlannerOptions.MaxDetourRatio),
            nameof(PlannerOptions.MaxRouteOverlap),
            nameof(PlannerOptions.MaxBackboneLines),
            nameof(PlannerOptions.MaxFeederLines),
            nameof(PlannerOptions.MaxExpressLines),
            nameof(PlannerOptions.BuildFeederLines),
            nameof(PlannerOptions.MinStopsPerLine),
            nameof(PlannerOptions.MaxStopsPerLine)
        };
        internal static readonly PropertyInfo[] Options = typeof(PlannerOptions)
            .GetProperties(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
            .Where(property => property.CanRead && property.CanWrite &&
                property.GetCustomAttribute<SettingsUISectionAttribute>() != null &&
                (property.GetCustomAttribute<SettingsUIHiddenAttribute>() == null || Retired.Contains(property.Name) ||
                    property.Name == nameof(PlannerOptions.UseRoadNames)) &&
                property.GetCustomAttribute<SettingsUIButtonAttribute>() == null &&
                (property.PropertyType == typeof(bool) || property.PropertyType == typeof(int) || property.PropertyType == typeof(float)))
            .OrderBy(property => property.MetadataToken)
            .ToArray();

        private PlannerSystem _planner;
        private EntityQuery _serviceConfig;
        private bool _serviceConfigured;
        private void ResolveServicePolicies()
        {
            if (_serviceConfigured || _serviceConfig.CalculateEntityCount() != 1) return;
            var prefabs = World.GetExistingSystemManaged<PrefabSystem>();
            if (prefabs == null) return;
            var config = prefabs.GetSingletonPrefab<UITransportConfigurationPrefab>(_serviceConfig);
            if (config == null || config.m_TicketPricePolicy == null || config.m_VehicleCountPolicy == null) return;
            var fare = prefabs.GetEntity(config.m_TicketPricePolicy);
            var fleet = prefabs.GetEntity(config.m_VehicleCountPolicy);
            _planner.ConfigureServicePolicies(fare,fleet);
            _serviceConfigured = fare != Entity.Null && fleet != Entity.Null;
        }
        private ValueBinding<bool> _available;
        private ValueBinding<string> _state;
        private ValueBinding<string> _settings;
        private float _settingsRoadScale;
        private ValueBinding<string> _previewMap;
        private ValueBinding<string> _previewScenario;
        private ValueBinding<string> _settingFeedback;
        private ValueBinding<string> _locale;
        private ValueBinding<string> _stopModels, _vehicleModels;
        private string _lastStopModels, _lastVehicleModels;
        private ValueBinding<string> _hubChoices;
        private ValueBinding<string> _selection;
        private ValueBinding<string> _operations;
        private ValueBinding<string> _lineSelection;
        private Entity _openingLine;
        private int _openingRequest, _openingFrames;
        private ValueBinding<string> _automation;
        private bool _watchReport, _haveHeading;
        private bool _open;
        private int _refreshFrames;
        private float2 _plannerHeading = new float2(1, 0);
        private int _settingRevision;

        public override GameMode gameMode => GameMode.Game;

        [Preserve]
        protected override void OnCreate()
        {
            base.OnCreate();
            _reportClock = GetEntityQuery(ComponentType.ReadOnly<Game.Common.TimeData>());
            RegisterLiveTravel();
            _serviceConfig = GetEntityQuery(ComponentType.ReadOnly<UITransportConfigurationData>());
            _planner = World.GetOrCreateSystemManaged<PlannerSystem>();
            AddBinding(_available = new ValueBinding<bool>(Group, "available", false));
            AddBinding(_state = new ValueBinding<string>(Group, "state", "{}"));
            AddBinding(_previewMap = new ValueBinding<string>(Group, "previewMap", "{}"));
            AddBinding(_previewScenario = new ValueBinding<string>(Group, "previewScenario", "{}"));
            AddBinding(_settings = new ValueBinding<string>(Group, "settings", "[]"));
            AddBinding(_settingFeedback = new ValueBinding<string>(Group, "settingFeedback", "{}"));
            AddBinding(_locale = new ValueBinding<string>(Group, "locale", "zh-HANS"));
            AddBinding(_vehicleModels = new ValueBinding<string>(Group, "vehicleModels", "[]"));
            AddBinding(_stopModels = new ValueBinding<string>(Group, "stopModels", "[]"));
            AddBinding(_passengerSeries = new ValueBinding<string>(Group, "passengerSeries", "{}"));
            AddBinding(_hubChoices = new ValueBinding<string>(Group, "hubChoices", "[]"));
            AddBinding(_selection = new ValueBinding<string>(Group, "selection", "{}"));
            AddBinding(_automation = new ValueBinding<string>(Group, "automation", "{}"));
            AddBinding(_lineSelection = new ValueBinding<string>(Group, "lineSelection", "{}"));
            AddBinding(new TriggerBinding<string>(Group, "selectBusLine", json => Parse<RouteChange>(json, SelectBusLine)));
            AddBinding(_operations = new ValueBinding<string>(Group, "operations", "[]"));
            AddBinding(new TriggerBinding<int>(Group, "moreRoutes", token => Run(() => _planner.MoreRoutes(token))));
            AddBinding(new TriggerBinding<int>(Group, "discardPreview", token => Run(() => _planner.DiscardPreview(token))));
            AddBinding(new TriggerBinding(Group, "cancelPlan", () => Run(_planner.RequestCancel)));
            AddBinding(new TriggerBinding<string>(Group, "measureSelection", json => ReadSelection(json, false)));
            AddBinding(new TriggerBinding<bool>(Group, "watch", Watch));
            AddBinding(new TriggerBinding<bool>(Group, "watchReport", visible =>
            {
                _watchReport = visible && _open && IsInCity();
                if (_watchReport) UpdatePassengerSeries();
            }));
            AddBinding(new TriggerBinding(Group, "refreshAssets", () =>
            {
                if (_open && IsInCity() && !_planner.IsBusy) RefreshAssets();
            }));
            AddBinding(new TriggerBinding<string>(Group, "planExtension", json => StartPlanFromPanel(json, false)));
            AddBinding(new TriggerBinding<string>(Group, "planCityRebuild", json => StartPlanFromPanel(json, true)));
            AddBinding(new TriggerBinding<int>(Group, "preview", limit => Run(() => _planner.RequestPreview(limit))));
            AddBinding(new TriggerBinding<string>(Group, "previewHubs", PreviewWithHubs));
            AddBinding(new TriggerBinding<int>(Group, "previewCount", limit => Run(() => _planner.SelectPreviewCount(limit))));
            AddBinding(new TriggerBinding<string>(Group, "applyPreview", ApplyPreview));
            AddBinding(new TriggerBinding<string>(Group, "reviewCityRebuild", json => ReadSelection(json, false, reviewRebuild: true)));
            AddBinding(new TriggerBinding<string>(Group, "reviewCleanup", kind => Run(() =>
            {
                if (kind != "lines" && kind != "cityBus") return;
                _planner.ReviewCleanup(kind);
            })));
            AddBinding(new TriggerBinding<int>(Group, "clearLines", token => Run(() => _planner.ConfirmCleanup("lines", token))));
            AddBinding(new TriggerBinding<int>(Group, "clearCityBusLines", token => Run(() => _planner.ConfirmCleanup("cityBus", token))));
            AddBinding(new TriggerBinding<int>(Group, "locateBuildFailure", index =>
            {
                if (_open && IsInCity()) _planner.LocateBuildFailure(index);
            }));
            AddBinding(new TriggerBinding<string>(Group, "locateHub", id =>
            {
                if (_open && IsInCity()) _planner.LocateHub(id);
            }));
            AddBinding(new TriggerBinding<string>(Group, "setOptions", SetOptions));
            AddBinding(new TriggerBinding<string>(Group, "resolveSwap", json => Parse<RouteChange>(json, decision =>
            {
                if (decision.Epoch != _cityEpoch || decision.Value != _planner.SwapRevision ||
                    (decision.Action != "keep" && decision.Action != "undo"))
                {
                    _planner.NotifyAction("trialDecisionBlocked");
                    return;
                }
                Run(() => _planner.RequestSwapDecision(decision.Action == "keep"));
            })));
            AddBinding(new TriggerBinding<string>(Group, "editRoute", json => Parse<RouteEdit>(json,
                edit => _planner.EditPreview(edit.Token, edit.Id, edit.Indices))));
            AddBinding(new TriggerBinding<string>(Group, "cityOperations", json => Parse<RouteChange>(json, change =>
            {
                if(change.Epoch!=_cityEpoch || !_open)return;
                if (change.Action == "reviewCriteria")
                    _planner.SetReviewCriteria(change.Hours, change.Protection, change.Threshold, change.PeakLimit, change.QueueLimit);
                else
                {
                    ResolveServicePolicies();
                    _planner.CityCommand(change.Action,change.Value,change.Night,
                        new Entity {Index=change.Key,Version=change.Version},change.Targets,
                        World.GetExistingSystemManaged<PoliciesUISystem>());
                }
                UpdateOperations();UpdateState();
            })));
            AddBinding(new TriggerBinding<string>(Group, "editService", json => Parse<RouteChange>(json, change =>
            {
                if (change.Epoch != _cityEpoch) return;
                _planner.EditService(new Entity { Index=change.Key, Version=change.Version },change.Owned,
                    change.Action,change.Value,change.Night,World.GetExistingSystemManaged<PoliciesUISystem>());
                UpdateOperations();
            })));
            AddBinding(new TriggerBinding<string>(Group, "manageRoute", json => Parse<RouteChange>(json, change =>
            {
                if (change.Epoch != _cityEpoch) return;
                _planner.Manage(change.Key, change.Version, change.Action, change.Value);
                UpdateOperations();
            })));
            AddBinding(new TriggerBinding<string>(Group, "evolve", json => Parse<RouteChange>(json, change =>
            {
                if (change.Epoch != _cityEpoch) return;
                _planner.EvolutionAction(new Entity {Index=change.Key,Version=change.Version},change.Action,change.Value);
                if (change.Action == "review") UpdateAutomation(_planner.ProtectedLineCount());
            })));
            AddBinding(new TriggerBinding<string>(Group, "setAutomation", json => Parse<SettingEdit>(json, edit =>
            {
                if (edit.Value != math.round(edit.Value) || !_planner.ChangeAutomation(edit.Key, (int)edit.Value))
                {
                    _planner.Notify("设置未更改，请先处理当前任务。", "Finish the current task before changing this setting.");
                    return;
                }
                UpdateAutomation(_planner.ProtectedLineCount());
                UpdateOperations();
            })));
            AddBinding(new TriggerBinding(Group, "resetPlanningOptions", ResetPlanningOptions));
        }

        private void Parse<T>(string json, Action<T> action) where T : class
        {
            if (!_open || !IsInCity() || string.IsNullOrEmpty(json)) return;
            T parsed;
            try { parsed = JsonConvert.DeserializeObject<T>(json); }
            catch (JsonException) { return; }
            if (parsed != null) Run(() => action(parsed));
        }

        private int _cityEpoch;

        protected override void OnGamePreload(Colossal.Serialization.Entities.Purpose purpose, GameMode mode)
        {
            _open = false;
            _planner.PanelOpen = false;
            _cityEpoch++;
            _haveHeading = _watchReport = false;
            _serviceConfigured = false;
            _planner.ConfigureServicePolicies(Entity.Null,Entity.Null);
            _state.Update("{}");
            _settings.Update("[]");
            _hubChoices.Update("[]");
            _passengerSeries.Update("{}");
            _lastPassengerSample = null;
            _watchLiveTravel = false;
            _lastLiveTravelFrame = null;
            _lastLiveTravelLog = null;
            _liveTravel.Update("{}");
            ModelArtwork.ClearHosts();
            _stopModels.Update("[]");
            _vehicleModels.Update("[]");
            _lastStopModels = _lastVehicleModels = null;
            _automation.Update("{}");
            _available.Update(false);
            _settingFeedback.Update("{}");
            _previewMap.Update("{}");
            _previewScenario.Update("{}");
            _operations.Update("[]");
            _openingLine = Entity.Null;
            _lineSelection.Update("{}");
            _selection.Update("{}");
            base.OnGamePreload(purpose, mode);
        }

        protected override void OnUpdate()
        {
            bool available = IsInCity();
            _available.Update(available);
            if (!available)
            {
                _open = false;
                _planner.PanelOpen = false;
                return;
            }
            _locale.Update(GameManager.instance.localizationManager.activeLocaleId ?? "en-US");
            if (_open && _openingLine != Entity.Null) VerifyLineSelection();
            if (_open && ++_refreshFrames % 8 == 0)
            {
                if (_refreshFrames % 120 == 0)
                {
                    UpdateHubChoices();
                    if (_watchReport) UpdatePassengerSeries();
                    if (_watchLiveTravel) UpdateLiveTravel();
                }
                if (_refreshFrames % (_planner.HasServiceRequests ? 8 : 64) == 0 && !_planner.IsBusy) UpdateOperations();
                if (_settingsRoadScale != _planner.PreferenceRoadScale) UpdateSettings();
                UpdateState();
            }
        }

        private static bool IsInCity() =>
            ModEntry.Options != null && GameManager.instance.gameMode.IsGame() && !GameManager.instance.isGameLoading;

        private void RefreshAssets()
        {
            var stops = _planner.StopCatalogue;
            var buses = _planner.VehicleCatalogue();
            string stopJson = JsonConvert.SerializeObject(stops);
            string vehicleJson = JsonConvert.SerializeObject(buses);
            if (stopJson == _lastStopModels && vehicleJson == _lastVehicleModels) return;
            _lastStopModels = stopJson;
            _lastVehicleModels = vehicleJson;
            _stopModels.Update(stopJson);
            _vehicleModels.Update(vehicleJson);
            ModEntry.Log.Info($"City asset scan: {stops.Length} placeable roadside styles, {buses.Length} compatible bus models.");
        }

        private void Watch(bool open)
        {
            _open = open && IsInCity();
            _planner.PanelOpen = _open;
            if (!_open) _watchReport = _watchLiveTravel = false;
            if (!_open)
            {
                _openingLine = Entity.Null;
                _planner.CancelCleanup();
                return;
            }
            if (!_haveHeading) { _plannerHeading = CameraHeading(); _haveHeading = true; }
            RefreshAssets();
            UpdateHubChoices();
            _refreshFrames = 0;
            UpdateOperations();
            UpdateState();
            UpdateSettings();
        }

        private void Run(Action action)
        {
            if (!_open || !IsInCity()) return;
            action();
            UpdateState();
        }

        private void SelectBusLine(RouteChange change)
        {
            if (change.Epoch != _cityEpoch) return;
            var route = new Entity { Index = change.Key, Version = change.Version };
            var info = World.GetExistingSystemManaged<SelectedInfoUISystem>();
            _openingLine = Entity.Null;
            if (info == null || !_planner.IsServiceBus(route))
            {
                _planner.Notify("线路已变化，请重新选择。", "Line unavailable. Select it again.");
                ReportSelection(route, change.Value, false);
                UpdateOperations();
                return;
            }
            // Same entry point as TransportationOverviewUISystem.SelectLine.
            info.SetSelection(route);
            if (change.Action != "open") return;
            _openingLine = route;
            _openingRequest = change.Value;
            _openingFrames = 0;
        }

        private void VerifyLineSelection()
        {
            var info = World.GetExistingSystemManaged<SelectedInfoUISystem>();
            bool valid = info != null && _planner.IsServiceBus(_openingLine);
            bool selected = valid && info.selectedEntity == _openingLine;
            if (valid && !selected && ++_openingFrames < 30) return;
            if (selected) info.Focus(_openingLine);
            ReportSelection(_openingLine, _openingRequest, selected);
            _openingLine = Entity.Null;
        }

        private void ReportSelection(Entity route, int request, bool success)
        {
            _lineSelection.Update(JsonConvert.SerializeObject(new
            {
                epoch = _cityEpoch, key = route.Index, version = route.Version, request, success
            }));
        }

        private void UpdateOperations()
        {
            ResolveServicePolicies();
            _operations.Update(JsonConvert.SerializeObject(_planner.OperationsSnapshot()));
        }

        private float2 CameraHeading()
        {
            var cameraSystem = World.GetExistingSystemManaged<Game.Rendering.CameraUpdateSystem>();
            var camera = cameraSystem?.activeCamera ?? UnityEngine.Camera.main;
            var right = camera != null ? camera.transform.right : UnityEngine.Vector3.right;
            return math.normalizesafe(new float2(right.x, right.z), new float2(1, 0));
        }

        private void UpdateAutomation(int locked)
        {
            _automation.Update(JsonConvert.SerializeObject(_planner.AutomationSnapshot(locked)));
        }

        private void UpdateState()
        {
            var routeHealth = _planner.ReadRouteHealth();
            var swap = _planner.SwapHealth();
            int locked = _planner.ProtectedLineCount();
            UpdateAutomation(locked);
            var direction = CameraHeading();
            _selection.Update(_planner.SelectionJson);
            _previewMap.Update(_planner.PreviewMapJson);
            _previewScenario.Update(_planner.PreviewScenarioJson);
            _state.Update(JsonConvert.SerializeObject(new
            {
                cityEpoch = _cityEpoch,
                cameraRightX = math.round(direction.x * 10000f) / 10000f,
                cameraRightZ = math.round(direction.y * 10000f) / 10000f,
                plannerRightX = math.round(_plannerHeading.x * 10000f) / 10000f,
                plannerRightZ = math.round(_plannerHeading.y * 10000f) / 10000f,
                status = _planner.Status.ToString(),
                vehicleConflicts = _planner.VehicleConflicts,
                directBuildResult = _planner.DirectBuildResult,
                progress = math.saturate(_planner.Progress),
                busy = _planner.IsBusy,
                manualDraft = _planner.ManualDraft,
                extensionDraft = _planner.ExtensionDraft,
                backgroundRecommendation = _planner.BackgroundRecommendation,
                cityRebuildPreview = _planner.CityRebuildPreview,
                rebuildReview = _planner.RebuildReview,
                selectionEstimateFailed = _planner.SelectionEstimateFailed,
                rebuildResult = _planner.RebuildResult,
                canCancel = _planner.CanCancel,
                canExpand = _planner.CanExpand,
                lines = routeHealth.Lines,
                protectedLines = locked,
                removableLines = math.max(0, routeHealth.Lines - locked),
                cleanup = _planner.CleanupPreview,
                cityBusLines = _planner.CityBusLineCount(),
                notice = _planner.Notice, noticeKey = _planner.NoticeKey,
                pendingSwap = _planner.PendingSwap, swapRevision = _planner.SwapRevision,
                swapOld = _planner.SwapOldCount,
                swapNew = _planner.SwapNewCount,
                swapPending = swap.Routing,
                swapBroken = swap.Failed,
                interruptedLines = routeHealth.Interrupted,
                recalculatingLines = routeHealth.Recalculating,
                plannedVehicles = _planner.PlannedVehicles,
                requestedLines = _planner.RequestedLineCount,
                removedStops = _planner.RemovedStopCount,
                coverageTotal = _planner.LastCoverage.Total,
                coverageUnserved = _planner.LastCoverage.Unserved,
                coverageObserved = _planner.LastCoverage.ObservedRoutable,
                coverageObservedServed = _planner.LastCoverage.ObservedServed,
                coverageVerified = _planner.LastCoverage.Verified,
                weightedCoverage = math.round(_planner.LastCoverage.Percent * 10f) / 10f,
                coverageTarget = _planner.LastCoverage.Target,
                uncoveredMajorComponents = _planner.LastCoverage.MajorComponentsBelowTarget,
                majorComponents = _planner.LastCoverage.MajorComponents,
                observedDemand = _planner.LastCoverage.Observed,
                collectedTrips = _planner.ObservedJourneyCount,
                collectedGameMinutes = _planner.ObservedGameMinutes,
                checkedDemandPairs = _planner.CheckedDemandPairs,
                demandPairsToCheck = _planner.DemandPairsToCheck
            }));
        }

        private void ApplyPreview(string json) => ReadSelection(json, true);

        private void ReadSelection(string json, bool commit, bool reviewRebuild = false)
        {
            if (!IsInCity() || string.IsNullOrEmpty(json)) return;
            PreviewSelection selection;
            try { selection = JsonConvert.DeserializeObject<PreviewSelection>(json); }
            catch (JsonException) { return; }
            if (selection == null) return;
            if (reviewRebuild)
            {
                if (_open && selection.Epoch == _cityEpoch)
                    Run(() => _planner.ReviewCityRebuild(selection.Token, selection.Routes, selection.RoadNaming));
                return;
            }
            if (!commit) Run(() => _planner.ScheduleSelection(selection.Token, selection.Routes, selection.Replace));
            else Run(() =>
            {
                // Internal maintenance has its own entry point. A player submission must be explicit.
                if (!_open || selection.Epoch != _cityEpoch || selection.StopModels == null ||
                    selection.StopModels.Length == 0 || selection.VehicleModels == null || selection.VehicleModels.Length == 0)
                {
                    _planner.NotifyAction("buildAssetsBlocked");
                    return;
                }
                if (_planner.CityRebuildPreview)
                {
                    if (!selection.Addition && !selection.Replace)
                        _planner.ConfirmCityRebuild(selection.RebuildToken, selection.Token, selection.Routes,
                            selection.StopModels, selection.VehicleModels, selection.RoadNaming);
                    return;
                }
                if ((selection.Addition || _planner.ExtensionDraft) &&
                    (selection.Replace || !_planner.ApproveExtension(selection.Token, selection.Routes)))
                    return;
                if (selection.Replace && selection.Existing != _planner.ReadRouteHealth().Lines)
                {
                    _planner.Notify("现有线路数量已变化，请重算。", "Existing line count changed. Preview again.");
                    return;
                }
                _planner.ApplyPreview(selection.Token, selection.Routes, selection.StopModels, selection.Replace, selection.VehicleModels, selection.RoadNaming);
            });
        }

        private void UpdateHubChoices() => _hubChoices.Update(JsonConvert.SerializeObject(_planner.ReadHubChoices()));

        private void StartPlanFromPanel(string json, bool rebuild)
        {
            if (!_open || !IsInCity() || string.IsNullOrEmpty(json)) return;
            PreviewRequest request;
            try { request = JsonConvert.DeserializeObject<PreviewRequest>(json); }
            catch (JsonException) { return; }
            if (request == null || request.Epoch != _cityEpoch) return;
            Run(() =>
            {
                if (rebuild) _planner.BeginCityRebuild(request.Limit);
                else _planner.BeginExtension(request.Limit);
            });
        }

        private void PreviewWithHubs(string json)
        {
            if (!IsInCity() || string.IsNullOrEmpty(json)) return;
            PreviewRequest request;
            try { request = JsonConvert.DeserializeObject<PreviewRequest>(json); }
            catch (JsonException) { return; }
            if (request != null) Run(() => _planner.RequestPreview(request.Limit, request.Hubs));
        }

        private void UpdateSettings()
        {
            PlannerOptions options = _planner.CityPreferences;
            _settingsRoadScale = _planner.PreferenceRoadScale;
            NetworkScale? scale = _settingsRoadScale > 0f ? NetworkScale.Measure(_settingsRoadScale, options) : (NetworkScale?)null;
            _settings.Update(JsonConvert.SerializeObject(Options.Where(p=>!Retired.Contains(p.Name)).Select(property =>
            {
                string group = property.GetCustomAttribute<SettingsUISectionAttribute>().simpleGroup;
                SettingsUISliderAttribute slider = property.GetCustomAttribute<SettingsUISliderAttribute>();
                float? effectiveMeters = property.Name switch
                {
                    nameof(PlannerOptions.StopSpacingMeters) => scale?.StopSpacing,
                    nameof(PlannerOptions.StopReachMeters) => scale?.Reach,
                    nameof(PlannerOptions.TransferWalkMeters) => scale?.TransferWalk,
                    nameof(PlannerOptions.TransferSnapMeters) => scale?.TransferSnap,
                    _ => null
                };
                return new
                {
                    key = property.Name,
                    effectiveMeters,
                    section = options.GetOptionGroupLocaleID(group),
                    label = options.GetOptionLabelLocaleID(property.Name),
                    description = options.GetOptionDescLocaleID(property.Name),
                    value = property.GetValue(options),
                    min = slider?.min,
                    max = slider?.max,
                    step = slider?.step
                };
            })));
        }

        private void SetOptions(string message)
        {
            if (!_open || !IsInCity()) return;
            if (_planner.IsBusy) { ReportSettingChange(null, false); return; }
            string key = null;
            try
            {
                var edits = JsonConvert.DeserializeObject<SettingEdit[]>(message);
                if (edits == null || edits.Length == 0 || edits.Length > Options.Length)
                    throw new ArgumentException("Empty or oversized batch");
                var draft = _planner.CityPreferences.Snapshot();
                foreach (var edit in edits)
                {
                    key = edit?.Key;
                    PropertyInfo property = Array.Find(Options, option => option.Name == key);
                    if (property == null || Retired.Contains(key) || !math.isfinite(edit.Value)) throw new ArgumentException("Invalid option");
                    if (property.PropertyType == typeof(bool)) property.SetValue(draft, edit.Value >= 0.5f);
                    else
                    {
                        var slider = property.GetCustomAttribute<SettingsUISliderAttribute>();
                        if (slider == null || slider.step <= 0) throw new ArgumentException("Invalid range");
                        float value = math.clamp(slider.min + math.round((edit.Value - slider.min) / slider.step) * slider.step,
                            slider.min, slider.max);
                        property.SetValue(draft, property.PropertyType == typeof(int) ? (object)(int)math.round(value) : value);
                    }
                }
                _planner.ApplyCityPreferences(draft);
                UpdateState();
                ReportSettingChange(edits.Length == 1 ? key : null, true);
            }
            catch (Exception error)
            {
                ModEntry.Log.Warn($"Invalid preference batch: {error.Message}");
                ReportSettingChange(key, false);
            }
        }

        private void ResetPlanningOptions()
        {
            if (!_open || !IsInCity() || _planner.IsBusy) return;
            _planner.ApplyCityPreferences(null);
            UpdateState();
            ReportSettingChange(null, true);
        }

        private void ReportSettingChange(string key, bool applied)
        {
            UpdateSettings();
            _settingFeedback.Update(JsonConvert.SerializeObject(new { key, applied, revision = ++_settingRevision }));
        }
    }
}
