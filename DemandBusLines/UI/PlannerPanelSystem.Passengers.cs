using System;
using Colossal.UI.Binding;
using DemandBusLines.Evaluation;
using Game.City;
using Game.Simulation;
using Newtonsoft.Json;
using Unity.Entities;
using Unity.Collections;

namespace DemandBusLines.UI
{
    public sealed partial class PlannerPanelSystem
    {
        private ValueBinding<string> _passengerSeries;
        private uint? _lastPassengerSample;
        private int _lastPassengerCount;

        private void UpdatePassengerSeries()
        {
            var stats = World.GetExistingSystemManaged<CityStatisticsSystem>();
            if (stats == null || stats.sampleCount < 2) return;
            uint sample = stats.GetSampleFrameIndex(stats.sampleCount - 1);
            if (_lastPassengerSample == sample && _lastPassengerCount == stats.sampleCount) return;

            var residents = ReadBoardings(stats, PassengerType.Citizen);
            var tourists = ReadBoardings(stats, PassengerType.Tourist);
            int count = Math.Min(Math.Max(residents.Length, tourists.Length) - 1, 12 * 30 * 32);
            if (count <= 0) return;
            var closed = new long[count];
            AddCompletedSamples(residents, closed);
            AddCompletedSamples(tourists, closed);
            _passengerSeries.Update(JsonConvert.SerializeObject(new
            {
                samples = count,
                daily = BoardingPeriods.Sum(closed, 1, 28),
                weekly = BoardingPeriods.Sum(closed, 7, 12),
                monthly = BoardingPeriods.Sum(closed, 30, 12)
            }));
            _lastPassengerSample = sample;
            _lastPassengerCount = stats.sampleCount;
        }

        private static NativeArray<CityStatistic> ReadBoardings(CityStatisticsSystem stats, PassengerType group)
        {
            var lookup = stats.GetLookup();
            var key = new CityStatisticsSystem.StatisticsKey(StatisticType.PassengerCountBus, (int)group);
            if (!lookup.IsCreated || !lookup.TryGetValue(key, out Entity entity) || entity == Entity.Null)
                return default;
            // The stock accessor synchronizes the writer and returns a view into
            // the live buffer. The last entry is still collecting boardings.
            return stats.GetStatisticArray(StatisticType.PassengerCountBus, (int)group);
        }

        private static void AddCompletedSamples(NativeArray<CityStatistic> source, long[] totals)
        {
            int count = Math.Min(source.Length - 1, totals.Length);
            for (int i = 1; i <= count; i++)
                totals[totals.Length - i] += (long)Math.Round(Math.Max(0d, source[source.Length - 1 - i].m_Value));
        }
    }
}
