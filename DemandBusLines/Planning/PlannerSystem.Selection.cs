using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using Newtonsoft.Json;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private bool _replaceNetwork, _cancelRequested;
        private int _sizingToken;
        private List<int> _sizingIds;
        private JourneyCoverage _sizingCoverage;
        private NetworkDesign.SelectionImpact _sizingImpact;
        private bool _sizingReplace;
        private int? _sizingForecast;
        private IEnumerator<int> _selectionWork;
        internal string SelectionJson { get; private set; } = "{}";
        internal bool SelectionEstimateFailed { get; private set; }
        internal bool CanCancel => _building==null && IsBusy && (_previewMode || _applyPreview) &&
            _stage != Stage.Retire && _stage != Stage.RemoveStops;
        internal void RequestCancel() { if (CanCancel) _cancelRequested = true; }

        // Iterators may retain managed arrays and persistent graph buffers only.
        // Each pass yields between routes / transfer pairs, including during commit.
        private static bool Advance(ref IEnumerator<int> work)
        {
            var clock = Stopwatch.StartNew();
            do
            {
                if (!work.MoveNext()) { work.Dispose(); work = null; return true; }
            } while (clock.ElapsedMilliseconds < 8);
            return false;
        }

        private void StopSizing()
        {
            _selectionWork?.Dispose();
            _selectionWork = null;
            _sizingIds = null;
            _sizingCoverage = null;
            _sizingImpact = null;
            _sizingForecast = null;
            SelectionJson = "{}";
            SelectionEstimateFailed = false;
        }

        internal void ScheduleSelection(int token, int[] ids, bool replace = false)
        {
            if (IsBusy || !_previewMode || _previewStale || _previewScenario?.Token != token ||
                ids == null || ids.Length > _previewIds.Count || !ids.All(_previewIds.Contains) ||
                ids.Distinct().Count() != ids.Length) return;
            replace |= _cityRebuildPreview;
            if (_sizingToken == token && _sizingIds != null && _sizingReplace == replace &&
                _sizingIds.SequenceEqual(ids)) return;
            StopSizing();
            _sizingToken = token;
            _sizingReplace = replace;
            _sizingIds = new List<int>(ids);
            _sizingCoverage = new JourneyCoverage();
            _sizingImpact = new NetworkDesign.SelectionImpact();
            Action<int> forecast = null;
            if (_planOptions.ShowTransferForecast && !_backgroundPreview && !_automaticPlan && _corridors.ObservedTotal > 0)
                forecast = value => _sizingForecast = value;
            _selectionWork = NetworkDesign.SizeSelection(_graph, _search, _corridors.SelectionTrips,
                _allLines, _allStops, _sizingIds, _previewMeasures.ToDictionary(x => x.Index, x => x.Lengths),
                _scale, _planOptions.MaxDetourRatio, DefaultInterval, DefaultStopDuration, _planOptions.TimeOfDayFleet,
                _sizingCoverage, _planOptions.CoverageTarget, _corridors.ObservedTotal, _corridors.UnroutedWeight,
                _baseline, replace, _sizingImpact, forecast).GetEnumerator();
        }

        private bool StepSelection()
        {
            if (!Advance(ref _selectionWork)) return false;
            string standalone = CoverageJson(_sizingIds, _sizingCoverage.Planned, _sizingCoverage.PlannedServed, _sizingToken);
            var impact = _sizingImpact;
            var comparison = JsonConvert.SerializeObject(new
            {
                replace = _sizingReplace,
                availableSlots = _cityFleetMode==AdaptiveFleet && !DispatchSuspended
                    ? (_cityRebuildPreview ? BusDepotCapacity() : IncomingSlots(_emitted.AsArray().ToArray(),_sizingReplace,out _)) : -1,
                currentNight = Demand.DemandSampler.IsNight(_time.normalizedTime),
                baselineLines = _baseline?.Lines.Count ?? 0,
                baselineSkipped = _baseline?.Skipped ?? 0,
                retainedLines = impact.RetainedLines,
                baselineCovered = impact.Before,
                combinedCovered = impact.After,
                baselineWeighted = math.round(impact.BeforePercent * 100f) / 100f,
                combinedWeighted = math.round(impact.AfterPercent * 100f) / 100f,
                gained = impact.Gained,
                lost = impact.Lost,
                predictedTransfers = _sizingForecast,
                duplicated = impact.Duplicated,
                contributions = _sizingIds.Select((id, i) => new
                {
                    id, assigned = impact.Assigned[i],
                    dayBuses = _allLines[id].DayBuses, nightBuses = _allLines[id].NightBuses,
                    unique = impact.Unique[i], weighted = math.round(impact.Weighted[i] * 100f) / 100f,
                    duplicate = impact.Duplicate[i]
                }).ToArray()
            });
            // Both non-empty objects come from JsonConvert. Keep the large array
            // of origin points serialized rather than parsing it back into tokens.
            SelectionJson = comparison.Substring(0, comparison.Length - 1) + "," + standalone.Substring(1);
            return true;
        }

        private void AbortPlan(PlannerStatus status, string rebuildReason = null)
        {
            _cancelRequested = false;
            if (_applyPreview)
            {
                foreach (var draft in _pendingRoutes)
                {
                    _servicePlans.Remove(draft.Key);
                    try { _writer.Retire(draft.Key); }
                    catch (Exception ex)
                    {
                        _savedDrafts.Add(draft.Key);
                        ModEntry.Log.Error($"Could not roll back draft {draft.Key}: {ex}");
                    }
                }
                _pendingRoutes.Clear();
                try { _stopWriter.CancelBatch(); }
                catch (Exception ex) { ModEntry.Log.Error($"Could not clean up unused new stops: {ex}"); }
            }
            var rebuild = _activeRebuild;
            ResetPreview();
            if (rebuild != null)
            {
                _passengerDrafts.Clear();
                string reason = rebuildReason ?? (status == PlannerStatus.Cancelled ? "rebuildCancelled" :
                    status == PlannerStatus.PassengerCheckFailed ? "rebuildPassengerCheckFailed" : "rebuildStopped");
                ReportCityRebuild(rebuild, reason);
            }
            FinishPreview(status);
            RestoreActiveFleetTarget();
        }

        private bool _canExpand;
        private int _nextExpress;
        private int _extraGroup;
        private void CopyAdditional(Unity.Collections.NativeArray<PlannedLine> lines,
            Unity.Collections.NativeArray<Network.RoadsideStop> stops, int before)
        {
            for (int i = before; i < lines.Length; i++)
            {
                PlannedLine line = lines[i];
                int offset = _allStops.Length;
                for (int j = 0; j < line.StopCount; j++) _allStops.Add(stops[line.FirstStop + j]);
                line.FirstStop = offset;
                line.ServiceGroup = --_extraGroup;
                _additional.Enqueue(line);
            }
        }

        private void ContinueExpress(int batch)
        {
            int count = 0;
            while (_nextExpress < _allLines.Length && count < batch)
            {
                var line = _allLines[_nextExpress++];
                if (line.FixedHub != Entity.Null || line.Feeder || line.Connector || line.Express || line.StopCount < 8) continue;
                int first = _allStops.Length;
                for (int j = 0; j < line.StopCount; j++)
                {
                    var site = _allStops[line.FirstStop + j];
                    if (j % 2 == 0 || j == line.StopCount - 1 || _hubs.Contains(_graph.StopNode(site))) _allStops.Add(site);
                }
                if (_allStops.Length - first >= line.StopCount - 1)
                {
                    _allStops.ResizeUninitialized(first);
                    continue;
                }
                line.Express = true;
                line.FirstStop = first;
                line.StopCount = _allStops.Length - first;
                if (AlreadyListed(line)) { _allStops.ResizeUninitialized(first); continue; }
                _additional.Enqueue(line);
                count++;
            }
        }
        private readonly Queue<PlannedLine> _additional = new Queue<PlannedLine>();
        internal bool CanExpand => _canExpand && _previewMode && !IsBusy && !_previewStale;
        internal void MoreRoutes(int token)
        {
            if (!CanExpand || _previewScenario?.Token != token) return;
            StopSizing();
            _stage = Stage.Expand;
            Status = PlannerStatus.PreparingPreview;
            Progress = 0.8f;
        }

        private bool AlreadyListed(PlannedLine line)
        {
            for (int i = 0; i < _allLines.Length; i++)
            {
                var other = _allLines[i];
                if (other.FixedHub != Entity.Null || other.StopCount != line.StopCount) continue;
                int j = 0;
                while (j < line.StopCount && _allStops[other.FirstStop + j].Equals(_allStops[line.FirstStop + j])) j++;
                if (j == line.StopCount) return true;
            }
            return false;
        }

        private IEnumerable<int> MoreCandidates(PlannerOptions options, int budget)
        {
            int before = _planner.Lines.Length;
            int feederStart = _feeders.Lines.Length;
            _planner.ContinueBackbone(_graph, _corridors, options, _scale, _registry, _search, _hubs);
            _feeders.ContinueFeeders(_graph, _corridors, _search, options, _scale, _registry, _hubs);
            CopyAdditional(_feeders.Lines, _feeders.Stops, feederStart);
            ContinueExpress(options.MaxExpressLines);
            foreach (int step in _planner.DemandRouteSteps(_graph, _corridors, options, _scale, _registry, _search,
                _hubs, auditCandidateLimit: budget, expand: true))
                yield return step;
            CopyAdditional(_planner.Lines, _planner.Stops, before);
            _canExpand = _additional.Count > 0;
        }

        private void ExpandPreview(PlannerOptions options)
        {
            if (_previewStale) { AbortPlan(PlannerStatus.PreviewStale); return; }
            int first = _allLines.Length;
            int budget = math.max(8, options.MaxBackboneLines);
            if (_routeWork != null || _additional.Count == 0)
            {
                _routeWork ??= MoreCandidates(options, budget).GetEnumerator();
                if (!Advance(ref _routeWork)) return;
            }
            while (_additional.Count > 0 && _allLines.Length - first < budget)
            {
                var next = _additional.Dequeue();
                if (!AlreadyListed(next)) _allLines.Add(next);
            }
            _previewFirstReserve = math.min(_previewFirstReserve, first);
            int previous = _previewMeasures.Count;
            MeasurePreviewLegs(first);
            if (_canExpand && _previewMeasures.Count == previous) return;
            if (_previewMeasures.Count == 0 && _hubResults.Count == 0 && _corridors.ObservedTotal == 0)
            {
                AbortPlan(PlannerStatus.TooFewSites);
                return;
            }
            _previewScenarios.Clear();
            _previewIds.Clear();
            PreviewMapJson = BuildPreviewMap();
            _stage = Stage.PreviewEvaluate;
        }
    }
}
