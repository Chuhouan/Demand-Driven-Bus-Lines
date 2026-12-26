using System;
using System.Collections.Generic;

namespace DemandBusLines.Planning
{
    // One observation per 2048 simulation frames. Counts describe sampled loads,
    // not unique trips or a cumulative count of boardings.
    internal struct OperationSample
    {
        internal int Waiting, Aboard, Vehicles, Target;
        internal float Wait;
        internal bool Running, Crowded;
    }

    // A native policy request is asynchronous. Acknowledgement means that the
    // game reports the requested setting, never that the depot supplied the buses.
    internal readonly struct ServiceRequest
    {
        internal readonly string Action;
        internal readonly int Target;
        private readonly uint _frame;
        internal ServiceRequest(string action, int target, uint frame)
        { Action = action; Target = target; _frame = frame; }

        internal string Check(uint frame, bool manual, int count, int fare, int charged)
        {
            bool matches = Action == "price" ? fare == Target && charged == Target :
                Action == "count" ? manual && count == Target : Action == "releaseCount" && !manual;
            if (matches) return Action == "price" ? "fareApplied" : Action == "count" ? "fleetApplied" : "fleetReleased";
            return unchecked(frame - _frame) >= 2048 ? "serviceUnconfirmed" : "servicePending";
        }
    }

    internal sealed class OperationHistory
    {
        internal const int Limit = 12;
        internal readonly Queue<OperationSample> Recent = new Queue<OperationSample>(Limit);
        internal int ZeroSamples { get; private set; }
        internal int BusySamples { get; private set; }
        internal int PeakAboard { get; private set; }
        internal int PeakWaiting { get; private set; }
        internal OperationSample Latest { get; private set; }

        // Only consecutive, verified readings from the same schedule can trim service.
        // Always compute from the saved plan. A reduction never feeds the next reduction.
        private uint _lastObservation;
        private int _emptyChecks, _baseline;
        private bool _night;
        internal int DemandFloor(int baseline, bool night, uint frame, bool eligible, int assigned, int normalFloor)
        {
            if (_night != night || _baseline != baseline || unchecked(frame - _lastObservation) != 2048)
                _emptyChecks = 0;
            _lastObservation = frame;
            _night = night;
            _baseline = baseline;
            int floor = Math.Min(baseline, Math.Max(normalFloor, baseline - baseline / 4));
            if (!eligible || assigned < (_emptyChecks >= 8 ? floor : baseline))
                _emptyChecks = 0;
            else _emptyChecks = Math.Min(8, _emptyChecks+1);
            return _emptyChecks >= 8 ? floor : baseline;
        }

        internal void Record(OperationSample sample)
        {
            if (Recent.Count == Limit) Recent.Dequeue();
            Recent.Enqueue(sample);
            Latest = sample;
            ZeroSamples = sample.Running && sample.Vehicles > 0 && sample.Waiting == 0 && sample.Aboard == 0
                ? Math.Min(Limit, ZeroSamples + 1) : 0;
            BusySamples = sample.Running && sample.Crowded ? Math.Min(Limit, BusySamples + 1) : 0;
            PeakAboard = PeakWaiting = 0;
            foreach (var reading in Recent)
            {
                PeakWaiting = Math.Max(PeakWaiting, reading.Waiting);
                PeakAboard = Math.Max(PeakAboard, reading.Aboard);
            }
        }

        internal object[] Snapshot()
        {
            var output = new object[Recent.Count];
            int i = 0;
            foreach (var reading in Recent)
                output[i++] = new { waiting = reading.Waiting, aboard = reading.Aboard, vehicles = reading.Vehicles,
                    target = reading.Target, wait = reading.Wait };
            return output;
        }
    }
}
