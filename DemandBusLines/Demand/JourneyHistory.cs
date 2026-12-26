using System;
using System.Collections.Generic;
using Unity.Entities;

namespace DemandBusLines.Demand
{
    internal sealed partial class JourneyHistory
    {
        internal const int SampleInterval = 256;
        private readonly Queue<uint> _scans = new Queue<uint>();
        private readonly Queue<Observation> _window = new Queue<Observation>();
        private HashSet<(Entity, Entity, Entity, int)> _previous = new HashSet<(Entity, Entity, Entity, int)>();
        private HashSet<(Entity, Entity, Entity, int)> _current = new HashSet<(Entity, Entity, Entity, int)>();
        private HashSet<(Entity, Entity, Entity, int)> _earlier = new HashSet<(Entity, Entity, Entity, int)>();
        private uint _frame;
        private bool _sampled;

        internal int Count => _window.Count;
        internal int ScanCount => _scans.Count;
        internal float ObservedMinutes => _scans.Count > 0 ? unchecked(_frame - _scans.Peek()) / GameUnits.TicksPerMinute : 0f;

        private struct Observation
        {
            public JourneyEndpoint From, To;
            public uint Frame;
            public bool Night;
            public int Purpose;
        }

        public bool Begin(uint frame)
        {
            if (_sampled && unchecked(frame - _frame) < SampleInterval) return false;
            Expire(frame);
            // Clear continuity after a pause in collection, for example across skipped updates.
            if (_sampled && unchecked(frame - _frame) > 2 * SampleInterval)
            {
                _previous.Clear();
                _earlier.Clear();
            }
            _scans.Enqueue(frame);
            _frame = frame;
            _sampled = true;
            _current.Clear();
            return true;
        }

        public void Observe(Entity citizen, JourneyEndpoint from, JourneyEndpoint to, int purpose, bool night)
        {
            if (from.Building == to.Building) return;
            var key = (citizen, from.Building, to.Building, purpose);
            // Brief component transitions can hide the same trip for one scan.
            if (_current.Add(key) && !_previous.Contains(key) && !_earlier.Contains(key))
                _window.Enqueue(new Observation { From = from, To = to, Frame = _frame, Night = night, Purpose = purpose });
        }

        public void End()
        {
            var oldest = _earlier;
            _earlier = _previous;
            _previous = _current;
            _current = oldest;
        }

        internal void VisitTrips(Action<JourneyEndpoint, JourneyEndpoint> visit)
        {
            foreach (var item in _window) visit(item.From,item.To);
        }

        public void AddTo(OdMatrix matrix, uint frame, Func<int, float> priority = null)
        {
            Expire(frame);
            foreach (Observation observation in _window)
                matrix.Add(observation.From, observation.To, observation.Night, observed: true,
                    weight: priority?.Invoke(observation.Purpose) ?? 1f);
        }

        private void Expire(uint frame)
        {
            while (_scans.Count > 0 && unchecked(frame - _scans.Peek()) >= GameUnits.TicksPerDay)
                _scans.Dequeue();
            while (_window.Count > 0 && unchecked(frame - _window.Peek().Frame) >= GameUnits.TicksPerDay)
                _window.Dequeue();
        }

        public void Clear()
        {
            _window.Clear();
            _scans.Clear();
            _earlier.Clear();
            _previous.Clear();
            _current.Clear();
            _sampled = false;
        }
    }
}
