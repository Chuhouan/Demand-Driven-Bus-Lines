using DemandBusLines.Network;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    // Preserve calibrated defaults and the planner's existing geometric safeguards.
    // An explicit distance overrides the calibrated value for that setting only.
    public struct NetworkScale
    {
        public float StopSpacing;
        public float Reach;
        public float TransferSnap;
        public float ChainBudget;
        public float TransferWalk;
        public bool DirectOnly;

        public static NetworkScale Measure(RoadGraph graph, PlannerOptions options)
        {
            return Measure(graph.BlockLength, options);
        }

        internal static NetworkScale Measure(float roadScale, PlannerOptions options)
        {
            float block = math.max(1f, roadScale);
            return new NetworkScale
            {
                StopSpacing = options.StopSpacingMeters > 0f ? options.StopSpacingMeters : block * math.max(0.1f, options.StopSpacingBlocks),
                Reach = options.StopReachMeters > 0f ? options.StopReachMeters : block * math.max(0.5f, options.StopReachBlocks),
                TransferSnap = options.TransferSnapMeters >= 0f ? options.TransferSnapMeters : block * math.max(0f, options.TransferSnapBlocks),
                TransferWalk = options.TransferWalkMeters > 0f ? options.TransferWalkMeters : block * math.max(0.25f, options.TransferWalkBlocks),
                DirectOnly = options.DirectOnly,
                ChainBudget = 20f * block
            };
        }
    }
}
