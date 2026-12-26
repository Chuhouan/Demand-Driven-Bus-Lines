using System.Collections.Generic;
using Unity.Collections;

namespace DemandBusLines.Planning
{
    // A trip counts only if its full origin-to-destination itinerary can use the selected routes.
    internal sealed class JourneyCoverage
    {
        private readonly List<bool[]> _direct = new List<bool[]>();
        private readonly Dictionary<(int First, int Second), int[]> _transfer =
            new Dictionary<(int First, int Second), int[]>();
        private float[] _weight;
        private int[] _observed;
        private int[] _components;
        internal const float MinimumPercent = 50f;
        private float _target, _unroutedWeight;
        private int _recordedObserved;
        private const float MajorDemandShare = 0.05f;

        private struct Totals
        {
            public float Weight, WeightServed;
            public int Observed, ObservedServed;

            public float WeightedPercent => Weight > 0f ? 100f * WeightServed / Weight : 0f;
            public float ObservedPercent => Observed > 0 ? 100f * ObservedServed / Observed : WeightedPercent;

            public void Add(float weight, int observed, bool served)
            {
                Weight += weight;
                Observed += observed;
                if (!served) return;
                WeightServed += weight;
                ObservedServed += observed;
            }
        }

        internal struct Result
        {
            public int Total, Unserved, Observed, ObservedServed, ObservedRoutable;
            public float Percent, Target;
            public bool Verified;
            public int MajorComponents, MajorComponentsBelowTarget;
            public bool Complete => Total > 0 && Unserved == 0 && ObservedServed == Observed && Percent >= 100f;
            public float ObservedPercent => Observed > 0 ? 100f * ObservedServed / Observed : Percent;
            public bool MeetsTarget => Total > Unserved && Percent >= Target &&
                ObservedPercent >= Target && MajorComponentsBelowTarget == 0;
        }
        internal Result Planned { get; private set; }
        internal bool[] PlannedServed { get; private set; }
        internal bool[] VerifiedServed { get; private set; }

        public void Begin(NativeArray<RoutedTrip> trips, float target = MinimumPercent, int recordedObserved = 0, float unroutedWeight = 0f)
        {
            _direct.Clear();
            _transfer.Clear();
            _weight = new float[trips.Length];
            _observed = new int[trips.Length];
            _components = new int[trips.Length];
            _target = target;
            _recordedObserved = recordedObserved;
            _unroutedWeight = unroutedWeight;
            Planned = default;
            PlannedServed = null;
            VerifiedServed = null;
            for (int i = 0; i < trips.Length; i++)
            {
                _weight[i] = trips[i].Day + trips[i].Night;
                _observed[i] = trips[i].Observed;
                _components[i] = trips[i].Component;
            }
        }

        public int KeepLine(float[] costs)
        {
            int index = _direct.Count;
            _direct.Add(ToServed(costs));
            return index;
        }

        public void KeepTransfer(int first, int second, Dictionary<int, float> costs)
        {
            if (costs.Count == 0) return;
            var indices = new int[costs.Count];
            costs.Keys.CopyTo(indices, 0);
            _transfer.Add((first, second), indices);
        }

        private static bool[] ToServed(float[] costs)
        {
            var served = new bool[costs.Length];
            for (int i = 0; i < costs.Length; i++) served[i] = !float.IsPositiveInfinity(costs[i]);
            return served;
        }

        internal Result Report(IReadOnlyList<int> lines, bool approved)
        {
            var served = new bool[_weight.Length];
            foreach (int line in lines)
            {
                Include(served, _direct[line]);
                foreach (int partner in lines)
                    if (_transfer.TryGetValue((line, partner), out int[] transfer))
                        foreach (int index in transfer) served[index] = true;
            }

            var total = new Totals();
            var components = new Dictionary<int, Totals>();
            int pairs = 0;
            for (int i = 0; i < _weight.Length; i++)
            {
                total.Add(_weight[i], _observed[i], served[i]);
                int component = _components[i];
                components.TryGetValue(component, out Totals part);
                part.Add(_weight[i], _observed[i], served[i]);
                components[component] = part;
                if (served[i]) pairs++;
            }
            var result = new Result { Total = _weight.Length, Unserved = _weight.Length - pairs, Target = _target, Verified = approved,
                Observed = System.Math.Max(_recordedObserved, total.Observed), ObservedRoutable = total.Observed,
                ObservedServed = total.ObservedServed, Percent = total.Weight > 0f
                    ? (total.WeightServed / (total.Weight + _unroutedWeight)) * 100f : 0f };
            foreach (Totals part in components.Values)
            {
                bool major = (total.Weight > 0f && part.Weight >= MajorDemandShare * total.Weight) ||
                    (total.Observed > 0 && part.Observed >= MajorDemandShare * total.Observed);
                if (!major) continue;
                result.MajorComponents++;
                // Citywide sampled demand is tested separately, so a few observations in a
                // single road component cannot override its full weighted demand estimate.
                if (part.WeightedPercent < _target) result.MajorComponentsBelowTarget++;
            }
            if (approved) VerifiedServed = served;
            else
            {
                Planned = result;
                PlannedServed = served;
            }
            string stage = approved ? "approved routes" : "proposed network";
            ModEntry.Log.Info($"Journey coverage ({stage}): {pairs}/{_weight.Length} routable origin-destination pairs; {result.Percent:F1}% of total weighted demand; {result.ObservedServed}/{result.Observed} recorded journeys ({result.ObservedPercent:F1}%, {result.ObservedRoutable} routable); {result.MajorComponentsBelowTarget}/{result.MajorComponents} major road components below {_target:F0}%.");
            return result;
        }

        private static void Include(bool[] target, bool[] source)
        {
            for (int i = 0; i < target.Length; i++) target[i] |= source[i];
        }
    }
}
