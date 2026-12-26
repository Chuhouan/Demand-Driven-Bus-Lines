using System.Collections.Generic;
using Unity.Collections;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private int _cleanupSequence;
        private string _cleanupKind;
        private HashSet<Entity> _cleanupScope;
        internal object CleanupPreview { get; private set; }

        internal void CancelCleanup()
        {
            _cleanupScope = null;
            _cleanupKind = null;
            CleanupPreview = null;
        }

        internal int CityBusLineCount()
        {
            int count = 0;
            using var routes = _allTransportQuery.ToEntityArray(Allocator.Temp);
            foreach (Entity route in routes)
                if (IsServiceBus(route)) count++;
            return count;
        }

        private HashSet<Entity> ReadCleanupScope(string kind)
        {
            var targets = new HashSet<Entity>();
            if (kind == "lines")
            {
                foreach (Entity route in _emitted)
                    if (IsServiceBus(route) && !IsProtectedRoute(route)) targets.Add(route);
                return targets;
            }
            bool stops = kind == "stops";
            if (!stops && kind != "cityBus") return targets;
            var query = stops ? _roadsideStopQuery : _allTransportQuery;
            using var entities = query.ToEntityArray(Allocator.Temp);
            foreach (var entity in entities)
                if (stops ? IsRoadsideStop(entity) : IsServiceBus(entity)) targets.Add(entity);
            return targets;
        }

        internal void ReviewCleanup(string kind)
        {
            CancelCleanup();
            if (_needsReclaim || IsBusy || PendingSwap || (kind != "lines" && kind != "cityBus" && kind != "stops")) return;
            _cleanupScope = ReadCleanupScope(kind);
            _cleanupKind = kind;
            CleanupPreview = new { kind, token = ++_cleanupSequence, count = _cleanupScope.Count };
        }

        // Never enumerate a larger target set on the next simulation tick. Use only
        // the exact identities shown to the player and reject stale confirmations.
        internal void ConfirmCleanup(string kind, int token)
        {
            if (IsBusy || PendingSwap || _needsReclaim || _cleanupKind != kind || token != _cleanupSequence ||
                _cleanupScope == null || _cleanupScope.Count == 0) return;
            var confirmed = _cleanupScope;
            CancelCleanup();
            if (!confirmed.SetEquals(ReadCleanupScope(kind)))
            {
                Notify("清理范围已经变化，未删除任何内容。请重新确认。", "Cleanup scope changed. Nothing removed. Review again.");
                return;
            }
            Notice = "";
            _lastCorridor = default;
            if (kind == "stops")
            {
                ClearRoadsideStops();
                _stopsToRemove.AddRange(confirmed);
            }
            else
            {
                RequestClearLines(kind == "cityBus");
                _linesToRemove.AddRange(confirmed);
            }
        }
    }
}
