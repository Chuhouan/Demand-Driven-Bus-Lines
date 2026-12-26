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
        internal string PreviewMapJson { get; private set; } = "{}";
        internal string PreviewScenarioJson => _previewScenario == null ? "{}" : _previewScenario.Json;

        private sealed class PreviewScenario
        {
            internal int Token;
            internal string Json;
        }

        // Use the regular preview pipeline, retaining the origin of a player-initiated
        // infill draft so a different pending plan cannot silently be overwritten.
        private bool _extension;
        internal bool ExtensionDraft => _extension && _previewMode;
        internal bool BackgroundRecommendation => _backgroundPreview;
        internal void BeginExtension(int limit)
        {
            if (ManualDraft && !ExtensionDraft) return;
            if (limit > 0 && RequestPreview(limit)) _extension = true;
        }

        internal bool ApproveExtension(int token, int[] selection)
        {
            if (!_extension || IsBusy || PendingSwap || HubPreview || _previewStale || _previewScenario?.Token != token ||
                selection == null || selection.Length == 0 || selection.Length > _previewLimit || _selectionWork != null || _sizingImpact == null ||
                _sizingReplace || _sizingToken != token || _sizingIds == null || !_sizingIds.SequenceEqual(selection))
            {
                NotifyAction("appendConfirmBlocked");
                return false;
            }
            if (_baseline == null || _baseline.Skipped != 0 || !IsRepeatableBaseline())
            {
                StaleNetwork();
                return false;
            }
            if (_sizingImpact.Duplicated > 0 || (_corridors.ObservedTotal > 0
                ? _sizingImpact.Gained <= 0 : _sizingImpact.AfterPercent <= _sizingImpact.BeforePercent))
            {
                Notify("线路重复或没有新增覆盖，请重新选择。","Select lines that add coverage without duplicating service.");
                return false;
            }
            _extension = true;
            return true;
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
            if (IsBusy || _extension || HubPreview || !_previewMode || _previewStale || _previewScenario == null) return;
            limit = math.max(0, limit);
            if (limit == _previewLimit) return;
            StopSizing();
            _previewLimit = limit;
            if (_previewScenarios.TryGetValue(limit, out _previewScenario)) return;
            _stage = Stage.PreviewEvaluate;
            Status = PlannerStatus.PreparingPreview;
            Progress = 0.9f;
        }

        internal void ApplyPreview(int token, int[] selection, string[] stopModels, bool replace = false,
            string[] vehicleModels = null, bool? roadNaming = null)
        {
            if (PendingSwap || IsBusy || !_previewMode || _previewStale || _previewScenario == null || _previewScenario.Token != token ||
                selection == null || selection.Length == 0 || selection.Length > _previewIds.Count)
            {
                if (!_automaticPlan)
                    NotifyAction("buildPreviewBlocked");
                return;
            }
            var seen = new HashSet<int>();
            foreach (int id in selection)
                if (!_previewIds.Contains(id) || !seen.Add(id)) return;
            if ((_cityRebuildPreview && (_activeRebuild == null || replace)) || (_extension && replace)) return;
            if (HubPreview && (replace || seen.Any(id => _allLines[id].FixedHub == Entity.Null))) return;
            if (!HasPreviewNames(selection, roadNaming))
            {
                NotifyAction("buildNameBlocked");
                return;
            }
            if ((replace || _automaticPlan) && !IsRepeatableBaseline())
            {
                StaleNetwork();
                return;
            }
            if (roadNaming.HasValue) _planOptions.UseRoadNames = roadNaming.Value;
            _manualPreviewIds = new List<int>(selection);
            _stopModels = stopModels;
            _vehicleModels = vehicleModels;
            _replaceNetwork = replace;
            ScheduleSelection(token, selection, replace);
            // Recommendation and count controls only determine the UI selection.
            // The player has the final say on every submitted route.
            ModEntry.Log.Info($"Preview {token}: directly applying {selection.Length}/{_previewIds.Count} candidates, " +
                $"{_manualPreviewIds.FindAll(id => _allLines[id].FixedHub != Entity.Null).Count} hub shuttles. City rebuild={_activeRebuild != null}.");
            ModEntry.Log.Info($"Preview {token} line naming: {(_planOptions.UseRoadNames ? "main roads" : "game numbers")}.");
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
            ResetCityRebuild();
            StopSizing();
            ClearBaseline();
            _originalPlans.Clear();
            _mapBase = null;
            _mapRoutes.Clear();
            _previewRoadTitles.Clear();
            _extension = false;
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
            VehicleConflicts = null;
            _selectedHubs.Clear();
            _hubResults.Clear();
            _previewStale = false;
            _previewFirstReserve = int.MaxValue;
            _previewMeasures.Clear();
            _previewIds.Clear();
            _previewScenarios.Clear();
            _previewScenario = null;
            _previewCommitIds = null;
            _directFailures.Clear();
            DirectBuildResult = null;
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

        private IEnumerable<int> BuildRecommendationSteps(PlannerOptions options)
        {
            _registry.Clear();
            _planner.ClearRoutes();
            bool[] covered = Array.ConvertAll(_baseline.Ranking, cost => !float.IsPositiveInfinity(cost));
            foreach (int step in _planner.DemandRouteSteps(_graph, _corridors, options, _scale,
                _registry, _search, _hubs, covered, auditCandidateLimit: _previewLimit * 4)) yield return step;
            _allLines.Clear();
            _allStops.Clear();
            Append(_planner.Lines, _planner.Stops);
            ReadPrefabTiming();
            foreach (int step in MeasurePreviewSteps(0)) yield return step;
            _stage = Stage.PreviewEvaluate;
            Progress = 0.9f;
        }

        private IEnumerable<int> BuildPreviewSteps(PlannerOptions options)
        {
            foreach(int step in MeasurePreviewSteps(0)) yield return step;
            var primaryCoverage = new JourneyCoverage();
            JourneyCoverage.Result primary = default;
            List<int> primaryLines = null;
            foreach (int step in EvaluatePreviewLines(options, 0, primaryCoverage, (result, lines) =>
                { primary = result; primaryLines = lines; })) yield return step;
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

                var reserves = new List<PlannedLine>();
                foreach (int step in NetworkDesign.ShortlistReserveSteps(_graph, _search, _corridors.Trips,
                    _allLines, _allStops, _previewMeasures, new HashSet<int>(primaryLines), _alternatives,
                    _allStops, _scale, options, math.max(8, options.MaxBackboneLines), reserves)) yield return step;
                if (reserves.Count > 0)
                {
                    _previewFirstReserve = _allLines.Length;
                    foreach (PlannedLine line in reserves) _allLines.Add(line);
                    foreach(int step in MeasurePreviewSteps(_previewFirstReserve)) yield return step;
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
            foreach(int step in PrepareMapSteps()) yield return step;
            _stage = Stage.PreviewEvaluate;
            Progress = 0.9f;
        }

        private void MeasurePreviewLegs(int first)
        {
            foreach(int step in MeasurePreviewSteps(first)) { }
        }

        // Native Temp buffers must be disposed before each suspension.
        private IEnumerable<int> MeasurePreviewSteps(int first)
        {
            for (int i = first; i < _allLines.Length; i++)
            {
                MeasurePreviewLine(i);
                yield return i;
            }
        }

        private void MeasurePreviewLine(int i)
        {
            using var path = new NativeList<int>(256, Allocator.Temp);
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

        private IEnumerable<int> EvaluatePreviewLines(PlannerOptions options, int count,
            JourneyCoverage coverage, Action<JourneyCoverage.Result, List<int>> complete)
        {
            var trips = _backgroundPreview ? _corridors.SelectionTrips : _corridors.Trips;
            return NetworkDesign.MeasureVerifiedSteps(_graph, _search, trips, _allLines, _allStops,
                _previewMeasures.FindAll(route => _allLines[route.Index].FixedHub == Entity.Null),
                _scale, options.MaxDetourRatio, coverage, DefaultInterval, DefaultStopDuration,
                options.TimeOfDayFleet, count, complete, options.CoverageTarget, _corridors.ObservedTotal,
                _corridors.UnroutedWeight, _previewFirstReserve, 0, options.MaxRouteOverlap, preview: true,
                baseline: _cityRebuildPreview ? null : _baseline, directGapsOnly: _backgroundPreview);
        }

        private IEnumerable<int> EvaluatePreviewSteps(PlannerOptions options)
        {
            var coverage = new JourneyCoverage();
            JourneyCoverage.Result result = default;
            List<int> selected = null;
            foreach (int step in EvaluatePreviewLines(options, _previewLimit == 0 ? int.MaxValue : _previewLimit, coverage,
                (measurement, lines) => { result = measurement; selected = lines; })) yield return step;
            if (_backgroundPreview)
            {
                foreach (int step in PrepareMapSteps(new HashSet<int>(selected))) yield return step;
                ModEntry.Log.Info($"Automatic bus recommendations: {selected.Count}/{_previewLimit} direct gap routes; available only in additions.");
                if (!_automaticPlan) RecordActivity(selected.Count>0?"suggestReady":"noImprovement");
            }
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
                backgroundRecommendation = _backgroundPreview,
                roadNaming = _planOptions.UseRoadNames,
                recorded = result.Observed, covered = result.ObservedServed,
                unmapped = result.Observed - result.ObservedRoutable,
                assessed = result.ObservedRoutable, unserved = result.ObservedRoutable - result.ObservedServed,
                noAccess = _corridors.NoAccess, sameNode = _corridors.Shared,
                separate = _corridors.Separate, noDrive = _corridors.NoDrive, excluded = _corridors.Excluded,
                weighted = math.round(result.Percent * 10f) / 10f,
                pairs = result.Total, coveredPairs = result.Total - result.Unserved
            });
        }

        private void PublishAppliedPreview(List<KeyValuePair<Entity, int>> accepted)
        {
            _previewScenario = new PreviewScenario { Token = ++_previewToken };
            bool partial = accepted.Count < RequestedLineCount;
            var payload = partial ? new Newtonsoft.Json.Linq.JObject() : Newtonsoft.Json.Linq.JObject.Parse(SelectionJson);
            payload["selected"] = new Newtonsoft.Json.Linq.JArray(accepted.Select(pair => _previewCommitIds[pair.Value]));
            payload["partial"] = partial;
            payload["token"] = _previewScenario.Token;
            payload["direct"] = true;
            _previewScenario.Json = payload.ToString(Formatting.None);
            _previewCommitIds = null;
            StopSizing();
            ClearBaseline();
            _mapBase = null;
            _mapRoutes.Clear();
            _previewRoadTitles.Clear();
        }

        // The base layers stay fixed within one planning snapshot. Editing a single line
        // must not rescan every trip, street and route in the city.
        private string _mapBase;
        private readonly Dictionary<int, string> _mapRoutes = new Dictionary<int, string>();
        private readonly Dictionary<int, string> _previewRoadTitles = new Dictionary<int, string>();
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
            var existingDemand = _backgroundPreview
                ? _corridors.MapOrigins(_baseline.Direct).Select(entry => new[] {
                    math.round(entry.Key.x), math.round(entry.Key.z), (float)entry.Value.Served, (float)entry.Value.Missed
                }).ToArray() : null;
            return JsonConvert.SerializeObject(new { roads, existingRoutes = ExistingRoutesForMap(), existingDemand,
                estimatedOrigins = DemandLayer(false), destinations = DemandLayer(true) });
        }

        private string BuildPreviewMap()
        {
            foreach(int step in PrepareMapSteps()) { }
            return PreviewMapJson;
        }

        private IEnumerable<int> PrepareMapSteps(HashSet<int> shortlist = null)
        {
            _mapBase ??= BuildMapBase();
            yield return 0;
            var routes = new List<string>(_previewMeasures.Count);
            var roadNames = new Dictionary<Entity, string>();
            NameSystem names = World.GetExistingSystemManaged<NameSystem>();
            foreach (var entry in _previewMeasures)
            {
                if (shortlist != null && !shortlist.Contains(entry.Index)) continue;
                _previewIds.Add(entry.Index);
                if (_mapRoutes.TryGetValue(entry.Index, out string cached))
                {
                    routes.Add(cached);
                    continue;
                }
                string serialized=SerializeMapRoute(entry.Index,roadNames,names);
                _mapRoutes[entry.Index]=serialized;
                routes.Add(serialized);
                yield return entry.Index;
            }
            PreviewMapJson = _mapBase.Substring(0, _mapBase.Length - 1) + ",\"routes\":[" + string.Join(",", routes)
                + "],\"hubResults\":" + JsonConvert.SerializeObject(_hubResults) + "}";
        }

        private string SerializeMapRoute(int routeIndex,Dictionary<Entity,string> roadNames,NameSystem names)
        {
            using var path = new NativeList<int>(256, Allocator.Temp);
            PlannedLine line = _allLines[routeIndex];
            var points = new List<int>();
            var stops = new (int X, int Z, string Name)[line.StopCount];
            var streets = new List<string>();
            var seenStreets = new HashSet<string>();
            float cycle = 0f;
            for (int i = 0; i < line.StopCount; i++)
            {
                RoadsideStop from = _allStops[line.FirstStop + i];
                RoadsideStop to = _allStops[line.FirstStop + (i + 1) % line.StopCount];
                stops[i] = ReadPreviewStop(from, names, roadNames);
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
            string roadTitle = RoadTitle(stops, streets);
            _previewRoadTitles[routeIndex] = roadTitle;
            return JsonConvert.SerializeObject(new { id = routeIndex, edited = _originalPlans.ContainsKey(routeIndex), points,
                stops = stops.Select(stop => new { x = stop.X, z = stop.Z, name = stop.Name }), streets, roadTitle,
                hub = line.FixedHub != Entity.Null,
                hubName = line.FixedHub == Entity.Null ? null : DisplayHubName(line.FixedHub),
                hubObservations = line.HubObservations, proposedName = _planOptions.UseRoadNames ? roadTitle : null,
                cycleMeters = cycle, line.Feeder, line.Express, line.Connector });
        }

        private (int X, int Z, string Name) ReadPreviewStop(RoadsideStop stop, NameSystem names,
            Dictionary<Entity, string> roadNames) =>
            ((int)math.round(stop.Position.x), (int)math.round(stop.Position.z), RoadName(stop.Road, names, roadNames));

        private bool HasPreviewNames(int[] selection, bool? roadNaming = null) => !(roadNaming ?? _planOptions.UseRoadNames) ||
            selection.All(id => _previewRoadTitles.TryGetValue(id, out string name) && !string.IsNullOrWhiteSpace(name));

        // Prefer the first named call and its farthest distinct named call. A route
        // can use a single road, or reach named roads between calls on unnamed lanes.
        internal static string RoadTitle((int X, int Z, string Name)[] stops, IReadOnlyList<string> streets = null)
        {
            int first = System.Array.FindIndex(stops, stop => !string.IsNullOrWhiteSpace(stop.Name));
            if (first < 0) return streets?.FirstOrDefault(name => !string.IsNullOrWhiteSpace(name))?.Trim();

            var start = stops[first];
            string firstName = start.Name.Trim();
            string farthest = null;
            double furthestSquared = -1;
            for (int i = first + 1; i < stops.Length; i++)
            {
                string name = stops[i].Name?.Trim();
                if (string.IsNullOrEmpty(name) || string.Equals(firstName, name, StringComparison.Ordinal)) continue;
                double dx = (double)stops[i].X - start.X;
                double dz = (double)stops[i].Z - start.Z;
                double squared = dx * dx + dz * dz;
                if (squared <= furthestSquared) continue;
                furthestSquared = squared;
                farthest = name;
            }
            return farthest == null ? firstName : firstName + " ↔ " + farthest;
        }

        private string NewRouteRoadTitle(int index, PlannedLine line, NameSystem names, Dictionary<Entity, string> roadNames)
        {
            if (_applyPreview && _previewCommitIds != null &&
                _previewRoadTitles.TryGetValue(_previewCommitIds[index], out string title)) return title;

            var stops = new (int X, int Z, string Name)[line.StopCount];
            for (int i = 0; i < stops.Length; i++)
            {
                var site = _applyPreview ? _stopWriter.ResolvedAt(index, i).Site : _resolvedSites[line.FirstStop + i];
                stops[i] = ReadPreviewStop(site, names, roadNames);
            }
            return RoadTitle(stops);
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
                ((_replaceNetwork || _automaticPlan || _extension) && !IsRepeatableBaseline()))
            {
                ResetPreview();
                FinishPreview(PlannerStatus.PreviewStale);
                return;
            }
            if (_activeRebuild != null && !MatchesRebuildScope(_activeRebuild, "beforePlacement"))
            {
                FailCityRebuild("rebuildScopeChanged");
                FinishPreview(PlannerStatus.PreviewReady);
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
            if (!ResolveVehicleSelection(out PlannerStatus vehicleFailure))
            {
                if (vehicleFailure != PlannerStatus.VehicleSelectionIncompatible) ResetPreview();
                else _activeRebuild = null;
                FinishPreview(vehicleFailure);
                return;
            }
            var chosen = new List<PlannedLine>(_manualPreviewIds.Count);
            foreach (int index in _manualPreviewIds) chosen.Add(_allLines[index]);
            RequestedLineCount = chosen.Count;
            LastCoverage = default;
            _directFailures.Clear();
            DirectBuildResult = null;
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

