using System;
using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Localization;
using DemandBusLines.Demand;
using DemandBusLines.Evaluation;
using DemandBusLines.Network;
using DemandBusLines.Writing;
using Game;
using Game.Routes;
using Game.SceneFlow;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine;
using UnityEngine.Scripting;

namespace DemandBusLines.Planning
{
    internal enum PlannerStatus
    {
        Idle, Sampling, Roads, NoDemand, NoBusRoads, Corridors, Backbone, Feeders, Selecting,
        Placing, Removing, RemovingStops, StopsRemoved, Emitting, Complete, LimitedNetwork, ExistingNetwork,
        TooFewSites, MissingStopPrefab, TooFewConfirmedStops, Auditing, AuditFailed, CoverageFailed,
        PreparingPreview, PreviewReady, PreviewStale, CheckingPassengers, PassengerCheckFailed,
        DirectApplied, DirectPartiallyApplied, DirectCreationFailed, Cancelled, PlanningFailed, VehicleSelectionIncompatible
    }

    // A planning pass advances in stages during Modification1. Large single steps can
    // still take longer than the time slice. Newly created entities are given owners,
    // numbers, vehicles, lane connections and paths by the game later in the same frame.
    public partial class PlannerSystem : GameSystemBase
    {
        private enum Stage
        {
            Idle,
            Sample,
            Graph,
            Corridors,
            Backbone,
            Feeders,
            Selection,
            Refill,
            PreviewBuild,
            PreviewEvaluate,
            Edit,
            PreviewCommit,
            Expand,
            PlaceStops,
            Retire,
            RemoveStops,
            Emit,
            Audit,
            PassengerAudit,
            Retry,
            Done
        }

        private DemandSampler _sampler;
        private RoadGraph _graph;
        private PathSearch _search;
        private CorridorMap _corridors;
        private NetworkPlanner _planner;
        private FeederPlanner _feeders;
        private StopRegistry _registry;
        private LineWriter _writer;
        private NativeStopWriter _stopWriter;
        private Game.City.CityConfigurationSystem _city;
        private Game.Simulation.TimeSystem _time;
        private RouteNamingSystem _names;
        private EntityQuery _hubQuery;
        private readonly HashSet<int> _hubs = new HashSet<int>();
        private readonly JourneyCoverage _coverage = new JourneyCoverage();
        private readonly List<NativeRouteAudit.Leg[]> _plannedLegs = new List<NativeRouteAudit.Leg[]>();
        private readonly List<RouteGuide[][]> _routeGuidance = new List<RouteGuide[][]>();
        private readonly List<int> _retryLines = new List<int>();
        private readonly HashSet<int> _guidedTrials = new HashSet<int>();
        private const int MaxStopRepairs = 2;
        private readonly Dictionary<int, int> _stopTrials = new Dictionary<int, int>();
        private readonly NativeLegHistory _nativeLegs = new NativeLegHistory();
        private int _avoidedNativeDrafts;
        private int _repairedBeforeAudit;
        private readonly List<KeyValuePair<Entity, int>> _pendingRoutes = new List<KeyValuePair<Entity, int>>();
        private EntityQuery _routeQuery;
        private EntityQuery _publicRoadQuery;
        private EntityQuery _depotQuery;
        private EntityQuery _roadsideStopQuery;
        private EntityQuery _busFleetQuery;
        private NativeList<Entity> _emitted;
        private NativeList<PlannedLine> _allLines;
        private NativeList<RoadsideStop> _allStops;
        private NativeList<Entity> _lineStops;
        private NativeList<RoadsideStop> _resolvedSites;
        private readonly List<Entity> _stopsToRemove = new List<Entity>();
        private readonly List<Entity> _linesToRemove = new List<Entity>();
        private bool _clearCityBusLines;

        private Stage _stage = Stage.Idle;
        private bool _needsReclaim;
        private int _emitCursor;
        private int _retireCursor, _retiredLineCount;
        private int _stopRemoveCursor;
        private NetworkScale _scale;
        private float _auditDeadline;
        private int _auditFrames;
        private int _retryCursor;
        private int _coveragePass, _beforeRefill;
        private IEnumerator<int> _routeWork;
        private PlannerOptions _planOptions;
        private PlannedLine[] _bestAutomaticLines;
        private RoadsideStop[] _bestAutomaticStops;
        private PlannedLine[] _bestAutomaticAlternatives;
        private readonly List<PlannedLine> _alternatives = new List<PlannedLine>();
        private int _firstReserve = int.MaxValue;
        private int _primaryProposalCount;

        internal bool CanCheckRoutes => _stage == Stage.Done;
        internal bool IsBusy => _building!=null || (_stage != Stage.Idle && _stage != Stage.Done);
        internal JourneyCoverage.Result LastCoverage { get; private set; }
        internal int ObservedJourneyCount => _sampler.ObservedJourneyCount;
        internal int ObservedGameMinutes => _sampler.ObservedGameMinutes;
        internal int CheckedDemandPairs => _stage == Stage.Corridors ? _corridors.CheckedPairs : 0;
        internal int DemandPairsToCheck => _stage == Stage.Corridors ? _corridors.PairsToCheck : 0;

        public float Progress { get; private set; }
        internal PlannerStatus Status { get; private set; } = PlannerStatus.Idle;
        public int EmittedLines => _emitted.IsCreated ? _emitted.Length : 0;
        public NativeArray<Entity> EmittedRoutes => _emitted.AsArray();
        public int PlannedVehicles { get; private set; }
        internal int RequestedLineCount { get; private set; }
        internal int RemovedStopCount { get; private set; }

        // Prefab timing in the game's route duration unit, shared with the feedback loop so it
        // compares waiting times against the same clock the game uses.
        public float DefaultInterval { get; private set; } = 1f;
        public float DefaultStopDuration { get; private set; }
        public Network.RoadGraph Graph => _graph;

        // The legacy settings action must also go through a preview and explicit selection.
        public bool RequestRebuild() => RequestPreview(CityPreferences.RequestedLines);

        private bool StartPlanning(bool preview)
        {
            if (IsBusy || PendingSwap) return false;
            Notice = "";
            ResetPreview();
            _previewMode = preview;
            if (!preview) LastCoverage = default;
            _coveragePass = 0;
            _planOptions = CityPreferences.Snapshot();
            _planOptions.TicketPrice = _ops.Price;
            RequestedLineCount = preview ? 0 : _planOptions.RequestedLines;
            _bestAutomaticLines = null;
            _bestAutomaticStops = null;
            _bestAutomaticAlternatives = null;
            _alternatives.Clear();
            _firstReserve = int.MaxValue;
            _nativeLegs.Clear();
            _avoidedNativeDrafts = _repairedBeforeAudit = 0;
            _stage = Stage.Sample;
            Progress = 0f;
            Status = PlannerStatus.Sampling;
            return true;
        }

        private void RequestClearLines(bool cityBusLines)
        {
            if (PendingSwap || IsBusy)
            {
                return;
            }
            _allLines.Clear();
            _allStops.Clear();
            ResetPreview();
            _lineStops.Clear();
            LastCoverage = default;
            _retireCursor = 0;
            _emitCursor = 0;
            _clearCityBusLines = cityBusLines;
            _retiredLineCount = 0;
            _linesToRemove.Clear();
            _stage = Stage.Retire;
            Status = PlannerStatus.Removing;
        }

        private void ClearRoadsideStops()
        {
            if (IsBusy || PendingSwap) return;
            ResetPreview();
            _stopsToRemove.Clear();
            _linesToRemove.Clear();
            _stopRemoveCursor = 0;
            RemovedStopCount = 0;
            LastCoverage = default;
            _stage = Stage.RemoveStops;
            Progress = 0f;
            Status = PlannerStatus.RemovingStops;
        }

