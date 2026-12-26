using System.Collections.Generic;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Demand
{
    internal struct JourneyEndpoint
    {
        public Entity Building;
        public float3 Position;
    }

    internal struct OdPair
    {
        public JourneyEndpoint Origin, Destination;
        public float Day, Night;
        public float ObservedDayWeight, ObservedNightWeight;
        public int ObservedDay, ObservedNight;
    }

    internal sealed class OdMatrix
    {
        private readonly Dictionary<(Entity From, Entity To), OdPair> _flows =
            new Dictionary<(Entity From, Entity To), OdPair>();

        internal readonly Dictionary<float3, int> ExcludedOrigins = new Dictionary<float3, int>();
        public IEnumerable<OdPair> Pairs => _flows.Values;
        public int PairCount => _flows.Count;
        public float Scheduled { get; private set; }
        public int Observed { get; private set; }
        public int Recorded { get; private set; }
        public float ObservedWeight { get; private set; }

        internal static OdMatrix Restore(IEnumerable<OdPair> pairs, float scheduled, int observed, int recorded, float observedWeight)
        {
            var result = new OdMatrix
            {
                Scheduled = scheduled, Observed = observed, Recorded = recorded, ObservedWeight = observedWeight
            };
            foreach (OdPair pair in pairs)
                result._flows.Add((pair.Origin.Building, pair.Destination.Building), pair);
            return result;
        }

        public void Clear()
        {
            _flows.Clear();
            ExcludedOrigins.Clear();
            Scheduled = 0;
            Observed = 0;
            Recorded = 0;
            ObservedWeight = 0f;
        }

        public void Add(JourneyEndpoint origin, JourneyEndpoint destination, bool night, bool observed, float weight = 1f)
        {
            if (origin.Building == Entity.Null || destination.Building == Entity.Null ||
                origin.Building == destination.Building) return;
            if (observed) Recorded++;
            if (weight <= 0f)
            {
                if (observed)
                {
                    ExcludedOrigins.TryGetValue(origin.Position, out int count);
                    ExcludedOrigins[origin.Position] = count + 1;
                }
                return;
            }

            var key = (origin.Building, destination.Building);
            if (!_flows.TryGetValue(key, out OdPair pair))
                pair = new OdPair { Origin = origin, Destination = destination };
            if (observed)
            {
                if (night)
                {
                    pair.ObservedNight++;
                    pair.ObservedNightWeight += weight;
                }
                else
                {
                    pair.ObservedDay++;
                    pair.ObservedDayWeight += weight;
                }
                Observed++;
                ObservedWeight += weight;
            }
            else
            {
                if (night) pair.Night += weight;
                else pair.Day += weight;
                Scheduled += weight;
            }
            _flows[key] = pair;
        }
    }
}
