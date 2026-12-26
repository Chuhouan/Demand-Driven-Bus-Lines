using DemandBusLines.Demand;
using Game.Common;
using Game.Net;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private void ResolveDirectStops()
        {
            for (int i = 0; i < _allLines.Length; i++)
            {
                PlannedLine line = _allLines[i];
                int start = _lineStops.Length;
                for (int j = 0; j < line.StopCount; j++)
                {
                    var (stop, site) = _stopWriter.ResolvedAt(i, j);
                    if (stop == Entity.Null || !EntityManager.HasComponent<Road>(site.Road) ||
                        EntityManager.HasComponent<Deleted>(site.Road))
                    {
                        FinishWithoutReplacement(PlannerStatus.DirectCreationFailed,
                            $"Cannot create selected route {_previewCommitIds[i] + 1}: stop {j + 1} could not be placed on its road");
                        return;
                    }
                    _lineStops.Add(stop);
                }
                line.FirstStop = start;
                _allLines[i] = line;
            }
            _emitCursor = 0;
            _stage = Stage.Emit;
            Status = PlannerStatus.Emitting;
        }

        private void CommitDirectNetwork()
        {
            if (_pendingRoutes.Count != _allLines.Length)
            {
                ModEntry.Log.Warn($"The game could construct only {_pendingRoutes.Count}/{_allLines.Length} selected lines");
                AbortPlan(PlannerStatus.DirectCreationFailed);
                return;
            }
            if ((_replaceNetwork || _automaticPlan) && !IsRepeatableBaseline())
            {
                AbortPlan(PlannerStatus.PreviewStale);
                StaleNetwork();
                return;
            }
            bool night = DemandSampler.IsNight(_time.normalizedTime);
            foreach (var draft in _pendingRoutes)
            {
                if (!EntityManager.Exists(draft.Key) || EntityManager.HasComponent<Deleted>(draft.Key))
                {
                    AbortPlan(PlannerStatus.DirectCreationFailed);
                    return;
                }
                _writer.Activate(draft.Key, _allLines[draft.Value], night);
            }
            LastCoverage = default;
            CommitNetwork(_pendingRoutes, nativeLength: 0f);
            _pendingRoutes.Clear();
        }
    }
}
