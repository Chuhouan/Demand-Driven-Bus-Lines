using System.Collections.Generic;
using System.Linq;
using Unity.Mathematics;
using DemandBusLines.Demand;
using Game.Common;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private readonly List<(int Route, int Stop, string Reason, float3? Position)> _directFailures =
            new List<(int Route, int Stop, string Reason, float3? Position)>();
        internal object DirectBuildResult { get; private set; }

        private void RecordDirectFailure(int index, int stop, string reason, float3? position = null)
        {
            int route = _previewCommitIds[index] + 1;
            _directFailures.Add((route, stop, reason, position));
            string affected = stop == 0 ? $"preview route {route}" : $"preview route {route}, stop {stop}";
            ModEntry.Log.Warn($"Skipped {affected}: {reason}.");
        }

        private bool DirectStopsAvailable(int index)
        {
            bool complete = true;
            for (int call = 0; call < _allLines[index].StopCount; call++)
            {
                var (stop, site) = _stopWriter.ResolvedAt(index, call);
                if (stop != Entity.Null) continue;
                RecordDirectFailure(index, call + 1, _stopWriter.FailureAt(index, call), site.Position);
                complete = false;
            }
            return complete;
        }

        private void ResolveDirectStops()
        {
            int ready = 0;
            for (int index = 0; index < _allLines.Length; index++)
            {
                PlannedLine line = _allLines[index];
                if (DirectStopsAvailable(index))
                {
                    line.FirstStop = _lineStops.Length;
                    for (int call = 0; call < line.StopCount; call++)
                        _lineStops.Add(_stopWriter.ResolvedAt(index, call).Stop);
                    ready++;
                }
                else line.FirstStop = -1;
                _allLines[index] = line;
            }
            if (ready == 0)
            {
                ReportDirectOutcome(0, _replaceNetwork);
                FinishWithoutReplacement(PlannerStatus.DirectCreationFailed, "No selected route has all its stops");
                return;
            }
            _emitCursor = 0;
            _stage = Stage.Emit;
            Status = PlannerStatus.Emitting;
        }

        private void EmitDirectDraft(PlannerOptions options, int index)
        {
            if (_allLines[index].FirstStop < 0 || !DirectStopsAvailable(index)) return;
            int previous = _pendingRoutes.Count;
            EmitDraft(options, index, guided: false);
            if (_pendingRoutes.Count == previous)
                RecordDirectFailure(index, 0, "routeCreationUnavailable");
        }

        private void ReportDirectOutcome(int built, bool retainedOldNetwork)
        {
            if (built == RequestedLineCount) return;
            DirectBuildResult = new
            {
                built,
                requested = RequestedLineCount,
                retainedOldNetwork,
                failures = _directFailures.Select((failure, i) => new
                {
                    route = failure.Route, stop = failure.Stop, reason = failure.Reason,
                    location = failure.Position.HasValue ? (int?)i : null
                }).ToArray()
            };
        }

        internal void LocateBuildFailure(int index)
        {
            if (DirectBuildResult == null || index < 0 || index >= _directFailures.Count ||
                !_directFailures[index].Position.HasValue) return;
            var camera = World.GetExistingSystemManaged<Game.Rendering.CameraUpdateSystem>();
            if (camera?.gamePlayController == null) return;
            camera.gamePlayController.pivot = _directFailures[index].Position.Value;
            camera.activeCameraController = camera.gamePlayController;
        }

        private void CommitDirectNetwork()
        {
            for (int i = _pendingRoutes.Count - 1; i >= 0; i--)
            {
                var draft = _pendingRoutes[i];
                if (!EntityManager.Exists(draft.Key) || EntityManager.HasComponent<Deleted>(draft.Key))
                    RecordDirectFailure(draft.Value, 0, "routeCreationUnavailable");
                else if (DirectStopsAvailable(draft.Value))
                    continue;

                if (EntityManager.Exists(draft.Key) && !EntityManager.HasComponent<Deleted>(draft.Key))
                    _writer.Retire(draft.Key);
                ForgetGeneratedRoute(draft.Key);
                _pendingRoutes.RemoveAt(i);
            }
            int built = _pendingRoutes.Count;
            bool partial = built < RequestedLineCount;
            if (_activeRebuild != null)
            {
                if (partial)
                {
                    var failures = _directFailures.ToArray();
                    AbortPlan(PlannerStatus.DirectCreationFailed);
                    _directFailures.AddRange(failures);
                    ReportDirectOutcome(0, retainedOldNetwork: true);
                }
                else BeginPassengerAudit(_pendingRoutes, nativeLength: 0f);
                return;
            }
            bool retainedOldNetwork = partial && _replaceNetwork;
            if (retainedOldNetwork) _replaceNetwork = false;
            if (built == 0)
            {
                ReportDirectOutcome(built, retainedOldNetwork);
                FinishWithoutReplacement(PlannerStatus.DirectCreationFailed, "No selected route could be published");
                return;
            }
            if ((_replaceNetwork || _automaticPlan || _extension) && !IsRepeatableBaseline())
            {
                AbortPlan(PlannerStatus.PreviewStale);
                StaleNetwork();
                return;
            }
            bool night = DemandSampler.IsNight(_time.normalizedTime);
            foreach (var draft in _pendingRoutes)
                _writer.Activate(draft.Key, _allLines[draft.Value], night);
            LastCoverage = default;
            CommitNetwork(_pendingRoutes, nativeLength: 0f);
            ReportDirectOutcome(built, retainedOldNetwork);
            _pendingRoutes.Clear();
        }
    }
}
