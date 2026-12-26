using System.Collections.Generic;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public static class StopPlacement
    {
        private struct PickedStop
        {
            public RoadsideStop Site;
            public bool Hub;
            public float Demand;
            public float Distance;
        }

        public static void Append(NativeList<int> chain, RoadGraph graph, PathSearch search,
            PlannerOptions options, NetworkScale scale, StopRegistry registry, NativeList<RoadsideStop> stops,
            int firstStop, HashSet<int> hubs, CorridorMap corridors, Dictionary<int, float> routeDemand = null,
            bool observedOnly = false, bool fillGaps = false, int lineStart = -1)
        {
            using var picked = new NativeList<PickedStop>(64, Allocator.Temp);
            using var walked = new NativeList<int>(64, Allocator.Temp);
            float traveled = 0f;
            float minSpacing = math.max(0.65f * graph.BlockLength, 0.65f * scale.StopSpacing);
            float walkRadius = math.min(scale.Reach, math.max(scale.StopSpacing, 2f * graph.BlockLength));
            for (int i = 0; i < chain.Length; i++)
            {
                int node = chain[i];
                int prev = i > 0 ? chain[i - 1] : -1;
                int next = i + 1 < chain.Length ? chain[i + 1] : -1;
                int incoming = prev >= 0 ? graph.FindLink(prev, node) : -1;
                if (incoming >= 0) traveled += graph.Link(incoming).Length;
                float3 position = graph.NodePosition(node);
                float3 demandPosition = corridors.StopDemandPosition(node, position);
                if (!graph.TryStopSite(node, prev, next, demandPosition, out RoadsideStop site)) continue;
                float stopOffset = graph.StopTravelFraction(site) * graph.Link(site.TravelLink).Length;
                if (site.TravelLink == incoming) stopOffset -= graph.Link(incoming).Length;
                bool nearHub = hubs.Contains(node);
                float demand = AccessibleDemand(graph, search, corridors, walked, site, walkRadius, routeDemand, observedOnly);
                if (!nearHub && demand < options.DeadSpanThreshold) continue;

                var candidate = new PickedStop { Site = site, Hub = nearHub, Demand = demand, Distance = traveled + stopOffset };
                if (picked.Length > 0)
                {
                    PickedStop last = picked[picked.Length - 1];
                    float gap = candidate.Distance - last.Distance;
                    if (gap <= 0f) continue;
                    float spacing = math.max(minSpacing, scale.StopSpacing * options.SpacingFactor(math.saturate(demand)));
                    // A local corridor may fail the player's minimum-stop requirement
                    // solely because low relative demand inflated the requested spacing.
                    if (fillGaps && demand > 0f) spacing = math.min(spacing, math.max(minSpacing, scale.StopSpacing));
                    if (gap < spacing && !(nearHub && !last.Hub && gap >= minSpacing))
                    {
                        if ((!last.Hub && nearHub) || (last.Hub == nearHub && demand > 1.2f * last.Demand))
                        {
                            int lastIndex = picked.Length - 1;
                            if (lastIndex == 0 || candidate.Distance - picked[lastIndex - 1].Distance >= minSpacing)
                            {
                                picked.RemoveAt(lastIndex);
                                picked.Add(candidate);
                            }
                        }
                        continue;
                    }
                }
                picked.Add(candidate);
            }

            if (picked.Length < 2) return;
            PruneDetourCalls(picked, graph, search, corridors, walkRadius, routeDemand, observedOnly);
            // Count the full loop. The return leg can spend any unused slots, including
            // the odd one. Hub shuttles already have a fixed stop on each leg.
            int start = lineStart < 0 ? firstStop : lineStart;
            int fixedCalls = lineStart < 0 ? 0 : 1;
            int used = stops.Length - start;
            int slots = used == fixedCalls ? options.MaxStopsPerLine / 2 - fixedCalls
                : options.MaxStopsPerLine - used;
            if (slots < 2) return;
            Thin(picked, slots);
            for (int i = 0; i < picked.Length; i++)
                Place(registry, scale, picked[i].Site, stops, firstStop);
        }

        private static float AccessibleDemand(RoadGraph graph, PathSearch search,
            CorridorMap corridors, NativeList<int> walked, RoadsideStop site, float radius, Dictionary<int, float> routeDemand,
            bool observedOnly)
        {
            search.WalkFromStop(graph, site, radius, walked);
            float access = 0f;
            for (int i = 0; i < walked.Length; i++)
            {
                int node = walked[i];
                float weight = StopActivity(corridors, node, routeDemand, observedOnly);
                float proximity = 1f - 0.65f * search.ReachedCost(node) / radius;
                access = math.max(access, proximity * weight);
            }
            return access;
        }

        private static void PruneDetourCalls(NativeList<PickedStop> picked, RoadGraph graph, PathSearch search,
            CorridorMap corridors, float walkingReach, Dictionary<int, float> routeDemand, bool observedOnly)
        {
            if (picked.Length < 3) return;
            using var path = new NativeList<int>(64, Allocator.Temp);
            using var walked = new NativeList<int>(64, Allocator.Temp);
            var nearby = new HashSet<int>();
            for (int i = 1; i < picked.Length - 1; i++)
            {
                PickedStop call = picked[i];
                if (call.Hub) continue;
                RoadsideStop previous = picked[i - 1].Site;
                RoadsideStop next = picked[i + 1].Site;
                if (!search.DriveBetweenStops(graph, previous, next, path, out float direct, out _) ||
                    !search.DriveBetweenStops(graph, previous, call.Site, path, out float inbound, out _) ||
                    !search.DriveBetweenStops(graph, call.Site, next, path, out float outbound, out _) ||
                    !RouteQuality.IsStopDiversion(direct, inbound + outbound, graph.BlockLength)) continue;
                nearby.Clear();
                search.WalkFromStop(graph, previous, walkingReach, walked);
                for (int j = 0; j < walked.Length; j++) nearby.Add(walked[j]);
                search.WalkFromStop(graph, next, walkingReach, walked);
                for (int j = 0; j < walked.Length; j++) nearby.Add(walked[j]);
                search.WalkFromStop(graph, call.Site, walkingReach, walked);
                float activity = 0f, unique = 0f;
                for (int j = 0; j < walked.Length; j++)
                {
                    float weight = StopActivity(corridors, walked[j], routeDemand, observedOnly);
                    activity += weight;
                    if (!nearby.Contains(walked[j])) unique += weight;
                }
                if (unique > 0.25f * activity) continue;
                picked.RemoveAt(i--);
            }
        }

        private static float StopActivity(CorridorMap corridors, int node, Dictionary<int, float> routeDemand, bool observedOnly)
        {
            if (observedOnly) return routeDemand != null && routeDemand.TryGetValue(node, out float observed) ? observed : 0f;
            float cityActivity = math.sqrt(corridors.StopDemand(node) / math.max(1f, corridors.MaxStopDemand));
            if (routeDemand == null) return cityActivity;
            routeDemand.TryGetValue(node, out float lineActivity);
            return 0.25f * cityActivity + 0.75f * lineActivity;
        }

        private static void Place(StopRegistry registry, NetworkScale scale, RoadsideStop site,
            NativeList<RoadsideStop> stops, int firstStop)
        {
            RoadsideStop shared = registry.Snap(site, scale.TransferSnap);
            float guard = MergeDistance(scale);
            if (stops.Length > firstStop)
            {
                RoadsideStop previous = stops[stops.Length - 1];
                if (math.distancesq(site.Position, previous.Position) <= guard * guard) return;
                if (math.distancesq(shared.Position, previous.Position) <= guard * guard) shared = site;
            }
            stops.Add(shared);
            registry.Add(shared);
        }

        public static float MergeDistance(NetworkScale scale) => scale.StopSpacing * 0.35f;

        public static void CloseLoop(NativeList<RoadsideStop> stops, int firstStop, NetworkScale scale, StopRegistry registry)
        {
            float merge = MergeDistance(scale);
            while (stops.Length - firstStop >= 2 &&
                   math.distancesq(stops[stops.Length - 1].Position, stops[firstStop].Position) <= merge * merge)
            {
                stops.ResizeUninitialized(stops.Length - 1);
                registry.Rollback(registry.Count - 1);
            }
        }

        private static void Thin(NativeList<PickedStop> picked, int maxStops)
        {
            while (picked.Length > maxStops)
            {
                int remove = 1;
                for (int i = 2; i < picked.Length - 1; i++)
                {
                    if (picked[i].Hub != picked[remove].Hub)
                    {
                        if (!picked[i].Hub) remove = i;
                    }
                    else if (Retention(picked, i) < Retention(picked, remove))
                    {
                        remove = i;
                    }
                }
                picked.RemoveAt(remove);
            }
        }

        private static float Retention(NativeList<PickedStop> stops, int i) =>
            math.min(stops[i].Distance - stops[i - 1].Distance, stops[i + 1].Distance - stops[i].Distance) *
                (1f + stops[i].Demand);
    }
}
