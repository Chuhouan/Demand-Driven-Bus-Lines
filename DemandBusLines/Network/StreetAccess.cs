using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Network
{
    internal enum AccessKind { Frontage, Walk, Nearby, Missing, Outside, NoStreet, BeyondReach }

    internal readonly struct StreetAccess
    {
        public readonly int Node, Other;
        public readonly float Walk, OtherWalk;
        public readonly AccessKind Kind;
        public StreetAccess(int node, float walk, AccessKind kind, int other = -1, float otherWalk = 0)
        {
            Node = node;
            Walk = walk;
            Kind = kind;
            Other = other;
            OtherWalk = otherWalk;
        }

        internal static StreetAccess FromFrontage(RoadGraph graph, PathSearch search, NativeList<int> reached,
            int a, int b, float along, float remaining, float radius)
        {
            // Prefer a real street endpoint. Do not invent a second access by simply
            // walking down the street from the first one.
            bool start = along <= radius && a >= 0 && a < graph.NodeCount && graph.IsPassengerStreet(a);
            bool end = remaining <= radius && b >= 0 && b < graph.NodeCount && graph.IsPassengerStreet(b);
            if (start && end && a != b)
                return along <= remaining ? new StreetAccess(a, along, AccessKind.Frontage, b, remaining)
                    : new StreetAccess(b, remaining, AccessKind.Frontage, a, along);
            if (start) return new StreetAccess(a, along, AccessKind.Frontage);
            if (end) return new StreetAccess(b, remaining, AccessKind.Frontage);
            search.WalkFromFrontage(graph, a, b, along, remaining, radius, reached);
            for (int i = 0; i < reached.Length; i++)
            {
                int node = reached[i];
                if (graph.IsPassengerStreet(node))
                    return new StreetAccess(node, search.ReachedCost(node), AccessKind.Walk);
            }
            return new StreetAccess(-1, 0, AccessKind.BeyondReach);
        }

        internal static bool SplitSharedAccess(RoadGraph graph, StreetAccess origin, StreetAccess destination,
            ref int from, ref int to, ref float start, ref float finish)
        {
            if (origin.Node < 0 || origin.Node != destination.Node) return false;
            bool a = origin.Other >= 0 && origin.Other != to && graph.ShareComponent(origin.Other, to);
            bool b = destination.Other >= 0 && destination.Other != from && graph.ShareComponent(from, destination.Other);
            if (!a && !b) return false;
            if (a && (!b || origin.OtherWalk + finish < destination.OtherWalk + start))
            {
                from = origin.Other;
                start = origin.OtherWalk;
            }
            else
            {
                to = destination.Other;
                finish = destination.OtherWalk;
            }
            return true;
        }
    }
}
