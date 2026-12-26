using System;
using System.Collections.Generic;

namespace DemandBusLines.Evaluation
{
    internal static class BoardingPeriods
    {
        // A game day contains 32 closed statistics samples. Drop partial periods
        // so the first or last column never makes a complete period look quiet.
        internal static long[] Sum(IReadOnlyList<long> readings, int samples, int points)
        {
            if (samples <= 0 || points < 1) return Array.Empty<long>();
            int count = Math.Min(points, readings.Count / samples);
            var result = new long[count];
            int first = readings.Count - count * samples;
            for (int i = 0; i < count; i++)
            {
                for (int j = 0; j < samples; j++)
                    result[i] += readings[first + i * samples + j];
            }
            return result;
        }
    }
}
