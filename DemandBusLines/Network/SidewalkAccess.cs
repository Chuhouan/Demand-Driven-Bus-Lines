using Game.Net;

namespace DemandBusLines.Network
{
    internal static class SidewalkAccess
    {
        // Model walking access to nearby stops along connected dry sidewalks.
        // ForbidTransitTraffic alone does not remove a sidewalk from that estimate.
        internal static bool Local(PedestrianLaneFlags flags) =>
            (flags & PedestrianLaneFlags.OnWater) == 0;

        internal static bool Stop(PedestrianLaneFlags flags) =>
            Local(flags) && (flags & (PedestrianLaneFlags.AllowMiddle | PedestrianLaneFlags.Crosswalk))
                == PedestrianLaneFlags.AllowMiddle;
    }
}
