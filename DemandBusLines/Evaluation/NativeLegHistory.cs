using System.Collections.Generic;
using Unity.Entities;

namespace DemandBusLines.Evaluation
{
    internal sealed class NativeLegHistory
    {
        private readonly Dictionary<(Entity From, Entity To), int> _failures = new();
        private readonly HashSet<(Entity From, Entity To)> _verified = new();

        internal void RecordFailure(Entity from, Entity to)
        {
            var leg = (from, to);
            if (_verified.Contains(leg)) return;
            _failures.TryGetValue(leg, out int count);
            _failures[leg] = count + 1;
        }

        internal void RecordVerified(Entity from, Entity to)
        {
            var leg = (from, to);
            _verified.Add(leg);
            _failures.Remove(leg);
        }

        internal bool IsRepeatedFailure(Entity from, Entity to) =>
            _failures.TryGetValue((from, to), out int count) && count >= 2;

        internal void Clear()
        {
            _failures.Clear();
            _verified.Clear();
        }
    }
}
