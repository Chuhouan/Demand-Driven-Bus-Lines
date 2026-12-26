using System.Collections.Generic;
using Unity.Mathematics;

namespace DemandBusLines.Network
{
    internal static class StreetScale
    {
        internal static float Measure(RoadGraph graph, List<float> segments, out int sectionCount)
        {
            var degree = new int[graph.NodeCount];
            var continuation = new int[graph.NodeCount];
            var visited = new bool[graph.LinkCount / 2];
            var sections = new List<float>();

            for (int i = 0; i < graph.LinkCount; i += 2)
            {
                if (!IsLocal(graph, i)) continue;
                RoadLink link = graph.Link(i);
                degree[link.From]++;
                degree[link.To]++;
                continuation[link.From] ^= i;
                continuation[link.To] ^= link.Twin;
            }

            for (int node = 0; node < degree.Length; node++)
            {
                if (degree[node] != 1 && degree[node] < 3) continue;
                for (int slot = 0; slot < graph.Degree(node); slot++)
                {
                    int link = graph.LinkAt(node, slot);
                    if (visited[link / 2] || !IsLocal(graph, link)) continue;
                    float distance = 0f;
                    RoadLink road;
                    do
                    {
                        visited[link / 2] = true;
                        road = graph.Link(link);
                        distance += road.Length;
                        link = continuation[road.To] ^ road.Twin;
                    }
                    while (degree[road.To] == 2 && !visited[link / 2]);
                    if (distance > 0f) sections.Add(distance);
                }
            }

            sectionCount = sections.Count;
            // Take the median between real junctions. Weight raw segments by length so a cluster
            // of tiny edges around an interchange cannot set walking distances for the city.
            float typicalSegment = WeightedMedian(segments);
            if (sections.Count == 0) return typicalSegment;
            sections.Sort();
            return math.max(typicalSegment, sections[sections.Count / 2]);
        }

        private static bool IsLocal(RoadGraph graph, int index)
        {
            RoadLink road = graph.Link(index);
            RoadLink reverse = graph.Link(road.Twin);
            return (road.Open && road.Walkable) || (reverse.Open && reverse.Walkable);
        }

        private static float WeightedMedian(List<float> lengths)
        {
            if (lengths.Count == 0) return 1f;
            lengths.Sort();
            double half = 0;
            foreach (float length in lengths) half += length * 0.5d;
            foreach (float length in lengths)
            {
                half -= length;
                if (half <= 0) return math.max(1f, length);
            }
            return math.max(1f, lengths[lengths.Count - 1]);
        }
    }
}
