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
        private EntityQuery _reportClock;

        private void UpdatePassengerSeries()
        {
            var stats = World.GetExistingSystemManaged<CityStatisticsSystem>();
            if (stats == null || stats.sampleCount < 2) return;
            uint sample = stats.GetSampleFrameIndex(stats.sampleCount - 1);
            if (_lastPassengerSample == sample && _lastPassengerCount == stats.sampleCount) return;

            var residents = ReadBoardings(stats, PassengerType.Citizen);
            var tourists = ReadBoardings(stats, PassengerType.Tourist);
            int count = Math.Min(Math.Max(residents.Length, tourists.Length) - 1, 32 * 8);
            if (count <= 0) return;
            // Last slot is open. End-align the two buffers since the first
            // tourist and first resident may have boarded at different times.
            int length = Math.Max(residents.Length,tourists.Length)-1;
            var closed = new long[count];
            var visitors = new long[count];
            long peak=0;
            int recordIndex=0;
            for(int i=0;i<length;i++)
            {
                int offset=length-i;
                long guests=At(tourists,offset);
                long value=guests+At(residents,offset);
                if(value>peak){peak=value;recordIndex=i;}
                if(offset>count)continue;
                closed[count-offset]=value;
                visitors[count-offset]=guests;
            }
            _passengerSeries.Update(JsonConvert.SerializeObject(new
            {
                peak, peakAgo=length-1-recordIndex,
                clock=ReportClock(sample),
                native = BoardingPeriods.Sum(closed, 1, 32),
                three = BoardingPeriods.Sum(closed, 4, 32),
                six = BoardingPeriods.Sum(closed, 8, 32),
                visitors = new { native = BoardingPeriods.Sum(visitors,1,32) },
                lastDay = length>=32 ? BoardingPeriods.Sum(closed,32,2) : Array.Empty<long>()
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

        private static long At(NativeArray<CityStatistic> values,int offset)
        {
            int index=values.Length-1-offset;
            return index<0 ? 0 : (long)Math.Round(Math.Max(0d,values[index].m_Value));
        }

        // Same time origin as the native statistics panel. Label each
        // completed bucket by the start of the following one, not "now".
        private object ReportClock(uint frame)
        {
            var time=World.GetExistingSystemManaged<TimeSystem>();
            if(time==null||time.daysPerYear<=0||_reportClock.IsEmptyIgnoreFilter)return null;
            var data=Game.Common.TimeData.GetSingleton(_reportClock);
            int days=time.daysPerYear;
            long end=Math.Max(0,unchecked((int)(frame-data.m_FirstFrame)))+(long)UnityEngine.Mathf.RoundToInt(data.TimeOffset*262144f)
                + UnityEngine.Mathf.RoundToInt(data.GetDateOffset(days)*262144f*days);
            return new {end,days,year=data.m_StartingYear};
        }
    }
}
