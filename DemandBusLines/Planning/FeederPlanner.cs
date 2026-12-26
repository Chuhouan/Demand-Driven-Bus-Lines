using System;
using System.Collections.Generic;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    // Feeder lines serve neighbourhoods the backbone never reaches. Each one collects demand
    // around an unserved pocket, then runs to the nearest backbone stop so residents can
    // transfer instead of walking all the way to a trunk line.
    public sealed class FeederPlanner : IDisposable
    {
        private NativeArray<bool> _covered;
        private NativeArray<float> _weight;
        private NativeList<int> _seeds;
        private NativeList<int> _collect;
        private NativeList<int> _links;
        private NativeList<int> _chain;
        private NativeList<int> _returnLinks;
        private NativeList<int> _returnChain;
        private NativeList<int> _nearby;
        private NativeList<int> _anchorNodes;
        private NativeList<RoadsideStop> _stops;
        private NativeList<PlannedLine> _lines;

        private int _nextSeed;

        public FeederPlanner()
        {
            _covered = new NativeArray<bool>(1, Allocator.Persistent);
            _weight = new NativeArray<float>(1, Allocator.Persistent);
            _seeds = new NativeList<int>(1024, Allocator.Persistent);
            _collect = new NativeList<int>(64, Allocator.Persistent);
            _links = new NativeList<int>(256, Allocator.Persistent);
            _chain = new NativeList<int>(256, Allocator.Persistent);
            _returnLinks = new NativeList<int>(256, Allocator.Persistent);
            _returnChain = new NativeList<int>(256, Allocator.Persistent);
            _nearby = new NativeList<int>(256, Allocator.Persistent);
            _anchorNodes = new NativeList<int>(512, Allocator.Persistent);
            _stops = new NativeList<RoadsideStop>(1024, Allocator.Persistent);
            _lines = new NativeList<PlannedLine>(64, Allocator.Persistent);
        }

        public NativeArray<PlannedLine> Lines => _lines.AsArray();
        public NativeArray<RoadsideStop> Stops => _stops.AsArray();

        public void Build(
            RoadGraph graph,
            CorridorMap corridors,
            PathSearch search,
            PlannerOptions options,
            NetworkScale scale,
            StopRegistry registry,
            NativeArray<RoadsideStop> backboneStops,
            HashSet<int> hubs)
        {
            _stops.Clear();
            _lines.Clear();
            _seeds.Clear();
            _nextSeed = 0;
            _anchorNodes.Clear();

            if (!options.BuildFeederLines || (backboneStops.Length == 0 && hubs.Count == 0) || graph.NodeCount == 0)
            {
                return;
            }

            Resize(graph.NodeCount);
            MarkBackboneCoverage(graph, search, scale.Reach, backboneStops);
            foreach (int hub in hubs)
            {
                if (!Contains(_anchorNodes, hub)) _anchorNodes.Add(hub);
            }
            RankUnserved(graph, corridors, options);

            ContinueFeeders(graph, corridors, search, options, scale, registry, hubs);
        }

        internal void ContinueFeeders(RoadGraph graph, CorridorMap corridors, PathSearch search,
            PlannerOptions options, NetworkScale scale, StopRegistry registry, HashSet<int> hubs)
        {
            int before = _lines.Length;
            while (_nextSeed < _seeds.Length && _lines.Length - before < options.MaxFeederLines)
            {
                int seed = _seeds[_nextSeed++];
                if (_covered[seed])
                {
                    continue;
                }

                int anchor = NearestAnchor(graph, search, seed, scale.ChainBudget);
                if (anchor < 0 || anchor == seed)
                {
                    _covered[seed] = true;
                    continue;
                }

                float budget = scale.ChainBudget * math.saturate(options.FeederCollectShare);
                Collect(graph, seed, anchor, budget);

                if (!search.Find(graph, seed, anchor, _links))
                {
                    _covered[seed] = true;
                    continue;
                }

                AssembleChain(graph, seed);
                float duration = graph.ChainDuration(_chain);

                int firstStop = _stops.Length;
                int registryMark = registry.Count;
                StopPlacement.Append(_chain, graph, search, options, scale, registry, _stops, firstStop, hubs, corridors);

                // Close the loop over roads that actually allow the return direction.
                int outboundEnd = _chain[_chain.Length - 1];
                int outboundStart = _chain[0];
                if (!search.Find(graph, outboundEnd, outboundStart, _returnLinks))
                {
                    _stops.ResizeUninitialized(firstStop);
                    registry.Rollback(registryMark);
                    continue;
                }
                graph.BuildChain(outboundEnd, _returnLinks, _returnChain);
                duration += graph.ChainDuration(_returnChain);
                StopPlacement.Append(_returnChain, graph, search, options, scale, registry, _stops, firstStop, hubs, corridors);
                StopPlacement.CloseLoop(_stops, firstStop, scale, registry);

                int stopCount = _stops.Length - firstStop;
                if (stopCount < options.FeederMinStops)
                {
                    _stops.ResizeUninitialized(firstStop);
                    registry.Rollback(registryMark);
                    continue;
                }

                _lines.Add(new PlannedLine
                {
                    FirstStop = firstStop,
                    StopCount = stopCount,
                    Flow = _weight[seed],
                    RunningDuration = duration,
                    Feeder = true
                });
                for (int j = firstStop; j < _stops.Length; j++)
                {
                    MarkStopCoverage(graph, search, scale.Reach, _stops[j]);
                }
            }

            ModEntry.Log.Info($"Feeders: {_lines.Length} lines, {_stops.Length} stops.");
        }

        private void Resize(int nodeCount)
        {
            if (_covered.Length != nodeCount)
            {
                _covered.Dispose();
                _weight.Dispose();
                _covered = new NativeArray<bool>(nodeCount, Allocator.Persistent);
                _weight = new NativeArray<float>(nodeCount, Allocator.Persistent);
            }
            for (int i = 0; i < nodeCount; i++)
            {
                _covered[i] = false;
            }
        }

        private void MarkBackboneCoverage(RoadGraph graph, PathSearch search, float reach, NativeArray<RoadsideStop> backboneStops)
        {
            for (int i = 0; i < backboneStops.Length; i++)
            {
                MarkStopCoverage(graph, search, reach, backboneStops[i]);
                int node = graph.StopNode(backboneStops[i]);
                if (node >= 0 && !Contains(_anchorNodes, node))
                {
                    _anchorNodes.Add(node);
                }
            }
        }

        private void RankUnserved(RoadGraph graph, CorridorMap corridors, PlannerOptions options)
        {
            for (int i = 0; i < graph.NodeCount; i++)
            {
                float weight = corridors.StopDemand(i) / math.max(1f, corridors.MaxStopDemand);
                _weight[i] = weight;
                if (!_covered[i] && weight >= options.FeederDemandThreshold)
                {
                    _seeds.Add(i);
                }
            }
            _seeds.Sort(new WeightComparer(_weight));
        }

        private struct WeightComparer : IComparer<int>
        {
            private NativeArray<float> _weight;
            public WeightComparer(NativeArray<float> weight) { _weight = weight; }
            public int Compare(int a, int b) => _weight[b].CompareTo(_weight[a]);
        }

        // Straight-line proximity, capped so a feeder is never paired with a trunk stop it has no
        // hope of reaching within its own length budget. The cap is a screen, not a road distance:
        // the actual connection is still pathfound afterwards and rejected if it does not exist.
        private int NearestAnchor(RoadGraph graph, PathSearch search, int seed, float maxDistance)
        {
            float3 position = graph.NodePosition(seed);
            int best = -1;
            float bestDistance = maxDistance;
            for (int i = 0; i < _anchorNodes.Length; i++)
            {
                int candidate = _anchorNodes[i];
                if (math.distancesq(graph.NodePosition(candidate), position) >= bestDistance * bestDistance ||
                    !graph.ShareComponent(seed, candidate) || !search.Find(graph, seed, candidate, _links))
                {
                    continue;
                }
                float distance = graph.PathLength(_links);
                if (distance < bestDistance && search.Find(graph, candidate, seed, _returnLinks))
                {
                    bestDistance = distance;
                    best = candidate;
                }
            }
            return best;
        }

        // Walks away from the backbone through the densest unserved streets, so the feeder
        // gathers a neighbourhood rather than just shuttling one intersection. The walk runs
        // upstream of the seed because the chain is later reversed, so the link that must be
        // open is the twin of the one the adjacency offers.
        private float Collect(RoadGraph graph, int seed, int anchor, float budget)
        {
            _collect.Clear();
            float3 anchorPosition = graph.NodePosition(anchor);
            float added = 0f;
            int current = seed;
            int previous = anchor;

            while (added < budget)
            {
                float3 here = graph.NodePosition(current);
                int bestNode = -1;
                float bestScore = 0f;
                float bestLength = 0f;

                int degree = graph.Degree(current);
                for (int slot = 0; slot < degree; slot++)
                {
                    int offered = graph.LinkAt(current, slot);
                    int next = graph.Link(offered).To;
                    RoadLink link = graph.Link(graph.Link(offered).Twin);
                    if (!link.Open || next == seed || next == previous || _covered[next] || link.Length > budget - added)
                    {
                        continue;
                    }
                    if (Contains(_collect, next))
                    {
                        continue;
                    }
                    // Prefer dense demand that moves away from the trunk connection.
                    float away = math.distance(graph.NodePosition(next), anchorPosition) - math.distance(here, anchorPosition);
                    float score = _weight[next] * (1f + 0.5f * math.sign(away));
                    if (score > bestScore)
                    {
                        bestScore = score;
                        bestNode = next;
                        bestLength = link.Length;
                    }
                }

                if (bestNode < 0)
                {
                    break;
                }
                _collect.Add(bestNode);
                added += bestLength;
                previous = current;
                current = bestNode;
            }

            return added;
        }

        private static bool Contains(NativeList<int> list, int value)
        {
            for (int i = 0; i < list.Length; i++)
            {
                if (list[i] == value)
                {
                    return true;
                }
            }
            return false;
        }

        private void AssembleChain(RoadGraph graph, int seed)
        {
            _chain.Clear();
            for (int i = _collect.Length - 1; i >= 0; i--)
            {
                _chain.Add(_collect[i]);
            }
            _chain.Add(seed);
            for (int i = 0; i < _links.Length; i++)
            {
                _chain.Add(graph.Link(_links[i]).To);
            }
        }

        private void MarkStopCoverage(RoadGraph graph, PathSearch search, float reach, RoadsideStop stop)
        {
            search.WalkFromStop(graph, stop, reach, _nearby);
            for (int i = 0; i < _nearby.Length; i++)
            {
                _covered[_nearby[i]] = true;
            }
        }

        public void Dispose()
        {
            _covered.Dispose();
            _weight.Dispose();
            _seeds.Dispose();
            _collect.Dispose();
            _links.Dispose();
            _chain.Dispose();
            _returnLinks.Dispose();
            _returnChain.Dispose();
            _nearby.Dispose();
            _anchorNodes.Dispose();
            _stops.Dispose();
            _lines.Dispose();
        }
    }
}
