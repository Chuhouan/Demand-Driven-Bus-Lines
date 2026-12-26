using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Colossal.Mathematics;
using DemandBusLines.Network;
using Game.Common;
using Game.Net;
using Game.UI;
using Newtonsoft.Json;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private bool _previewMode;
        private bool _applyPreview;
        private bool _previewStale;
        private int _previewLimit;
        private int _previewToken;
        private int _previewFirstReserve = int.MaxValue;
        private readonly List<(int Index, float[] Lengths)> _previewMeasures = new List<(int, float[])>();
        private readonly HashSet<int> _previewIds = new HashSet<int>();
        private readonly Dictionary<int, PreviewScenario> _previewScenarios = new Dictionary<int, PreviewScenario>();
        private PreviewScenario _previewScenario;
        private int[] _previewCommitIds;
        private List<int> _manualPreviewIds;
        private string[] _stopModels;
        internal object[] StopCatalogue => _stopWriter.Catalogue();
        internal string[] StopModels => _stopWriter.AvailableModels();
        internal string PreviewMapJson { get; private set; } = "{}";
        internal string PreviewScenarioJson => _previewScenario == null ? "{}" : _previewScenario.Json;

        private sealed class PreviewScenario
        {
            internal int Token;
            internal string Json;
        }

        private bool HubPreview => _selectedHubs.Count != 0;

        internal bool RequestPreview(int limit, string[] hubs = null)
        {
            if (hubs != null && (hubs.Length == 0 || hubs.Any(string.IsNullOrWhiteSpace))) return false;
            if (!StartPlanning(preview: true)) return false;
            _previewLimit = math.max(0, limit);
            _selectedHubs = hubs == null ? new HashSet<string>() : new HashSet<string>(hubs);
            return true;
        }

        internal void SelectPreviewCount(int limit)
        {
            if (IsBusy || HubPreview || !_previewMode || _previewStale || _previewScenario == null) return;
            limit = math.max(0, limit);
            if (limit == _previewLimit) return;
            StopSizing();
            _previewLimit = limit;
            if (_previewScenarios.TryGetValue(limit, out _previewScenario)) return;
            _stage = Stage.PreviewEvaluate;
            Status = PlannerStatus.PreparingPreview;
            Progress = 0.9f;
        }

        internal void ApplyPreview(int token, int[] selection, string[] stopModels, bool replace = false, string[] vehicleModels = null)
        {
            if (PendingSwap || IsBusy || !_previewMode || _previewStale || _previewScenario == null || _previewScenario.Token != token ||
                selection == null || selection.Length == 0 || selection.Length > _previewIds.Count) return;
            var seen = new HashSet<int>();
            foreach (int id in selection)
                if (!_previewIds.Contains(id) || !seen.Add(id)) return;
            if (HubPreview && (replace || seen.Any(id => _allLines[id].FixedHub == Entity.Null))) return;
            if ((replace || _automaticPlan) && !IsRepeatableBaseline())
            {
                StaleNetwork();
                return;
            }
            _manualPreviewIds = new List<int>(selection);
            _stopModels = stopModels;
            _vehicleModels = vehicleModels;
            _replaceNetwork = replace;
            ScheduleSelection(token, selection, replace);
            // Recommendation and count controls only determine the UI selection.
            // The player has the final say on every submitted route.
            ModEntry.Log.Info($"Preview {token}: directly applying {selection.Length}/{_previewIds.Count} candidates, " +
                $"{_manualPreviewIds.FindAll(id => _allLines[id].FixedHub != Entity.Null).Count} hub shuttles. No route audit.");
            _stage = Stage.PreviewCommit;
            Status = PlannerStatus.Placing;
            Progress = 0.75f;
        }

        internal bool ManualDraft => _previewMode && !_backgroundPreview && !PendingSwap && !IsBusy;

        internal void DiscardPreview(int token)
        {
            if (!ManualDraft || token != (_previewScenario?.Token ?? 0)) return;
            ResetPreview();
            _lastCorridor = default;
            _allLines.Clear();
            _allStops.Clear();
            Status = _emitted.Length == 0 ? PlannerStatus.Idle : PlannerStatus.ExistingNetwork;
            Notify("已放弃预览，现有线路未变。", "Preview discarded. Existing service is unchanged.");
        }

        internal void InvalidatePreview()
        {
            if (!_previewMode) return;
            if (IsBusy)
            {
                _previewStale = true;
                return;
            }
            ResetPreview();
            Status = PlannerStatus.PreviewStale;
        }

        private void ResetPreview()
        {
            StopSizing();
            ClearBaseline();
            _originalPlans.Clear();
            _mapBase = null;
            _mapRoutes.Clear();
            _automaticPlan = _backgroundPreview = false;
            _editOrder = null;
            _autoCandidates.Clear();
            _autoTrial = -1;
            _routeWork?.Dispose();
            _routeWork = null;
            _designWork?.Dispose();
            _designWork = null;
            _replaceNetwork = false;
            _canExpand = false;
            _cancelRequested = false;
            _additional.Clear();
            _nextExpress = 0;
            _extraGroup = 0;
            _previewMode = false;
            _applyPreview = false;
            _manualPreviewIds = null;
            _stopModels = null;
            _vehicleModels = null;
            _chosenVehicles = null;
            _selectedHubs.Clear();
            _hubResults.Clear();
            _previewStale = false;
            _previewFirstReserve = int.MaxValue;
            _previewMeasures.Clear();
            _previewIds.Clear();
            _previewScenarios.Clear();
            _previewScenario = null;
            _previewCommitIds = null;
            PreviewMapJson = "{}";
        }

        private void BeginSelectedPlan(JourneyCoverage.Result proposed)
        {
            if (!_previewMode)
            {
                LastCoverage = proposed;
                BeginStopPlacement();
                return;
            }
            _stage = Stage.PreviewBuild;
            Status = PlannerStatus.PreparingPreview;
        }

        private void FinishPreview(PlannerStatus status)
        {
            _stage = Stage.Done;
            Status = status;
            Progress = 1f;
        }

        private void BuildHubPreview(PlannerOptions options)
        {
            _allLines.Clear();
            _allStops.Clear();
            _registry.Clear();
            _previewMeasures.Clear();
            _canExpand = false;
            AddSelectedHubRoutes(options);
            PreviewMapJson = BuildPreviewMap();
            _stage = Stage.PreviewEvaluate;
            Status = PlannerStatus.PreparingPreview;
            Progress = 0.9f;
        }

        private IEnumerable<int> BuildPreviewSteps(PlannerOptions options)
        {
            MeasurePreviewLegs(0);
            var primaryCoverage = new JourneyCoverage();
            JourneyCoverage.Result primary = EvaluatePreviewLines(options, 0, primaryCoverage, out List<int> primaryLines);
            if (primary.Unserved > 0)
            {
                int before = _planner.Lines.Length;
                foreach (int step in _planner.DemandRouteSteps(_graph, _corridors, options, _scale, _registry, _search, _hubs,
                    primaryCoverage.PlannedServed, auditCandidateLimit: math.max(8, options.MaxBackboneLines * 2)))
                    yield return step;
                NativeArray<PlannedLine> lines = _planner.Lines;
                NativeArray<RoadsideStop> stops = _planner.Stops;
                for (int i = before; i < lines.Length; i++)
                {
                    PlannedLine line = lines[i];
                    int offset = _allStops.Length;
                    for (int j = 0; j < line.StopCount; j++) _allStops.Add(stops[line.FirstStop + j]);
                    line.FirstStop = offset;
                    line.ServiceGroup = -i - 1;
                    _alternatives.Add(line);
                }

                List<PlannedLine> reserves = NetworkDesign.ShortlistReserves(_graph, _search, _corridors.Trips,
                    _allLines, _allStops, _previewMeasures, new HashSet<int>(primaryLines), _alternatives,
                    _allStops, _scale, options, math.max(8, options.MaxBackboneLines));
                if (reserves.Count > 0)
                {
                    _previewFirstReserve = _allLines.Length;
                    foreach (PlannedLine line in reserves) _allLines.Add(line);
                    MeasurePreviewLegs(_previewFirstReserve);
                }
            }
            _extraGroup = -_planner.Lines.Length;
            foreach (var alternative in _alternatives) _additional.Enqueue(alternative);
            _alternatives.Clear();
            _canExpand = true;
            if (_previewMeasures.Count == 0)
            {
                // Initial batches can miss viable routes outside the highest ranked corridors.
                _stage = Stage.Expand;
                yield break;
            }
            PreviewMapJson = BuildPreviewMap();
            _stage = Stage.PreviewEvaluate;
            Progress = 0.9f;
        }

        private void MeasurePreviewLegs(int first)
        {
            using var path = new NativeList<int>(256, Allocator.Temp);
            for (int i = first; i < _allLines.Length; i++)
            {
                PlannedLine line = _allLines[i];
                var lengths = new float[line.StopCount];
                bool connected = true;
                float duration = 0f;
                for (int j = 0; j < lengths.Length; j++)
                {
                    RoadsideStop from = _allStops[line.FirstStop + j];
                    RoadsideStop to = _allStops[line.FirstStop + (j + 1) % lengths.Length];
                    if (_search.DriveBetweenStops(_graph, from, to, path, out lengths[j], out float time)) { duration += time; continue; }
                    connected = false;
                    break;
                }
                if (connected)
                {
                    line.RunningDuration = duration;
                    line.CycleMeters = lengths.Sum();
                    _allLines[i] = line;
                    _previewMeasures.Add((i, lengths));
                }
            }
        }

        private JourneyCoverage.Result EvaluatePreviewLines(PlannerOptions options, int count,
            JourneyCoverage coverage, out List<int> selected)
        {
            return NetworkDesign.MeasureVerified(_graph, _search, _corridors.Trips, _allLines, _allStops,
                _previewMeasures.FindAll(route => _allLines[route.Index].FixedHub == Entity.Null),
                _scale, options.MaxDetourRatio, coverage, DefaultInterval, DefaultStopDuration,
                options.TimeOfDayFleet, count, out selected, options.CoverageTarget, _corridors.ObservedTotal,
                _corridors.UnroutedWeight, _previewFirstReserve, 0, options.MaxRouteOverlap, preview: true, baseline: _baseline);
        }

        private void EvaluatePreview(PlannerOptions options)
        {
            if (_previewStale)
            {
                ResetPreview();
                FinishPreview(PlannerStatus.PreviewStale);
                return;
            }

            var coverage = new JourneyCoverage();
            JourneyCoverage.Result result = EvaluatePreviewLines(options, _previewLimit == 0 ? int.MaxValue : _previewLimit, coverage, out List<int> selected);
            var scenario = PublishPreview(selected, result, coverage.PlannedServed);
            if (_automaticPlan && AutoExpand)
                foreach (int id in selected) _autoCandidates.Enqueue(id);
            // Keep a small cache for comparisons without retaining a full map for each count.
            if (_previewScenarios.Count >= 12) _previewScenarios.Clear();
            _previewScenarios[_previewLimit] = scenario;
            FinishPreview(PlannerStatus.PreviewReady);
        }

        private PreviewScenario PublishPreview(List<int> selected, JourneyCoverage.Result result, bool[] included)
        {
            var scenario = new PreviewScenario { Token = ++_previewToken };
            scenario.Json = CoverageJson(selected, result, included, scenario.Token);
            _previewScenario = scenario;
            return scenario;
        }

        private string CoverageJson(List<int> selected, JourneyCoverage.Result result, bool[] included, int token)
        {
            var demand = new List<float[]>();
            if (result.Observed > 0)
            {
                int mapped = 0, covered = 0;
                foreach (var entry in _corridors.MapOrigins(included))
                {
                    var counts = entry.Value;
                    demand.Add(new[] { math.round(entry.Key.x), math.round(entry.Key.z),
                        (float)counts.Served, (float)counts.Missed });
                    mapped += counts.Served + counts.Missed;
                    covered += counts.Served;
                }
                ModEntry.Log.Info($"Preview origins: {demand.Count} locations, {mapped}/{result.Observed} observed trips, {covered}/{result.ObservedServed} served.");
            }
            else
            {
                NativeArray<RoutedTrip> trips = _corridors.TripsForMask(included);
                var served = new float[_graph.NodeCount];
                var missed = new float[_graph.NodeCount];
                for (int i = 0; i < trips.Length; i++)
                {
                    RoutedTrip trip = trips[i];
                    (included[i] ? served : missed)[trip.From] += trip.Day + trip.Night;
                }
                for (int i = 0; i < served.Length; i++)
                {
                    if (served[i] <= 0 && missed[i] <= 0) continue;
                    float3 position = _graph.NodePosition(i);
                    demand.Add(new[] { math.round(position.x), math.round(position.z), served[i], missed[i] });
                }
            }
            ModEntry.Log.Info($"Preview demand: {selected.Count} selected, {result.ObservedServed} covered + " +
                $"{result.ObservedRoutable-result.ObservedServed} unmatched by selected routes + " +
                $"{result.Observed-result.ObservedRoutable} outside routing = {result.Observed} trips.");
            int day = 0, night = 0;
            foreach (int i in selected) { day += _allLines[i].DayBuses; night += _allLines[i].NightBuses; }
            return JsonConvert.SerializeObject(new
            {
                token, limit = _previewLimit, selected, demand, hubs = _selectedHubs, hubOnly = HubPreview, day, night,
                recorded = result.Observed, covered = result.ObservedServed,
                unmapped = result.Observed - result.ObservedRoutable,
                assessed = result.ObservedRoutable, unserved = result.ObservedRoutable - result.ObservedServed,
                noAccess = _corridors.NoAccess, sameNode = _corridors.Shared,
                separate = _corridors.Separate, noDrive = _corridors.NoDrive, excluded = _corridors.Excluded,
                weighted = math.round(result.Percent * 10f) / 10f,
                pairs = result.Total, coveredPairs = result.Total - result.Unserved
            });
        }

        private void PublishAppliedPreview()
        {
            _previewScenario = new PreviewScenario { Token = ++_previewToken };
            var payload = Newtonsoft.Json.Linq.JObject.Parse(SelectionJson);
            payload["token"] = _previewScenario.Token;
            payload["direct"] = true;
            _previewScenario.Json = payload.ToString(Formatting.None);
            _previewCommitIds = null;
            StopSizing();
            ClearBaseline();
            _mapBase = null;
            _mapRoutes.Clear();
        }

        // The base layers stay fixed within one planning snapshot. Editing a single line
        // must not rescan every trip, street and route in the city.
        private string _mapBase;
        private readonly Dictionary<int, string> _mapRoutes = new Dictionary<int, string>();
        private string BuildMapBase()
        {
            // The transport overlay includes public streets that do not accept bus stops.
            // Vehicle lanes in facilities and service yards are not a city street basemap.
            using var streetsInCity = _publicRoadQuery.ToEntityArray(Allocator.Temp);
            var roads = new List<int[]>(streetsInCity.Length);
            foreach (Entity edge in streetsInCity)
            {
                if (EntityManager.TryGetComponent(edge, out Owner parent) &&
                    EntityManager.HasComponent<Game.Buildings.Building>(parent.m_Owner)) continue;
                var curve = EntityManager.GetComponentData<Curve>(edge);
                if (curve.m_Length <= 0f) continue;
                var points = new List<int>();
                AppendCurve(points, curve, 0f, 1f, false);
                if (points.Count >= 4) roads.Add(points.ToArray());
            }
            ModEntry.Log.Info($"Preview map: {roads.Count} street curves from {streetsInCity.Length} roads; {_graph.LinkCount/2} bus graph segments.");
            return JsonConvert.SerializeObject(new { roads, existingRoutes = ExistingRoutesForMap(),
                estimatedOrigins = DemandLayer(false), destinations = DemandLayer(true) });
        }

        private string BuildPreviewMap()
        {
            _mapBase ??= BuildMapBase();
            var routes = new List<string>(_previewMeasures.Count);
            using var path = new NativeList<int>(256, Allocator.Temp);
            var roadNames = new Dictionary<Entity, string>();
            NameSystem names = World.GetExistingSystemManaged<NameSystem>();
            foreach (var entry in _previewMeasures)
            {
                _previewIds.Add(entry.Index);
                if (_mapRoutes.TryGetValue(entry.Index, out string cached))
                {
                    routes.Add(cached);
                    continue;
                }
                PlannedLine line = _allLines[entry.Index];
                var points = new List<int>();
                var stops = new List<object>(line.StopCount);
                var streets = new List<string>();
                var seenStreets = new HashSet<string>();
                float cycle = 0f;
                for (int i = 0; i < line.StopCount; i++)
                {
                    RoadsideStop from = _allStops[line.FirstStop + i];
                    RoadsideStop to = _allStops[line.FirstStop + (i + 1) % line.StopCount];
                    string name = RoadName(from.Road, names, roadNames);
                    stops.Add(new { x = (int)math.round(from.Position.x), z = (int)math.round(from.Position.z), name });
                    if (!_search.DriveBetweenStops(_graph, from, to, path, out float length, out _)) continue;
                    cycle += length;
                    for (int j = 0; j < path.Length; j++)
                    {
                        int index = path[j];
                        RoadLink link = _graph.Link(index);
                        string street = RoadName(link.Edge, names, roadNames);
                        if (street.Length != 0 && seenStreets.Add(street)) streets.Add(street);
                        float begin = j == 0 ? _graph.StopTravelFraction(from) : 0f;
                        float end = j == path.Length - 1 ? _graph.StopTravelFraction(to) : 1f;
                        AddCurve(points, link, begin, end, (index & 1) != 0);
                    }
                }
                var serialized = JsonConvert.SerializeObject(new { id = entry.Index, edited = _originalPlans.ContainsKey(entry.Index), points, stops, streets, hub = line.FixedHub != Entity.Null,
                    hubName = line.FixedHub == Entity.Null ? null : DisplayHubName(line.FixedHub),
                    hubObservations = line.HubObservations,
                    cycleMeters = cycle, line.Feeder, line.Express, line.Connector });
                _mapRoutes[entry.Index] = serialized;
                routes.Add(serialized);
            }
            return _mapBase.Substring(0, _mapBase.Length - 1) + ",\"routes\":[" + string.Join(",", routes)
                + "],\"hubResults\":" + JsonConvert.SerializeObject(_hubResults) + "}";
        }

        private static void AppendCurve(List<int> points, Curve curve, float start, float end, bool reversed)
        {
            int segments = math.clamp((int)math.ceil(curve.m_Length * math.abs(end - start) / 28f), 2, 64);
            for (int i = 0; i <= segments; i++)
            {
                float t = math.lerp(start, end, (float)i / segments);
                AddPoint(points, MathUtils.Position(curve.m_Bezier, reversed ? 1f - t : t));
            }
        }

        private void AddCurve(List<int> points, RoadLink link, float start, float end, bool reversed)
        {
            if (EntityManager.TryGetComponent(link.Edge, out Curve curve))
            {
                AppendCurve(points, curve, start, end, reversed);
            }
            else
            {
                float3 a = _graph.NodePosition(link.From), b = _graph.NodePosition(link.To);
                AddPoint(points, math.lerp(a, b, start));
                AddPoint(points, math.lerp(a, b, end));
            }
        }

        private static void AddPoint(List<int> points, float3 position)
        {
            int x = (int)math.round(position.x), z = (int)math.round(position.z);
            int n = points.Count;
            if (n > 0 && points[n - 2] == x && points[n - 1] == z) return;
            points.Add(x);
            points.Add(z);
        }

        private string RoadName(Entity road, NameSystem names, Dictionary<Entity, string> cache)
        {
            if (names == null || !EntityManager.TryGetComponent(road, out Aggregated aggregate) ||
                !EntityManager.Exists(aggregate.m_Aggregate)) return string.Empty;
            if (!cache.TryGetValue(aggregate.m_Aggregate, out string name))
            {
                name = names.GetRenderedLabelName(aggregate.m_Aggregate) ?? string.Empty;
                cache.Add(aggregate.m_Aggregate, name);
            }
            return name;
        }

        private void CommitPreview()
        {
            if (_previewStale || _previewScenario == null || _manualPreviewIds == null ||
                ((_replaceNetwork || _automaticPlan) && !IsRepeatableBaseline()))
            {
                ResetPreview();
                FinishPreview(PlannerStatus.PreviewStale);
                return;
            }
            foreach (int line in _manualPreviewIds)
            {
                Entity hub = _allLines[line].FixedHub;
                if (hub != Entity.Null && (!EntityManager.Exists(hub) || EntityManager.HasComponent<Deleted>(hub) ||
                    EntityManager.HasComponent<Destroyed>(hub)))
                {
                    ResetPreview();
                    FinishPreview(PlannerStatus.PreviewStale);
                    return;
                }
            }
            var chosen = new List<PlannedLine>(_manualPreviewIds.Count);
            foreach (int index in _manualPreviewIds) chosen.Add(_allLines[index]);
            RequestedLineCount = chosen.Count;
            LastCoverage = default;
            _previewCommitIds = _manualPreviewIds.ToArray();
            _manualPreviewIds = null;
            _previewMode = false;
            _applyPreview = true;
            _previewMeasures.Clear();
            _previewIds.Clear();
            _previewScenarios.Clear();
            _allLines.Clear();
            foreach (PlannedLine line in chosen) _allLines.Add(line);
            BeginStopPlacement();
        }
    }
}