        [Preserve]
        protected override void OnCreate()
        {
            base.OnCreate();
            _clock = World.GetOrCreateSystemManaged<Game.Simulation.SimulationSystem>();
            _sampler = World.GetOrCreateSystemManaged<DemandSampler>();
            _graph = new RoadGraph(EntityManager);
            _publicRoadQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Game.Net.Road>(), ComponentType.ReadOnly<Game.Net.Edge>(),
                    ComponentType.ReadOnly<Game.Net.Curve>() },
                None = new[] { ComponentType.ReadOnly<Game.Tools.Temp>(), ComponentType.ReadOnly<Game.Common.Deleted>(),
                    ComponentType.ReadOnly<Game.Common.Destroyed>(), ComponentType.ReadOnly<Game.Prefabs.PrefabData>() }
            });
            _search = new PathSearch(4096);
            _corridors = new CorridorMap();
            _planner = new NetworkPlanner();
            _feeders = new FeederPlanner();
            _registry = new StopRegistry();
            _writer = new LineWriter(EntityManager);
            _vehicleSelection = new Game.Prefabs.TransportVehicleSelectData(this);
            _vehicleQuery = GetEntityQuery(Game.Prefabs.TransportVehicleSelectData.GetEntityQueryDesc());
            _stopWriter = new NativeStopWriter(EntityManager);
            _repairWriter = new NativeStopWriter(EntityManager);
            _city = World.GetOrCreateSystemManaged<Game.City.CityConfigurationSystem>();
            _time = World.GetOrCreateSystemManaged<Game.Simulation.TimeSystem>();
            _names = World.GetOrCreateSystemManaged<RouteNamingSystem>();
            _hubQuery = GetEntityQuery(ComponentType.ReadOnly<Game.Routes.TransportStop>(), ComponentType.ReadOnly<Game.Objects.Transform>(),
                ComponentType.ReadOnly<Game.Prefabs.PrefabRef>(), ComponentType.Exclude<Game.Common.Deleted>(), ComponentType.Exclude<Game.Tools.Temp>());
            _roadsideStopQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<BusStop>(), ComponentType.ReadOnly<Game.Objects.Object>(),
                    ComponentType.ReadOnly<Game.Objects.Attached>() },
                None = new[] { ComponentType.ReadOnly<Game.Common.Owner>(), ComponentType.ReadOnly<Game.Common.Deleted>(),
                    ComponentType.ReadOnly<Game.Common.Destroyed>(), ComponentType.ReadOnly<Game.Tools.Temp>(),
                    ComponentType.ReadOnly<Game.Buildings.Building>() }
            });
            _emitted = new NativeList<Entity>(64, Allocator.Persistent);
            _allLines = new NativeList<PlannedLine>(64, Allocator.Persistent);
            _allStops = new NativeList<RoadsideStop>(4096, Allocator.Persistent);
            _lineStops = new NativeList<Entity>(4096, Allocator.Persistent);
            _resolvedSites = new NativeList<RoadsideStop>(4096, Allocator.Persistent);

            // System-owned: disposing it would leave a dead query in the system's list and crash the next GetEntityQuery.
            _routeQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[]
                {
                    ComponentType.ReadOnly<Route>(),
                    ComponentType.ReadOnly<Game.Prefabs.PrefabRef>()
                },
                None = new[]
                {
                    ComponentType.ReadOnly<Game.Common.Deleted>(),
                    ComponentType.ReadOnly<Game.Tools.Temp>()
                }
            });
            _allTransportQuery = GetEntityQuery(ComponentType.ReadOnly<Route>(), ComponentType.ReadOnly<TransportLine>(),
                ComponentType.ReadOnly<Game.Prefabs.PrefabRef>(), ComponentType.Exclude<Game.Common.Deleted>(),
                ComponentType.Exclude<Game.Tools.Temp>());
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
            _busFleetQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Route>(), ComponentType.ReadOnly<TransportLine>(),
                    ComponentType.ReadOnly<RouteVehicle>(), ComponentType.ReadOnly<Game.Prefabs.PrefabRef>() },
                None = new[] { ComponentType.ReadOnly<Game.Common.Deleted>(), ComponentType.ReadOnly<Game.Tools.Temp>() }
            });
        }

        [Preserve]
        protected override void OnUpdate()
        {
            if (_needsReclaim && GameManager.instance.gameMode.IsGame())
            {
                _needsReclaim = false;
                Reclaim();
            }
            if (_stage == Stage.Idle || _stage == Stage.Done)
            {
                if (!GameManager.instance.gameMode.IsGame() || GameManager.instance.isGameLoading) return;
                if (_selectionWork != null && _previewMode && !_previewStale)
                {
                    try { StepSelection(); }
                    catch (Exception ex)
                    {
                        StopSizing();
                        SelectionEstimateFailed = true;
                        _automaticPlan = false;
                        ModEntry.Log.Warn($"Selection estimate failed: {ex}");
                    }
                    return;
                }
                try
                {
                    FlushOwnershipChanges();
                    FlushCapacityChanges();
                    MaintainNetwork();
                }
                catch (Exception ex)
                {
                    _automaticPlan = false;
                    _maintenanceSuspended = true;
                    if(_building!=null)CancelTrialBuild();
                    RecordActivity("autoError");
                    _resolveSwap = null;
                    _repairTarget = Entity.Null;
                    ModEntry.Log.Error($"Maintenance suspended: {ex}");
                    Notify("自动维护发生错误，已暂停。请查看模组日志。","Maintenance paused after an error. Check the mod log.");
                }
                return;
            }
            if (!GameManager.instance.gameMode.IsGame())
            {
                return;
            }

            Dependency.Complete();
            PlannerOptions options = _planOptions ?? ModEntry.Options;

            if (_cancelRequested && CanCancel)
            {
                _planningTicks = _longestStep = _maxManagedBytes = 0;
                AbortPlan(PlannerStatus.Cancelled);
                return;
            }
            Stage step = _stage;
            long start = System.Diagnostics.Stopwatch.GetTimestamp();
            try { RunPlanningStep(options); }
            catch (Exception ex) when (CanCancel || _applyPreview)
            {
                ModEntry.Log.Error($"Planning stage {_stage} failed: {ex}");
                AbortPlan(_applyPreview ? PlannerStatus.DirectCreationFailed : PlannerStatus.PlanningFailed);
            }
            finally
            {
                long elapsed = System.Diagnostics.Stopwatch.GetTimestamp() - start;
                _planningTicks += elapsed;
                _longestStep = Math.Max(_longestStep, elapsed);
                _maxManagedBytes = Math.Max(_maxManagedBytes, GC.GetTotalMemory(false));
                if (_stage != step)
                {
                    double ms = 1000d / System.Diagnostics.Stopwatch.Frequency;
                    ModEntry.Log.Info($"Stage {step}: {_planningTicks * ms:F1} ms total, {_longestStep * ms:F1} ms longest update, {_maxManagedBytes / 1048576d:F1} MiB max sampled managed heap (game and mods).");
                    _planningTicks = _longestStep = _maxManagedBytes = 0;
                }
            }
        }

        private long _planningTicks, _longestStep, _maxManagedBytes;

        private void RunPlanningStep(PlannerOptions options)
        {
            switch (_stage)
            {
                case Stage.Sample:
                    _sampler.Sample(options);
                    if (_automaticPlan) _lastAdded = _sampler.AddedSinceLoad;
                    Progress = 0.1f;
                    _stage = _sampler.HasSample ? Stage.Graph : Stage.Done;
                    Status = _sampler.HasSample ? PlannerStatus.Roads : PlannerStatus.NoDemand;
                    break;

                case Stage.Graph:
                    _graph.Build(GetComponentLookup<Game.Prefabs.CarLaneData>(true), _city.leftHandTraffic);
                    _search.EnsureCapacity(_graph.NodeCount);
                    _scale = NetworkScale.Measure(_graph, options);
                    PreferenceRoadScale = _graph.IsBuilt ? _graph.BlockLength : 0f;
                    Progress = 0.25f;
                    _stage = _graph.IsBuilt ? Stage.Corridors : Stage.Done;
                    Status = _graph.IsBuilt ? PlannerStatus.Corridors : PlannerStatus.NoBusRoads;
                    if (_graph.IsBuilt && _previewMode) CaptureBaseline();
                    if (_graph.IsBuilt)
                        _corridors.Begin(_graph, _search, _sampler.Od, _scale.Reach, options.ObservedShare / 100f, null);
                    break;

                case Stage.Corridors:
                    if (!_corridors.Step(_graph, _search, milliseconds: 10))
                    {
                        Progress = 0.25f + 0.2f * _corridors.Progress;
                        break;
                    }
                    if (HubPreview)
                    {
                        BuildHubPreview(options);
                        break;
                    }
                    FindTransitHubs(options);
                    Progress = 0.45f;
                    _stage = _backgroundPreview ? Stage.PreviewBuild : Stage.Backbone;
                    Status = _backgroundPreview ? PlannerStatus.PreparingPreview : PlannerStatus.Backbone;
                    break;

                case Stage.Backbone:
                    _registry.Clear();
                    _planner.Build(_graph, _corridors, options, _scale, _registry, _search, _hubs);
                    Progress = 0.6f;
                    _stage = Stage.Feeders;
                    Status = PlannerStatus.Feeders;
                    break;

                case Stage.Feeders:
                    _routeWork ??= _planner.DemandRouteSteps(_graph, _corridors, options, _scale, _registry, _search, _hubs).GetEnumerator();
                    if (!Advance(ref _routeWork)) break;
                    _feeders.Build(_graph, _corridors, _search, options, _scale, _registry, _planner.Stops, _hubs);
                    Progress = 0.7f;
                    _stage = Stage.Selection;
                    Status = PlannerStatus.Selecting;
                    break;

                case Stage.Selection:
                    if (!SelectNetwork(options)) break;
                    Progress = 0.75f;
                    JourneyCoverage.Result proposed = _coverage.Planned;
                    if (!_previewMode && RequestedLineCount == 0 && proposed.MeetsTarget &&
                        (_bestAutomaticLines == null ||
                            math.min(proposed.Percent, proposed.ObservedPercent) > math.min(LastCoverage.Percent, LastCoverage.ObservedPercent)))
                    {
                        LastCoverage = proposed;
                        _bestAutomaticLines = _allLines.AsArray().ToArray();
                        _bestAutomaticStops = _allStops.AsArray().ToArray();
                        _bestAutomaticAlternatives = _alternatives.ToArray();
                    }
                    if (_coverage.Planned.Complete)
                    {
                        BeginSelectedPlan(proposed);
                        break;
                    }
                    _beforeRefill = _planner.Lines.Length;
                    if (_coveragePass++ < 2)
                        _routeWork = _planner.DemandRouteSteps(_graph, _corridors, options, _scale,
                            _registry, _search, _hubs, _coverage.PlannedServed).GetEnumerator();
                    _stage = Stage.Refill;
                    break;

                case Stage.Refill:
                    if (_routeWork != null && !Advance(ref _routeWork)) break;
                    if (_planner.Lines.Length != _beforeRefill)
                        _stage = Stage.Selection;
                    else
                    {
                        if (_previewMode)
                        {
                            BeginSelectedPlan(_coverage.Planned);
                        }
                        else if (_bestAutomaticLines != null)
                        {
                            _allLines.Clear();
                            _allStops.Clear();
                            foreach (PlannedLine line in _bestAutomaticLines) _allLines.Add(line);
                            foreach (RoadsideStop stop in _bestAutomaticStops) _allStops.Add(stop);
                            _alternatives.Clear();
                            _alternatives.AddRange(_bestAutomaticAlternatives);
                            BeginStopPlacement();
                        }
                        else if (RequestedLineCount > 0 && _allLines.Length > 0)
                        {
                            LastCoverage = _coverage.Planned;
                            BeginStopPlacement();
                        }
                        else
                        {
                            LastCoverage = _coverage.Planned;
                            FinishWithoutReplacement(PlannerStatus.CoverageFailed, "Proposed network did not meet weighted, observed and major-component coverage targets");
                        }
                    }
                    break;

                case Stage.Edit:
                    ApplyStopEdit();
                    break;

                case Stage.PreviewBuild:
                    if (!PrepareBaselineStep()) break;
                    if (_previewStale) { AbortPlan(PlannerStatus.PreviewStale); break; }
                    _routeWork ??= (_backgroundPreview ? BuildRecommendationSteps(options) : BuildPreviewSteps(options)).GetEnumerator();
                    Advance(ref _routeWork);
                    break;

                case Stage.PreviewEvaluate:
                    if (_previewStale) { AbortPlan(PlannerStatus.PreviewStale); break; }
                    _routeWork ??= EvaluatePreviewSteps(options).GetEnumerator();
                    Advance(ref _routeWork);
                    break;

                case Stage.Expand:
                    ExpandPreview(options);
                    break;

                case Stage.PreviewCommit:
                    if (_selectionWork != null && !StepSelection()) break;
                    CommitPreview();
                    break;

                case Stage.PlaceStops:
                    if (_stopWriter.Step())
                    {
                        FinishStopPlacement(options);
                    }
                    break;

                case Stage.Retire:
                    RetireBatch();
                    break;

                case Stage.RemoveStops:
                    RemoveRoadsideStopsBatch();
                    break;

                case Stage.Emit:
                    EmitBatch(options);
                    break;

                case Stage.Audit:
                    AuditNetwork();
                    break;

                case Stage.PassengerAudit:
                    AuditPassengerNetwork();
                    break;

                case Stage.Retry:
                    if (_retryCursor < _retryLines.Count) EmitDraft(options, _retryLines[_retryCursor++], guided: true);
                    if (_retryCursor >= _retryLines.Count)
                    {
                        _retryLines.Clear();
                        BeginAudit();
                    }
                    break;
            }
        }

        // Rebuild the runtime list from the save index and legacy ownership markers.
        protected override void OnGameLoaded(Colossal.Serialization.Entities.Context serializationContext)
        {
            base.OnGameLoaded(serializationContext);
            ResetPreview();
            _emitted.Clear();
            _stopsToRemove.Clear();
            RemovedStopCount = 0;
            _allLines.Clear();
            _allStops.Clear();
            _lineStops.Clear();
            _plannedLegs.Clear();
            _routeGuidance.Clear();
            _retryLines.Clear();
            _guidedTrials.Clear();
            _stopTrials.Clear();
            _pendingRoutes.Clear();
            _passengerDrafts.Clear();
            _stopWriter.Reset();
            _repairWriter.Reset();
            LastCoverage = default;
            RequestedLineCount = 0;
            _planOptions = null;
            _bestAutomaticLines = null;
            _bestAutomaticStops = null;
            _bestAutomaticAlternatives = null;
            _alternatives.Clear();
            _firstReserve = int.MaxValue;
            _nativeLegs.Clear();
            _hubs.Clear();
            _emitCursor = 0;
            _retireCursor = 0;
            _stage = Stage.Done;
            Progress = 1f;
            _planningTicks = _longestStep = _maxManagedBytes = 0;
            ResetMaintenance();
            ResetEvolutionSession();
            _needsReclaim = true;
        }

        private void Reclaim()
        {
            Dependency.Complete();
            ReadPrefabTiming();

            NativeArray<Route> routes = _routeQuery.ToComponentDataArray<Route>(Allocator.Temp);
            NativeArray<Entity> entities = _routeQuery.ToEntityArray(Allocator.Temp);
            NativeArray<Game.Prefabs.PrefabRef> prefabs = _routeQuery.ToComponentDataArray<Game.Prefabs.PrefabRef>(Allocator.Temp);
            ComponentLookup<Game.Prefabs.TransportLineData> lineData = GetComponentLookup<Game.Prefabs.TransportLineData>(true);
            int duplicateLines = 0;
            var savedRoutes = new SavedRouteIndex(EntityManager);
            var abandonedDrafts = new List<Entity>();

            for (int i = 0; i < routes.Length; i++)
            {
                if (!IsOwned(entities[i], routes[i].m_OptionMask))
                {
                    continue;
                }
                if (!lineData.TryGetComponent(prefabs[i].m_Prefab, out Game.Prefabs.TransportLineData data) ||
                    data.m_TransportType != Game.Prefabs.TransportType.Bus)
                {
                    continue;
                }
                Entity route = entities[i];
                if (_savedDrafts.Contains(route) || (routes[i].m_OptionMask & LineWriter.PendingMarker) != 0)
                {
                    abandonedDrafts.Add(route);
                    continue;
                }
                if (!_servicePlans.ContainsKey(route)) _servicePlans[route] = routes[i].m_OptionMask & ServiceProfile.ProfileMask;
                if (IsSwapBackup(route)) continue;
                if (_writer.HasBoardingStops(route) && !savedRoutes.TryAdd(route)) duplicateLines++;
                _emitted.Add(route);
            }

            prefabs.Dispose();
            entities.Dispose();
            routes.Dispose();
            foreach (Entity route in _emitted) _writer.RefreshPassengerPaths(route);
            _savedDrafts.Clear();
            foreach (Entity draft in abandonedDrafts)
            {
                _servicePlans.Remove(draft);
                try { _writer.Retire(draft); }
                catch (Exception ex)
                {
                    _savedDrafts.Add(draft);
                    ModEntry.Log.Error($"Could not clear abandoned draft {draft}: {ex}");
                }
            }
            RestoreRouteOwnership();
            RestoreActiveFleetTarget();

            Status = _emitted.Length > 0 ? PlannerStatus.ExistingNetwork : PlannerStatus.Idle;
            ModEntry.Log.Info($"Reclaimed {_emitted.Length} generated lines from the save.");
            if (duplicateLines > 0)
                ModEntry.Log.Warn($"Found {duplicateLines} existing duplicate routes. Awaiting a manual rebuild or removal.");
        }

        private IEnumerator<int> _designWork;

        private bool SelectNetwork(PlannerOptions options)
        {
            if (_designWork == null)
            {
                _allLines.Clear();
                _allStops.Clear();
                Append(_planner.Lines, _planner.Stops);
                Append(_feeders.Lines, _feeders.Stops);
                ReadPrefabTiming();
                _designWork = NetworkDesign.SelectSteps(_graph, _search, _corridors.Trips, _allLines, _allStops,
                    options, _scale, DefaultInterval, DefaultStopDuration, _hubs, _coverage,
                    _corridors.ObservedTotal, _corridors.UnroutedWeight, _alternatives).GetEnumerator();
            }
            if (!Advance(ref _designWork)) return false;
            return true;
        }

        internal int BusDepotCapacity()
        {
            var depots = GetComponentLookup<Game.Prefabs.TransportDepotData>(true);
            var prefabs = GetComponentLookup<Game.Prefabs.PrefabRef>(true);
            var upgrades = GetBufferLookup<Game.Buildings.InstalledUpgrade>(true);
            var efficiencies = GetBufferLookup<Game.Buildings.Efficiency>(true);
            using NativeArray<Entity> entities = _depotQuery.ToEntityArray(Allocator.Temp);
            int capacity = 0;
            for (int i = 0; i < entities.Length; i++)
            {
                Entity depot = entities[i];
                if (!depots.TryGetComponent(prefabs[depot].m_Prefab, out Game.Prefabs.TransportDepotData data) ||
                    data.m_TransportType != Game.Prefabs.TransportType.Bus)
                    continue;
                if (upgrades.TryGetBuffer(depot, out DynamicBuffer<Game.Buildings.InstalledUpgrade> installed))
                    Game.Prefabs.UpgradeUtils.CombineStats(ref data, installed, ref prefabs, ref depots);
                capacity += EffectiveDepotCapacity(depot, data, efficiencies);
            }
            return capacity;
        }

        private static int EffectiveDepotCapacity(Entity depot, Game.Prefabs.TransportDepotData data,
            BufferLookup<Game.Buildings.Efficiency> efficiencies)
        {
            float efficiency = 1f;
            if (efficiencies.TryGetBuffer(depot, out var factors))
                efficiency = math.min(Game.Buildings.BuildingUtils.GetEfficiency(factors),
                    Game.Buildings.BuildingUtils.GetImmediateEfficiency(factors));
            return Game.Buildings.BuildingUtils.GetVehicleCapacity(efficiency, data.m_VehicleCapacity);
        }

        internal int BusFleetReservedByOtherLines()
        {
            var routes = GetComponentLookup<Route>(true);
            var fleet = GetBufferLookup<RouteVehicle>(true);
            var prefabs = GetComponentLookup<Game.Prefabs.PrefabRef>(true);
            var types = GetComponentLookup<Game.Prefabs.TransportLineData>(true);
            using NativeArray<Entity> entities = _busFleetQuery.ToEntityArray(Allocator.Temp);
            int assigned = 0;
            for (int i = 0; i < entities.Length; i++)
            {
                Entity route = entities[i];
                if (!IsOwned(route, routes[route].m_OptionMask) &&
                    types.TryGetComponent(prefabs[route].m_Prefab, out var type) &&
                    type.m_TransportType == Game.Prefabs.TransportType.Bus)
                    assigned += ReservedTarget(route,fleet[route].Length);
            }
            return assigned;
        }

        private void FindTransitHubs(PlannerOptions options)
        {
            _hubs.Clear();
            if (!options.ConnectTransitHubs) return;
            using NativeArray<Entity> stops = _hubQuery.ToEntityArray(Allocator.Temp);
            var types = GetComponentLookup<Game.Prefabs.TransportStopData>(true);
            var transforms = GetComponentLookup<Game.Objects.Transform>(true);
            var prefabs = GetComponentLookup<Game.Prefabs.PrefabRef>(true);
            using var nearby = new NativeList<int>(32, Allocator.Temp);
            foreach (Entity stop in stops)
            {
                if (!types.TryGetComponent(prefabs[stop].m_Prefab, out Game.Prefabs.TransportStopData data) ||
                    !data.m_PassengerTransport || !IsIntermodalMode(data.m_TransportType)) continue;

                float3 location = transforms[stop].m_Position;
                nearby.Clear();
                _graph.CollectNodesNear(location, math.min(_scale.Reach, _graph.BlockLength), nearby);
                float best = float.PositiveInfinity;
                int anchor = -1;
                for (int i = 0; i < nearby.Length; i++)
                {
                    int node = nearby[i];
                    float distance = math.distancesq(location, _graph.NodePosition(node));
                    if (distance >= best) continue;
                    int degree = _graph.Degree(node);
                    for (int j = 0; j < degree; j++)
                    {
                        RoadLink link = _graph.Link(_graph.LinkAt(node, j));
                        if (!link.Open || !link.Walkable || !_graph.TryStopSite(node, -1, link.To, _graph.NodePosition(node), out RoadsideStop site)) continue;
                        if (math.distance(location, site.Position) <= _scale.Reach)
                        {
                            anchor = node;
                            best = distance;
                            break;
                        }
                    }
                }
                if (anchor >= 0) _hubs.Add(anchor);
            }
            ModEntry.Log.Info($"Intermodal hubs: {_hubs.Count} roadside anchors near other passenger modes.");
        }

        private static bool IsIntermodalMode(Game.Prefabs.TransportType mode)
        {
            return mode == Game.Prefabs.TransportType.Train || mode == Game.Prefabs.TransportType.Subway ||
                mode == Game.Prefabs.TransportType.Tram || mode == Game.Prefabs.TransportType.Ship ||
                mode == Game.Prefabs.TransportType.Ferry || mode == Game.Prefabs.TransportType.Airplane ||
                mode == Game.Prefabs.TransportType.Helicopter;
        }

        private void ReadPrefabTiming()
        {
            if (!_writer.TryResolve())
            {
                return;
            }
            DefaultInterval = math.max(1f, _writer.LineData.m_DefaultVehicleInterval);
            DefaultStopDuration = math.max(0f, _writer.LineData.m_StopDuration);
        }

        private void Append(NativeArray<PlannedLine> lines, NativeArray<RoadsideStop> stops)
        {
            for (int i = 0; i < lines.Length; i++)
            {
                PlannedLine line = lines[i];
                int offset = _allStops.Length;
                for (int j = 0; j < line.StopCount; j++)
                {
                    _allStops.Add(stops[line.FirstStop + j]);
                }
                line.FirstStop = offset;
                _allLines.Add(line);
            }
        }

        private void BeginStopPlacement()
        {
            _bestAutomaticLines = null;
            _bestAutomaticStops = null;
            _bestAutomaticAlternatives = null;
            _primaryProposalCount = _allLines.Length;
            if (_allLines.Length == 0)
            {
                FinishWithoutReplacement(PlannerStatus.TooFewSites, "No new route has enough suitable roadside stops");
                return;
            }
            if (!_stopWriter.Begin(_allLines.AsArray(), _allStops.AsArray(), _scale.TransferSnap, _graph.BlockLength, _stopModels, retryFailedStops: _applyPreview, excludedStops: _activeRebuild?.Stops))
            {
                FinishWithoutReplacement(PlannerStatus.MissingStopPrefab, "No native bus stop prefab available");
                return;
            }
            _stage = Stage.PlaceStops;
            Status = PlannerStatus.Placing;
        }

        private void FinishStopPlacement(PlannerOptions options)
        {
            int first = _firstReserve == int.MaxValue ? 0 : _firstReserve;
            if (_firstReserve == int.MaxValue)
            {
                _lineStops.Clear();
                _resolvedSites.Clear();
                _plannedLegs.Clear();
                _routeGuidance.Clear();
                _retryLines.Clear();
                _guidedTrials.Clear();
                _stopTrials.Clear();
                _pendingRoutes.Clear();
            }
            if (_applyPreview)
            {
                ResolveDirectStops();
                return;
            }
            using var seen = new NativeHashSet<Entity>(math.max(3, options.MaxStopsPerLine), Allocator.Temp);
            using var path = new NativeList<int>(128, Allocator.Temp);
            int originalCount = _allLines.Length;
            int keep = first;
            for (int i = first; i < originalCount; i++)
            {
                PlannedLine line = _allLines[i];
                int start = _lineStops.Length;
                seen.Clear();
                var legs = new NativeRouteAudit.Leg[line.StopCount];
                var guides = new RouteGuide[line.StopCount][];
                for (int j = 0; j < line.StopCount; j++)
                {
                    (Entity stop, RoadsideStop from) = _stopWriter.ResolvedAt(i - first, j);
                    (Entity next, RoadsideStop to) = _stopWriter.ResolvedAt(i - first, (j + 1) % line.StopCount);
                    if (stop == Entity.Null || next == Entity.Null || !seen.Add(stop)) break;
                    if (!_search.DriveBetweenStops(_graph, from, to, path, out float length, out _)) break;
                    legs[j] = new NativeRouteAudit.Leg { Planned = length, HighwayLength = PlannedHighwayLength(path),
                        Separation = math.distance(from.Position, to.Position), StartStop = stop };
                    guides[j] = GetGuides(path, from, to);
                    _lineStops.Add(stop);
                    _resolvedSites.Add(from);
                }
                int minStops = line.FixedHub != Entity.Null ? 2 : line.Connector ? 3 :
                    math.max(3, line.Feeder ? options.FeederMinStops : options.MinStopsPerLine);
                int ready = _lineStops.Length - start;
                if (ready != line.StopCount || ready < minStops)
                {
                    _lineStops.ResizeUninitialized(start);
                    _resolvedSites.ResizeUninitialized(start);
                    continue;
                }
                line.FirstStop = start;
                line.StopCount = ready;
                _allLines[keep++] = line;
                _plannedLegs.Add(legs);
                _routeGuidance.Add(guides);
            }
            _allLines.ResizeUninitialized(keep);
            ModEntry.Log.Info($"Native stop links: {keep - first}/{originalCount - first} lines retained, {_lineStops.Length} station calls ready.");
            if (keep == first)
            {
                BeginAudit();
                return;
            }
            _emitCursor = first;
            _stage = Stage.Emit;
            Status = PlannerStatus.Emitting;
        }

        private void FinishWithoutReplacement(PlannerStatus status, string reason)
        {
            FailCityRebuild("rebuildStopped");
            _stopWriter.RemoveUnusedAuditStops(kept: null);
            _stage = Stage.Done;
            Progress = 1f;
            Status = status;
            RestoreActiveFleetTarget();
            string outcome = _emitted.Length > 0 ? $"Retained {_emitted.Length} existing lines." : "No generated lines activated.";
            ModEntry.Log.Warn($"{reason}. {outcome}");
        }

        private void RestoreActiveFleetTarget()
        {
            int day = 0, night = 0;
            for (int i = 0; i < _emitted.Length; i++)
            {
                if (!EntityManager.TryGetComponent(_emitted[i], out Route route)) continue;
                day += math.max(1, ServiceProfile.Decode(PlanFor(_emitted[i], route.m_OptionMask), false));
                night += math.max(1, ServiceProfile.Decode(PlanFor(_emitted[i], route.m_OptionMask), true));
            }
            PlannedVehicles = math.max(day, night);
        }

        private void RemoveRoadsideStopsBatch()
        {
            int end = math.min(_stopRemoveCursor + 128, _stopsToRemove.Count);
            for (; _stopRemoveCursor < end; _stopRemoveCursor++)
            {
                Entity stop = _stopsToRemove[_stopRemoveCursor];
                if (!IsRoadsideStop(stop) || EntityManager.HasComponent<Game.Common.Deleted>(stop) ||
                    !EntityManager.HasComponent<BusStop>(stop) || EntityManager.HasComponent<Game.Common.Owner>(stop) ||
                    EntityManager.HasComponent<Game.Buildings.Building>(stop)) continue;
                EntityManager.AddComponent<Game.Common.Deleted>(stop);
                RemovedStopCount++;
            }
            if (_stopRemoveCursor < _stopsToRemove.Count)
            {
                Progress = (float)_stopRemoveCursor / _stopsToRemove.Count;
                return;
            }
            _stopsToRemove.Clear();
            if (RemovedStopCount > 0) PlannedVehicles = 0;
            _stage = Stage.Done;
            Progress = 1f;
            Status = PlannerStatus.StopsRemoved;
            ModEntry.Log.Info($"Marked {RemovedStopCount} standalone roadside bus stops for removal by the game.");
        }

        private bool IsRoadsideStop(Entity stop) =>
            EntityManager.TryGetComponent(stop, out Game.Objects.Attached attached) &&
            EntityManager.HasComponent<Game.Net.Road>(attached.m_Parent);

        private void RetireBatch()
        {
            const int batchSize = 8;
            int end = math.min(_retireCursor + batchSize, _linesToRemove.Count);
            while (_retireCursor < end)
            {
                Entity route = _linesToRemove[_retireCursor++];
                if (!IsServiceBus(route) || (!_clearCityBusLines && IsProtectedRoute(route))) continue;
                _writer.Retire(route);
                _retiredLineCount++;
                ForgetGeneratedRoute(route);
            }
            if (_retireCursor < _linesToRemove.Count)
            {
                return;
            }

            PruneDeleted();
            if (!_clearCityBusLines) _writer.RemoveDetachedBoardingEndpoints();
            ModEntry.Log.Info($"Cleared {_retiredLineCount} bus lines (citywide: {_clearCityBusLines}).");
            _linesToRemove.Clear();
            Progress = 1f;
            _stage = Stage.Done;
            RestoreActiveFleetTarget();
            Status = PlannerStatus.Idle;
        }

        private void EmitBatch(PlannerOptions options)
        {
            // InitializeSystem excludes all Created routes when looking for a free number.
            const int batchSize = 1;
            int end = math.min(_emitCursor + batchSize, _allLines.Length);

            while (_emitCursor < end)
            {
                int index = _emitCursor++;
                if (_applyPreview) EmitDirectDraft(options, index);
                else if (PrepareNativeDraft(options, index, out bool repaired))
                    EmitDraft(options, index, guided: repaired);
            }

            Progress = 0.8f + 0.1f * _emitCursor / _allLines.Length;
            if (_emitCursor < _allLines.Length) return;
            if (_applyPreview) CommitDirectNetwork();
            else BeginAudit();
        }

        private float PlannedHighwayLength(NativeList<int> path)
        {
            float distance = 0f;
            for (int i = 0; i < path.Length; i++)
            {
                RoadLink link = _graph.Link(path[i]);
                if (link.Highway) distance += link.Length;
            }
            return distance;
        }

        private RouteGuide[] GetGuides(NativeList<int> path, RoadsideStop from, RoadsideStop to)
        {
            float minGap = _graph.BlockLength * 0.3f;
            float3 last = from.Position;
            int stride = math.max(1, (path.Length + 3) / 4);
            var guides = new List<RouteGuide>(4);
            for (int i = 0; i < path.Length; i += stride)
            {
                float start = i == 0 ? _graph.StopTravelFraction(from) : 0f;
                float end = i == path.Length - 1 ? _graph.StopTravelFraction(to) : 1f;
                if ((end - start) * _graph.Link(path[i]).Length < 2f * minGap ||
                    !_graph.TryGuide(path[i], (start + end) * 0.5f, out float3 point, out Entity lane, out float fraction) ||
                    math.distancesq(point, last) < minGap * minGap ||
                    math.distancesq(point, to.Position) < minGap * minGap) continue;
                last = point;
                guides.Add(new RouteGuide { Position = point, Lane = lane, LanePosition = fraction });
            }
            return guides.ToArray();
        }

        private void EmitDraft(PlannerOptions options, int index, bool guided)
        {
            PlannedLine line = _allLines[index];
            NativeArray<Entity> slice = _lineStops.AsArray().GetSubArray(line.FirstStop, line.StopCount);
            RouteGuide[][] guidance = guided ? _routeGuidance[index] : null;
            if (guided)
            {
                NativeRouteAudit.Leg[] legs = _plannedLegs[index];
                int validGuides = 0;
                for (int i = 0; i < legs.Length; i++)
                {
                    guidance[i] = System.Array.FindAll(guidance[i], guide => EntityManager.Exists(guide.Lane) &&
                        !EntityManager.HasComponent<Game.Common.Deleted>(guide.Lane));
                    legs[i].Guides = guidance[i].Length;
                    validGuides += legs[i].Guides;
                }
                if (validGuides == 0) guidance = null;
            }
            Entity created = _writer.Emit(slice, LineColor(line, index), (ushort)math.clamp(options.TicketPrice, 0, ushort.MaxValue),
                line, DemandSampler.IsNight(_time.normalizedTime), guidance, vehicleModels: _chosenVehicles);
            if (created != Entity.Null)
            {
                if(line.FixedHub!=Entity.Null)_ops.For(created).Terminal=true;
                _pendingRoutes.Add(new KeyValuePair<Entity, int>(created, index));
            }
        }

        private bool PrepareNativeDraft(PlannerOptions options, int index, out bool repaired)
        {
            repaired = false;
            while (true)
            {
                PlannedLine line = _allLines[index];
                int failed = -1;
                for (int i = 0; i < line.StopCount; i++)
                {
                    Entity from = _lineStops[line.FirstStop + i];
                    Entity to = _lineStops[line.FirstStop + (i + 1) % line.StopCount];
                    if (!_nativeLegs.IsRepeatedFailure(from, to)) continue;
                    failed = i;
                    break;
                }
                if (failed < 0)
                {
                    if (repaired) _repairedBeforeAudit++;
                    return true;
                }
                if (!TryRepairStopSequence(index, failed, options))
                {
                    _avoidedNativeDrafts++;
                    return false;
                }
                repaired = true;
            }
        }

        private void BeginAudit()
        {
            _auditDeadline = UnityEngine.Time.realtimeSinceStartup + 30f;
            _auditFrames = 0;
            _stage = Stage.Audit;
            Status = PlannerStatus.Auditing;
        }

        private bool ScheduleRetry(int index, int failedLeg, PlannerOptions options)
        {
            RouteGuide[][] originalGuides = _routeGuidance[index];
            if (_guidedTrials.Add(index) && Array.Exists(originalGuides, leg => leg.Length > 0))
                return true;
            return !_applyPreview && failedLeg >= 0 && TryRepairStopSequence(index, failedLeg, options);
        }

        private bool TryRepairStopSequence(int index, int failedLeg, PlannerOptions options)
        {
            _stopTrials.TryGetValue(index, out int priorRepairs);
            if (priorRepairs >= MaxStopRepairs) return false;
            PlannedLine line = _allLines[index];
            int count = line.StopCount;
            int minStops = line.Connector ? 3 : line.Feeder ? options.FeederMinStops : options.MinStopsPerLine;
            if (count <= math.max(3, minStops)) return false;
            using var path = new NativeList<int>(128, Allocator.Temp);
            int remove = -1;
            float best = float.PositiveInfinity;
            for (int side = 0; side < 2; side++)
            {
                int call = (failedLeg + side) % count;
                RoadsideStop site = _resolvedSites[line.FirstStop + call];
                int node = _graph.StopNode(site);
                if (_hubs.Contains(node)) continue;
                int previous = (call + count - 1) % count;
                int next = (call + 1) % count;
                if (_nativeLegs.IsRepeatedFailure(_lineStops[line.FirstStop + previous], _lineStops[line.FirstStop + next]))
                    continue;
                RoadsideStop from = _resolvedSites[line.FirstStop + previous];
                RoadsideStop to = _resolvedSites[line.FirstStop + next];
                if (!_search.DriveBetweenStops(_graph, from, to, path, out float distance, out _)) continue;
                float limit = RouteQuality.LegLimit(math.distance(from.Position, to.Position), _graph.BlockLength);
                if (distance > limit) continue;
                float activity = node >= 0 ? _corridors.StopDemand(node) / math.max(1f, _corridors.MaxStopDemand) : 0f;
                float score = distance / limit + activity;
                if (score >= best) continue;
                best = score;
                remove = call;
            }
            if (remove < 0) return false;

            int start = _lineStops.Length;
            var legs = new NativeRouteAudit.Leg[count - 1];
            var guides = new RouteGuide[count - 1][];
            float span = 0f;
            float duration = 0f;
            float cycle = 0f;
            for (int call = 0; call < count; call++)
            {
                if (call == remove) continue;
                int next = (call + 1) % count;
                if (next == remove) next = (next + 1) % count;
                int old = line.FirstStop + call;
                RoadsideStop from = _resolvedSites[old];
                RoadsideStop to = _resolvedSites[line.FirstStop + next];
                if (!_search.DriveBetweenStops(_graph, from, to, path, out float length, out float travelDuration))
                {
                    _lineStops.ResizeUninitialized(start);
                    _resolvedSites.ResizeUninitialized(start);
                    return false;
                }
                int current = _lineStops.Length - start;
                for (int previous = start; previous < _resolvedSites.Length; previous++)
                    span = math.max(span, math.distance(from.Position, _resolvedSites[previous].Position));
                Entity stop = _lineStops[old];
                legs[current] = new NativeRouteAudit.Leg { Planned = length, HighwayLength = PlannedHighwayLength(path),
                    Separation = math.distance(from.Position, to.Position), StartStop = stop };
                guides[current] = GetGuides(path, from, to);
                _lineStops.Add(stop);
                _resolvedSites.Add(from);
                duration += travelDuration;
                cycle += length;
            }
            if (!RouteQuality.AllowsCycle(cycle, span, 0f, _scale, _graph.BlockLength) ||
                (line.Connector && span < RouteQuality.ConnectorSpan(_scale, _graph.BlockLength)))
            {
                _lineStops.ResizeUninitialized(start);
                _resolvedSites.ResizeUninitialized(start);
                return false;
            }
            Entity omitted = _lineStops[line.FirstStop + remove];
            ModEntry.Log.Info($"Trying a revised stop sequence for plan line {index + 1}, omitting stop {omitted.Index} next to rejected leg {failedLeg + 1}.");
            line.FirstStop = start;
            line.StopCount = legs.Length;
            line.RunningDuration = duration;
            line.CycleMeters = cycle;
            line.Span = span;
            _allLines[index] = line;
            _plannedLegs[index] = legs;
            _routeGuidance[index] = guides;
            _stopTrials[index] = priorRepairs + 1;
            return true;
        }

        private void AuditNetwork()
        {
            if (_auditFrames++ % 8 != 0) return;
            bool expired = UnityEngine.Time.realtimeSinceStartup >= _auditDeadline;
            var accepted = new List<KeyValuePair<Entity, int>>(_pendingRoutes.Count);
            var rejected = new List<(Entity Route, int Index, int Leg, string Reason)>(_pendingRoutes.Count);
            var measured = new List<(int Index, float[] Lengths)>(_pendingRoutes.Count);
            foreach (var draft in _pendingRoutes)
            {
                PlannedLine line = _allLines[draft.Value];
                var lengths = new float[line.StopCount];
                NativeRouteAudit.Result result = NativeRouteAudit.Check(EntityManager, draft.Key, _plannedLegs[draft.Value],
                    _graph.BlockLength, out _, out string reason,
                    out int failedLeg, out float runningDuration, lengths);
                if (result == NativeRouteAudit.Result.Waiting && !expired) return;
                if (result == NativeRouteAudit.Result.Accepted)
                {
                    if (runningDuration > 0f && math.isfinite(runningDuration))
                    {
                        line.RunningDuration = runningDuration;
                        line.CycleMeters = 0f;
                        foreach (float meters in lengths) line.CycleMeters += meters;
                        _allLines[draft.Value] = line;
                    }
                    for (int i = 0; i < line.StopCount; i++)
                        _nativeLegs.RecordVerified(_lineStops[line.FirstStop + i],
                            _lineStops[line.FirstStop + (i + 1) % line.StopCount]);
                    accepted.Add(draft);
                    measured.Add((draft.Value, lengths));
                }
                else
                {
                    rejected.Add((draft.Key, draft.Value, failedLeg, reason ?? "native pathfinding did not finish"));
                }
            }

            foreach (var failure in rejected)
            {
                if (failure.Leg >= 0)
                {
                    PlannedLine line = _allLines[failure.Index];
                    int from = line.FirstStop + failure.Leg;
                    int to = line.FirstStop + (failure.Leg + 1) % line.StopCount;
                    _nativeLegs.RecordFailure(_lineStops[from], _lineStops[to]);
                    ModEntry.Log.Info($"Plan line {failure.Index + 1}: stop {_lineStops[from].Index} at {_resolvedSites[from].Position} to stop {_lineStops[to].Index} at {_resolvedSites[to].Position}.");
                }
                ModEntry.Log.Warn($"Native route {failure.Route.Index} rejected: {failure.Reason}.");
                _writer.Retire(failure.Route);
                if (ScheduleRetry(failure.Index, failure.Leg, _planOptions ?? ModEntry.Options))
                    _retryLines.Add(failure.Index);
            }
            _pendingRoutes.Clear();
            if (_retryLines.Count > 0)
            {
                _pendingRoutes.AddRange(accepted);
                _retryCursor = 0;
                _stage = Stage.Retry;
                ModEntry.Log.Info($"Native routing: retrying {_retryLines.Count} rejected routes.");
                return;
            }
            PlannerOptions options = _planOptions ?? ModEntry.Options;
            int requested = RequestedLineCount;
            measured.Sort((a, b) => a.Index.CompareTo(b.Index));
            // Evaluate gaps against the whole verified primary network before applying a manual line limit.
            // This keeps the reserve pool independent of how many routes the player wants to activate.
            if (!_applyPreview && requested > 0 && _firstReserve == int.MaxValue)
            {
                LastCoverage = MeasureVerified(options, measured, requested: 0, out List<int> primary);
                if (TryBeginReserves(options, accepted, measured, primary, int.MaxValue)) return;
            }

            LastCoverage = MeasureVerified(options, measured, requested, out List<int> chosen);
            if (!_applyPreview && requested == 0 && TryBeginReserves(options, accepted, measured, chosen, _primaryProposalCount)) return;
            _plannedLegs.Clear();
            _routeGuidance.Clear();
            ModEntry.Log.Info($"Native leg precheck: repaired {_repairedBeforeAudit} drafts and skipped {_avoidedNativeDrafts} " +
                "with a repeatedly rejected directed stop pair.");
            if (_firstReserve != int.MaxValue)
            {
                int reserveCount = 0, generatedCount = 0;
                foreach (int index in chosen)
                {
                    if (index < _firstReserve) continue;
                    reserveCount++;
                    if (_allLines[index].ServiceGroup < 0) generatedCount++;
                }
                ModEntry.Log.Info($"Audit reserves: {reserveCount}/{_allLines.Length - _firstReserve} resolved reserve routes selected, " +
                    $"{generatedCount} generated from the coverage gaps after native audit.");
            }
            var draftsByIndex = new Dictionary<int, Entity>(accepted.Count);
            var selectedIndices = new HashSet<int>(chosen);
            foreach (var draft in accepted)
            {
                if (selectedIndices.Contains(draft.Value)) draftsByIndex.Add(draft.Value, draft.Key);
                else _writer.Retire(draft.Key);
            }
            accepted.Clear();
            foreach (int index in chosen) accepted.Add(new KeyValuePair<Entity, int>(draftsByIndex[index], index));
            float nativeLength = 0f;
            foreach (var route in measured)
                if (selectedIndices.Contains(route.Index))
                    foreach (float leg in route.Lengths) nativeLength += leg;
            if (accepted.Count == 0 || (requested == 0 && !LastCoverage.MeetsTarget))
            {
                foreach (var draft in accepted) _writer.Retire(draft.Key);
                FinishWithoutReplacement(accepted.Count == 0 ? PlannerStatus.AuditFailed : PlannerStatus.CoverageFailed,
                    $"Native routing verified {accepted.Count}/{_allLines.Length} proposed routes, with {LastCoverage.Unserved} bus-routable pairs unserved");
                return;
            }

            BeginPassengerAudit(accepted, nativeLength);
        }

        private void CommitNetwork(List<KeyValuePair<Entity, int>> accepted, float nativeLength)
        {
            int requested = RequestedLineCount;
            // Stage every publication before retiring any old line. The index is
            // swapped only after a complete batch. Never retire a manual route.
            bool replace = !_applyPreview || _replaceNetwork;
            var previous = _emitted.AsArray().ToArray();
            var incoming = new List<Entity>(accepted.Count);
            if (_emitted.Capacity < previous.Length + accepted.Count)
                _emitted.Capacity = previous.Length + accepted.Count;
            int day = 0, night = 0;
            int connectors = 0;
            float maxSpan = 0f;
            var keptStops = new HashSet<Entity>();
            var roadNames = new Dictionary<Entity, string>();
            var names = World.GetExistingSystemManaged<Game.UI.NameSystem>();
            foreach (var draft in accepted)
            {
                PlannedLine line = _allLines[draft.Value];
                _writer.Publish(draft.Key, line);
                incoming.Add(draft.Key);
                for (int stop = 0; stop < line.StopCount; stop++) keptStops.Add(_lineStops[line.FirstStop + stop]);
                if (line.Connector) connectors++;
                maxSpan = math.max(maxSpan, line.Span);
                day += line.DayBuses;
                night += line.NightBuses;
                string roadTitle = _planOptions.UseRoadNames
                    ? NewRouteRoadTitle(draft.Value, line, names, roadNames) : null;
                if (!string.IsNullOrWhiteSpace(roadTitle))
                    _names.Enqueue(draft.Key, roadTitle, report: true);
                else
                    ModEntry.Log.Info($"New route naming: entity={draft.Key}, mode=gameNumber.");
            }
            if (_applyPreview) PublishAppliedPreview(accepted);
            foreach (var draft in accepted)
                _servicePlans[draft.Key] = ServiceProfile.Encode(_allLines[draft.Value]);
            bool rebuilding = _activeRebuild != null;
            if (!rebuilding) LimitIncomingFleet(previous,accepted,replace);
            InstallBatch(previous, incoming, replace, keptStops);
            bool addedAutomatically = _automaticPlan;
            _automaticPlan = _backgroundPreview = false;
            // Once the swap has happened, no later reporting error may tear down the new network.
            if (_applyPreview) _pendingRoutes.Clear();
            if (rebuilding)
            {
                FinishCityRebuild(incoming.Count);
                try { LimitIncomingFleet(previous, accepted, replace: false); }
                catch (Exception error) { ModEntry.Log.Warn($"Fleet allocation after rebuild unavailable: {error.Message}"); }
            }
            if (addedAutomatically)
            {
                foreach (Entity line in incoming) TrackExpansion(line);
                Notify("已自动追加一条公交线，可在运营页查看。","One line added automatically. Check the operations panel.");
            }
            try { RestoreActiveFleetTarget(); }
            catch (Exception error) { ModEntry.Log.Warn($"Fleet summary unavailable: {error.Message}"); }
            ModEntry.Log.Info($"Committed {incoming.Count} lines, replace={replace}, now tracking {_emitted.Length}.");
            _stage = Stage.Done;
            Progress = 1f;
            Status = _applyPreview ? (incoming.Count < requested ? PlannerStatus.DirectPartiallyApplied : PlannerStatus.DirectApplied) : requested > 0 && (!LastCoverage.MeetsTarget || accepted.Count < requested)
                ? PlannerStatus.LimitedNetwork : PlannerStatus.Complete;
            if (_applyPreview)
                ModEntry.Log.Info($"Direct apply: created {incoming.Count}/{requested} selected routes without coverage or path filtering. Estimated day/night vehicles {day}/{night}.");
            else
                ModEntry.Log.Info($"Native route audit: {accepted.Count}/{_allLines.Length} routes activated ({connectors} long connections), {nativeLength / 1000f:F1} km of approved service, widest stop span {maxSpan / 1000f:F1} km. Estimated day/night vehicles {day}/{night}.");
        }

        private JourneyCoverage.Result MeasureVerified(PlannerOptions options,
            List<(int Index, float[] Lengths)> measured, int requested, out List<int> chosen)
        {
            return NetworkDesign.MeasureVerified(_graph, _search, _corridors.Trips, _allLines,
                _resolvedSites, measured, _scale, options.MaxDetourRatio, _coverage,
                DefaultInterval, DefaultStopDuration, options.TimeOfDayFleet, requested, out chosen,
                options.CoverageTarget, _corridors.ObservedTotal, _corridors.UnroutedWeight,
                _firstReserve, _primaryProposalCount, options.MaxRouteOverlap, playerSelected: _applyPreview);
        }

        private bool TryBeginReserves(PlannerOptions options, List<KeyValuePair<Entity, int>> accepted,
            List<(int Index, float[] Lengths)> measured, List<int> chosen, int limit)
        {
            int vacancies = limit - chosen.Count;
            if (_firstReserve != int.MaxValue || vacancies <= 0 || LastCoverage.Unserved <= 0) return false;

            int before = _planner.Lines.Length;
            _planner.AddDemandRoutes(_graph, _corridors, options, _scale, _registry, _search, _hubs,
                _coverage.VerifiedServed, auditCandidateLimit: math.min(40, math.max(12, math.min(vacancies, 20) * 2)));
            NativeArray<PlannedLine> generated = _planner.Lines;
            NativeArray<RoadsideStop> newStops = _planner.Stops;
            for (int i = before; i < generated.Length; i++)
            {
                PlannedLine line = generated[i];
                int offset = _allStops.Length;
                for (int stop = 0; stop < line.StopCount; stop++) _allStops.Add(newStops[line.FirstStop + stop]);
                line.FirstStop = offset;
                // Earlier candidates have service groups assigned in the initial selection pass.
                line.ServiceGroup = -i - 1;
                _alternatives.Add(line);
            }

            List<PlannedLine> shortlist = NetworkDesign.ShortlistReserves(_graph, _search, _corridors.Trips,
                _allLines, _resolvedSites, measured, new HashSet<int>(chosen), _alternatives, _allStops, _scale, options,
                math.min(24, math.min(vacancies, 20) * 2), allowPairs: vacancies >= 2, repeatedFailure: HasRepeatedNativeFailure);
            _alternatives.Clear();
            if (shortlist.Count == 0) return false;
            int first = _allLines.Length;
            foreach (PlannedLine line in shortlist) _allLines.Add(line);
            if (!_stopWriter.Begin(_allLines.AsArray().GetSubArray(first, shortlist.Count), _allStops.AsArray(),
                _scale.TransferSnap, _graph.BlockLength))
            {
                _allLines.ResizeUninitialized(first);
                return false;
            }

            _firstReserve = first;
            _pendingRoutes.AddRange(accepted);
            _stage = Stage.PlaceStops;
            Status = PlannerStatus.Placing;
            ModEntry.Log.Info($"Audit reserves: {shortlist.Count} candidates ({shortlist.FindAll(line => line.ServiceGroup < 0).Count} new) " +
                $"for {vacancies} vacancies and {LastCoverage.Unserved} uncovered routable OD pairs.");
            return true;
        }

        private bool HasRepeatedNativeFailure(RoadsideStop from, RoadsideStop to)
        {
            Entity first = _stopWriter.FindNativeStop(from);
            if (first == Entity.Null) return false;
            Entity second = _stopWriter.FindNativeStop(to);
            return second != Entity.Null && _nativeLegs.IsRepeatedFailure(first, second);
        }

        private static Color32 LineColor(PlannedLine line, int index)
        {
            // Evenly spaced hues keep neighbouring lines distinguishable on the map.
            float hue = (index * 0.6180339887f) % 1f;
            return UnityEngine.Color.HSVToRGB(hue, line.Feeder ? 0.45f : 0.8f, 0.95f);
        }

        protected override void OnDestroy()
        {
            ResetPreview();
            _graph?.Dispose();
            _search?.Dispose();
            _corridors?.Dispose();
            _planner?.Dispose();
            _feeders?.Dispose();
            _registry?.Dispose();
            _writer?.Dispose();
            _stopWriter?.Dispose();
            _repairWriter?.Dispose();
            if (_emitted.IsCreated)
            {
                _emitted.Dispose();
            }
            if (_allLines.IsCreated)
            {
                _allLines.Dispose();
            }
            if (_allStops.IsCreated)
            {
                _allStops.Dispose();
            }
            if (_lineStops.IsCreated)
            {
                _lineStops.Dispose();
            }
            if (_resolvedSites.IsCreated) _resolvedSites.Dispose();
            base.OnDestroy();
        }

        [Preserve]
        public PlannerSystem() { }
    }
}
