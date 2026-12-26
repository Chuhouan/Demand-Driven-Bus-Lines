using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    internal static class ServiceProfile
    {
        // The game's RouteOption values occupy bits 0–3. Store versioned fleet targets
        // with the owned route so reloads retain the same day/night service plan.
        private const uint Present = 1u << 27;
        private const uint CountMask = 511u;
        internal const int MaxVehiclesPerLine = (int)CountMask;
        // Bit 26 is outside both nine-bit target fields. Store it in the mod's
        // save index only, so a manually disabled route never becomes ours to wake.
        internal const uint CapacityHold = 1u << 26;
        internal const uint StoredMask = ProfileMask | CapacityHold;
        private const int DayShift = 8;
        private const int NightShift = 17;
        internal const uint ProfileMask = Present | (CountMask << DayShift) | (CountMask << NightShift);

        public static uint Encode(PlannedLine line)
        {
            return Present | ((uint)math.clamp(line.DayBuses, 1, MaxVehiclesPerLine) << DayShift) |
                ((uint)math.clamp(line.NightBuses, 1, MaxVehiclesPerLine) << NightShift);
        }

        public static int Decode(uint options, bool night)
        {
            return (options & Present) == 0 ? 0 : (int)((options >> (night ? NightShift : DayShift)) & CountMask);
        }

        public static float IntervalFactor(float cycle, float defaultInterval, int buses)
        {
            return math.max(1f, cycle / math.max(1, buses)) / math.max(1f, defaultInterval);
        }
    }
}
