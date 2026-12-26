using System;
using System.Collections.Generic;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Network
{
    // Reusable A* over the road graph. Scratch state is stamped with a run id so consecutive
    // searches never pay for clearing arrays sized to the whole network.
    public sealed class PathSearch : IDisposable
    {
        private const float HighwayCostMultiplier = 1.5f;
        private struct HeapEntry
        {
            public int Node;
            public float Cost;
            public float Score;
        }

        private NativeArray<float> _cost;
        private NativeArray<int> _via;
        private NativeArray<int> _stamp;
        private NativeList<HeapEntry> _heap;
        private int _run;
        private int _capacity;

        public PathSearch(int nodeCapacity)
        {
            _capacity = math.max(1, nodeCapacity);
            Allocate();
            _heap = new NativeList<HeapEntry>(1024, Allocator.Persistent);
        }

        private void Allocate()
        {
            _cost = new NativeArray<float>(_capacity, Allocator.Persistent);
            _via = new NativeArray<int>(_capacity, Allocator.Persistent);
            _stamp = new NativeArray<int>(_capacity, Allocator.Persistent);
            _run = 0;
        }

        public void EnsureCapacity(int nodeCount)
        {
            if (nodeCount <= _capacity)
            {
                return;
            }
            _cost.Dispose();
            _via.Dispose();
            _stamp.Dispose();
            _capacity = math.max(nodeCount, _capacity * 2);
            Allocate();
        }

        // Appends the links of a cheapest path to result. Returns false when unreachable.
        public bool Find(RoadGraph graph, int from, int to, NativeList<int> result)
        {
            result.Clear();
            if (from < 0 || to < 0 || from >= graph.NodeCount || to >= graph.NodeCount)
            {
                return false;
            }
            if (from == to)
            {
                return true;
            }

            EnsureCapacity(graph.NodeCount);
            _run++;
            _heap.Clear();

            float3 goal = graph.NodePosition(to);
            _stamp[from] = _run;
            _cost[from] = 0f;
            _via[from] = -1;
            Push(from, 0f, math.distance(graph.NodePosition(from), goal));

            while (_heap.Length > 0)
            {
                HeapEntry entry = Pop();
                int current = entry.Node;
                if (entry.Cost > _cost[current])
                {
                    continue;
                }
                if (current == to)
                {
                    Reconstruct(graph, from, to, result);
                    return true;
                }

                int degree = graph.Degree(current);
                for (int slot = 0; slot < degree; slot++)
                {
                    int linkIndex = graph.LinkAt(current, slot);
                    RoadLink link = graph.Link(linkIndex);
                    if (!link.Open)
                    {
                        continue;
                    }
                    int next = link.To;
                    float candidate = entry.Cost + link.Length * (link.Highway ? HighwayCostMultiplier : 1f);

                    if (_stamp[next] == _run && candidate >= _cost[next])
                    {
                        continue;
                    }

                    _stamp[next] = _run;
                    _cost[next] = candidate;
                    _via[next] = linkIndex;
                    Push(next, candidate, candidate + math.distance(graph.NodePosition(next), goal));
                }
            }

            return false;
        }

        public float ReachedCost(int node) => _stamp[node] == _run ? _cost[node] : float.MaxValue;

        // Several destinations often share an origin. Run one shortest-path search for
        // that origin, stopping when all requested destinations have been settled.
        internal void FindFrom(RoadGraph graph, int from, HashSet<int> destinations)
        {
            EnsureCapacity(graph.NodeCount);
            _run++;
            _heap.Clear();
            _stamp[from] = _run;
            _cost[from] = 0f;
            _via[from] = -1;
            Push(from, 0f, 0f);
            while (_heap.Length > 0 && destinations.Count > 0)
            {
                HeapEntry entry = Pop();
                if (entry.Cost > _cost[entry.Node]) continue;
                if (destinations.Remove(entry.Node) && destinations.Count == 0) break;
                int degree = graph.Degree(entry.Node);
                for (int slot = 0; slot < degree; slot++)
                {
                    int index = graph.LinkAt(entry.Node, slot);
                    RoadLink link = graph.Link(index);
                    if (!link.Open) continue;
                    float candidate = entry.Cost + link.Length * (link.Highway ? HighwayCostMultiplier : 1f);
                    if (_stamp[link.To] == _run && candidate >= _cost[link.To]) continue;
                    _stamp[link.To] = _run;
                    _cost[link.To] = candidate;
                    _via[link.To] = index;
                    Push(link.To, candidate, candidate);
                }
            }
        }

        internal bool ReadPathFrom(RoadGraph graph, int from, int to, NativeList<int> result)
        {
            result.Clear();
            if (_stamp[to] != _run) return false;
            Reconstruct(graph, from, to, result);
            return true;
        }

        public bool DriveBetweenStops(RoadGraph graph, RoadsideStop from, RoadsideStop to, NativeList<int> route,
            out float distance, out float duration)
        {
            int departureLink = from.TravelLink;
            int arrivalLink = to.TravelLink;
            RoadLink departure = graph.Link(departureLink);
            RoadLink arrival = graph.Link(arrivalLink);
            float start = graph.StopTravelFraction(from);
            float end = graph.StopTravelFraction(to);
            if (departureLink == arrivalLink && end > start)
            {
                route.Clear();
                route.Add(departureLink);
                distance = (end - start) * departure.Length;
                duration = (end - start) * graph.LinkDuration(departureLink);
                return true;
            }

            distance = 0f;
            duration = 0f;
            if (!Find(graph, departure.To, arrival.From, route)) return false;
            distance = (1f - start) * departure.Length + end * arrival.Length;
            duration = (1f - start) * graph.LinkDuration(departureLink) + end * graph.LinkDuration(arrivalLink);
            for (int i = 0; i < route.Length; i++)
            {
                distance += graph.Link(route[i]).Length;
                duration += graph.LinkDuration(route[i]);
            }
            route.Add(departureLink);
            for (int i = route.Length - 1; i > 0; i--) route[i] = route[i - 1];
            route[0] = departureLink;
            route.Add(arrivalLink);
            return true;
        }

        public void WalkFromStop(RoadGraph graph, RoadsideStop stop, float radius, NativeList<int> reached)
        {
            reached.Clear();
            if (!graph.TryStopRoad(stop, out int start, out int end, out float length))
            {
                return;
            }
            BeginWalk(graph);
            OfferWalk(start, length * stop.RoadFraction, radius);
            OfferWalk(end, length * (1f - stop.RoadFraction), radius);
            FollowWalk(graph, radius, reached);
        }

        public void WalkFromNode(RoadGraph graph, int node, float radius, NativeList<int> reached)
        {
            reached.Clear();
            BeginWalk(graph);
            OfferWalk(node, 0f, radius);
            FollowWalk(graph, radius, reached);
        }

        // Start on the actual building frontage, including footpath-only vertices.
        // The two initial distances represent the two halves of the frontage edge.
        internal void WalkFromFrontage(RoadGraph graph, int a, int b, float along, float remaining,
            float radius, NativeList<int> reached)
        {
            reached.Clear();
            BeginWalk(graph);
            if (a >= 0) OfferWalk(a, along, radius);
            if (b >= 0) OfferWalk(b, remaining, radius);
            FollowWalk(graph, radius, reached);
        }

        private void BeginWalk(RoadGraph graph)
        {
            EnsureCapacity(graph.WalkNodeCount);
            _run++;
            _heap.Clear();
        }

        private void FollowWalk(RoadGraph graph, float radius, NativeList<int> reached)
        {
            while (_heap.Length > 0)
            {
                HeapEntry entry = Pop();
                if (entry.Cost != _cost[entry.Node])
                {
                    continue;
                }
                if (entry.Node < graph.NodeCount) reached.Add(entry.Node);
                foreach (WalkLink link in graph.WalkFrom(entry.Node))
                {
                    OfferWalk(link.To, entry.Cost + link.Length, radius);
                }
            }
        }

        private void OfferWalk(int node, float cost, float limit)
        {
            if (cost <= limit && (_stamp[node] != _run || cost < _cost[node]))
            {
                _stamp[node] = _run;
                _cost[node] = cost;
                Push(node, cost, cost);
            }
        }

        private void Reconstruct(RoadGraph graph, int from, int to, NativeList<int> result)
        {
            int cursor = to;
            while (cursor != from)
            {
                int linkIndex = _via[cursor];
                if (linkIndex < 0)
                {
                    result.Clear();
                    return;
                }
                result.Add(linkIndex);
                cursor = graph.Link(linkIndex).From;
            }

            int i = 0;
            int j = result.Length - 1;
            while (i < j)
            {
                int swap = result[i];
                result[i] = result[j];
                result[j] = swap;
                i++;
                j--;
            }
        }

        private void Push(int node, float cost, float score)
        {
            _heap.Add(new HeapEntry { Node = node, Cost = cost, Score = score });
            int child = _heap.Length - 1;
            while (child > 0)
            {
                int parent = (child - 1) / 2;
                if (_heap[parent].Score <= _heap[child].Score)
                {
                    break;
                }
                Swap(parent, child);
                child = parent;
            }
        }

        private HeapEntry Pop()
        {
            HeapEntry top = _heap[0];
            int last = _heap.Length - 1;
            _heap[0] = _heap[last];
            _heap.RemoveAt(last);

            int parent = 0;
            while (true)
            {
                int left = parent * 2 + 1;
                int right = left + 1;
                int best = parent;
                if (left < _heap.Length && _heap[left].Score < _heap[best].Score)
                {
                    best = left;
                }
                if (right < _heap.Length && _heap[right].Score < _heap[best].Score)
                {
                    best = right;
                }
                if (best == parent)
                {
                    break;
                }
                Swap(parent, best);
                parent = best;
            }
            return top;
        }

        private void Swap(int a, int b)
        {
            HeapEntry swap = _heap[a];
            _heap[a] = _heap[b];
            _heap[b] = swap;
        }

        public void Dispose()
        {
            _cost.Dispose();
            _via.Dispose();
            _stamp.Dispose();
            _heap.Dispose();
        }
    }
}
