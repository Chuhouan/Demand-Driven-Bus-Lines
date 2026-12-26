using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    internal static class RouteQuality
    {
        public static float LegLimit(float separation, float block) =>
            math.max(2.25f * separation, separation + 2.25f * block);

        public static float NativeLegLimit(float planned, float separation, float block) =>
            math.min(LegLimit(separation, block),
                math.max(1.5f * planned + block, 1.75f * separation + 0.75f * block));

        public static bool IsStopDiversion(float direct, float viaStop, float block) =>
            viaStop - direct > math.max(0.75f * block, 0.25f * direct);

        public static bool AllowsCycle(float length, float span, float repeatedDistance, NetworkScale scale, float block) =>
            span >= math.max(2f * block, 1.1f * scale.StopSpacing) &&
            length <= 4.5f * span + 2f * block &&
            repeatedDistance <= math.max(0.5f * block, 0.1f * length);

        public static float ConnectorSpan(NetworkScale scale, float block) => math.max(10f * block, 2f * scale.Reach);
    }
}
