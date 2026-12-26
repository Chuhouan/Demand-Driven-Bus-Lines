using System.Collections.Generic;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    internal static class NetworkDesign
    {
        private static readonly Dictionary<int, float> NoTransfers = new Dictionary<int, float>();
        private enum Rejection { None, Access, MissingLeg, LegDetour, Shape, Detour }

        internal sealed class Station
        {
            public int Node;
            public RoadsideStop Site;
            public Dictionary<int, float> Walk = new Dictionary<int, float>();
        }

        internal sealed class Candidate
        {
            public PlannedLine Line;
            public Station[] Stops;
            public float[] Distance;
            public float Length;
            public readonly Dictionary<int, float> Streets = new Dictionary<int, float>();
            public float UniqueLength;
            public int SelectionIndex;
            public int KnownFailures;
            public float[] DirectCost;
            public byte[] Access;
            public readonly List<int> Origins = new List<int>();
            public readonly Dictionary<int, List<(int Index, float Walk)>> CallsAt =
                new Dictionary<int, List<(int, float)>>();
            public Candidate Local;
            public readonly Dictionary<Candidate, Dictionary<int, float>> TransferCosts = new Dictionary<Candidate, Dictionary<int, float>>();
            public float Day;
            public float Night;

            public float Ride(int from, int to) => to >= from ? Distance[to] - Distance[from] : Length - Distance[from] + Distance[to];
            public int StopsBetween(int from, int to) => (to - from + Stops.Length) % Stops.Length;
        }

        // Existing service belongs to this preview only. Never keep entity buffers
        // between frames, nor publish fleet or station changes to these lines.
        internal sealed class Baseline
        {
            internal readonly List<(RoadsideStop[] Stops, float[] Lengths, bool Removable)> Routes =
                new List<(RoadsideStop[], float[], bool)>();
            internal readonly List<(Candidate Model, bool Removable)> Lines = new List<(Candidate, bool)>();
            internal float[] All, Retained, Ranking;
            internal bool[] Direct, RetainedDirect;
            internal int Skipped;

            internal bool Duplicate(PlannedLine line, NativeList<RoadsideStop> sites, bool replace, float block)
            {
                // Closed routes may start at different stops. Match ordered, same-side
                // stops, not just the same corridor, directionless geometry or names.
                float radius = math.clamp(block * 0.12f, 4f, 20f);
                foreach (var route in Routes)
                {
                    if ((replace && route.Removable) || route.Stops.Length != line.StopCount) continue;
                    for (int start = 0; start < line.StopCount; start++)
                    {
                        int i = 0;
                        for (; i < line.StopCount; i++)
                        {
                            var a = route.Stops[(start + i) % line.StopCount];
                            var b = sites[line.FirstStop + i];
                            if (a.Road != b.Road || math.dot(a.Outward, b.Outward) <= 0f ||
                                math.distancesq(a.Position, b.Position) > radius * radius) break;
                        }
                        if (i == line.StopCount) return true;
                    }
                }
                return false;
            }
        }

        private static float[] Unserved(int count)
        {
            var result = new float[count];
            for (int i = 0; i < count; i++) result[i] = float.PositiveInfinity;
            return result;
        }

        internal static IEnumerable<int> PrepareBaseline(Baseline baseline, RoadGraph graph, PathSearch search,
            NativeArray<RoutedTrip> trips, NetworkScale scale, float detour)
        {
            baseline.Lines.Clear();
            baseline.All = Unserved(trips.Length);
            baseline.Retained = Unserved(trips.Length);
            baseline.Ranking = null;
            baseline.Direct = new bool[trips.Length];
            baseline.RetainedDirect = new bool[trips.Length];
            var stations = new Dictionary<RoadsideStop, Station>();
            foreach (var route in baseline.Routes)
            {
                if (route.Lengths == null) continue;
                yield return -1;
                using var sites = new NativeList<RoadsideStop>(route.Stops.Length, Allocator.Temp);
                foreach (var stop in route.Stops) sites.Add(stop);
                using var path = new NativeList<int>(8, Allocator.Temp);
                using var walk = new NativeList<int>(64, Allocator.Temp);
                var line = new PlannedLine { StopCount = route.Stops.Length };
                var candidate = ModelLine(graph, search, line, sites, scale, detour, stations, path, walk,
                    out _, out _, route.Lengths);
                if (candidate == null) { baseline.Skipped++; continue; }
                PrepareTrips(candidate, trips, scale, detour);
                for (int i = 0; i < trips.Length; i++)
                {
                    float cost = candidate.DirectCost[i];
                    if (!float.IsPositiveInfinity(cost))
                    {
                        baseline.Direct[i] = true;
                        if (!route.Removable) baseline.RetainedDirect[i] = true;
                    }
                    baseline.All[i] = math.min(baseline.All[i], cost);
                    if (!route.Removable) baseline.Retained[i] = math.min(baseline.Retained[i], cost);
                }
                candidate.DirectCost = null;
                baseline.Lines.Add((candidate, route.Removable));
            }
            if (scale.DirectOnly) yield break;
            foreach (var a in baseline.Lines)
            foreach (var b in baseline.Lines)
            {
                if (a.Model == b.Model) continue;
                yield return -1;
                foreach (var item in TransferCosts(a.Model, b.Model, trips, graph, scale, detour))
                {
                    int i = item.Key;
                    baseline.All[i] = math.min(baseline.All[i], item.Value);
                    if (!a.Removable && !b.Removable)
                        baseline.Retained[i] = math.min(baseline.Retained[i], item.Value);
                }
                a.Model.TransferCosts.Clear();
            }
        }

        internal sealed class SelectionImpact
        {
            internal int Before, After, Gained, Lost, Duplicated, RetainedLines;
            internal int NowTransfer, NowDirect;
            internal bool[] Direct;
            internal float BeforePercent, AfterPercent;
            internal int[] Unique, Assigned, TransferTrips;
            internal float[] Weighted;
            internal bool[] Duplicate;
            internal bool[] Served;
            private int[] _first, _second;

            internal void Begin(int lines, int pairs, float[] retained, bool[] retainedDirect)
            {
                NowTransfer = NowDirect = 0;
                Direct = retainedDirect == null ? new bool[pairs] : (bool[])retainedDirect.Clone();
                Served = new bool[pairs];
                _first = new int[pairs];
                _second = new int[pairs];
                Unique = new int[lines];
                Assigned = new int[lines];
                TransferTrips = new int[lines];
                Weighted = new float[lines];
                Duplicate = new bool[lines];
                Before = After = Gained = Lost = Duplicated = RetainedLines = 0;
                if (retained == null) return;
                for (int k = 0; k < pairs; k++)
                    if (!float.IsPositiveInfinity(retained[k])) Include(k, -1);
            }

            // Every valid itinerary needs zero, one or two new lines. Intersect
            // their IDs to obtain the exact leave-one-out loss, even for transfers.
            internal void Include(int k, int line, int partner = -1)
            {
                if (!Served[k])
                {
                    Served[k] = true;
                    _first[k] = line;
                    _second[k] = partner;
                    return;
                }
                if (_first[k] != line && _first[k] != partner) _first[k] = -1;
                if (_second[k] != line && _second[k] != partner) _second[k] = -1;
            }

            internal void Finish(NativeArray<RoutedTrip> trips, float[] prior, float unrouted, bool[] priorDirect)
            {
                float total = unrouted, before = 0f, after = 0f;
                for (int k = 0; k < trips.Length; k++)
                {
                    var trip = trips[k];
                    float weight = trip.Day + trip.Night;
                    total += weight;
                    bool had = prior != null && !float.IsPositiveInfinity(prior[k]);
                    if (had) { Before += trip.Observed; before += weight; }
                    if (!Served[k]) { if (had) Lost += trip.Observed; continue; }
                    if (!had) Gained += trip.Observed;
                    else if (priorDirect != null && priorDirect[k] != Direct[k])
                    {
                        if (Direct[k]) NowDirect += trip.Observed;
                        else NowTransfer += trip.Observed;
                    }
                    After += trip.Observed;
                    after += weight;
                    if (_first[k] >= 0) { Unique[_first[k]] += trip.Observed; Weighted[_first[k]] += weight; }
                    if (_second[k] >= 0) { Unique[_second[k]] += trip.Observed; Weighted[_second[k]] += weight; }
                }
                float factor = total > 0f ? 100f / total : 0f;
                BeforePercent = before * factor;
                AfterPercent = after * factor;
                for (int i = 0; i < Weighted.Length; i++) Weighted[i] *= factor;
                _first = _second = null;
            }
        }

        public static int Select(RoadGraph graph, PathSearch search, NativeArray<RoutedTrip> trips,
            NativeList<PlannedLine> lines, NativeList<RoadsideStop> sites, PlannerOptions options,
            NetworkScale scale, float interval, float dwell, HashSet<int> hubs, JourneyCoverage coverage = null,
            int recordedObserved = 0, float unroutedWeight = 0f, List<PlannedLine> alternatives = null)
        {
            int result = 0;
            foreach (int step in SelectSteps(graph, search, trips, lines, sites, options, scale, interval, dwell,
                hubs, coverage, recordedObserved, unroutedWeight, alternatives)) result = step;
            return result;
        }

        internal static IEnumerable<int> SelectSteps(RoadGraph graph, PathSearch search, NativeArray<RoutedTrip> trips,
            NativeList<PlannedLine> lines, NativeList<RoadsideStop> sites, PlannerOptions options,
            NetworkScale scale, float interval, float dwell, HashSet<int> hubs, JourneyCoverage coverage = null,
            int recordedObserved = 0, float unroutedWeight = 0f, List<PlannedLine> alternatives = null)
        {
            alternatives?.Clear();
            AddExpress(lines, sites, options.MaxExpressLines, graph, hubs);
            int original = lines.Length;
            var candidates = new List<Candidate>(original);
            var stations = new Dictionary<RoadsideStop, Station>();
            var rejected = new int[6];
            int withoutDirectService = 0;
            int alternativeService = 0;
            int repaired = 0;
            for (int i = 0; i < original; i++)
            {
                yield return -1;
                using var path = new NativeList<int>(256, Allocator.Temp);
                using var nearby = new NativeList<int>(64, Allocator.Temp);
                PlannedLine line = lines[i];
                Candidate candidate = ModelLine(graph, search, line, sites, scale, options.MaxDetourRatio, stations, path,
                    nearby, out Rejection reason, out int failedLeg);
                if (candidate == null && (reason == Rejection.MissingLeg || reason == Rejection.LegDetour))
                {
                    candidate = RepairStopSequence(graph, search, line, sites, scale, options, hubs, stations, path, nearby, failedLeg);
                    if (candidate != null) repaired++;
                }
                if (candidate == null)
                {
                    rejected[(int)reason]++;
                    continue;
                }
                PrepareTrips(candidate, trips, scale, options.MaxDetourRatio);
                if (candidate.Line.DemandRoute &&
                    float.IsPositiveInfinity(DirectCost(candidate, candidate.Line.AnchorTrip, scale, options.MaxDetourRatio)))
                {
                    // A valid corridor can serve a different journey when stop spacing or
                    // sequence repair shifts the usable boarding and alighting stops.
                    if (!System.Array.Exists(candidate.DirectCost, cost => !float.IsPositiveInfinity(cost)))
                    {
                        withoutDirectService++;
                        continue;
                    }
                    alternativeService++;
                }
                candidates.Add(candidate);
            }

            var localByGroup = new Dictionary<int, Candidate>();
            foreach (Candidate candidate in candidates)
                if (!candidate.Line.Express) localByGroup[candidate.Line.ServiceGroup] = candidate;
            foreach (Candidate candidate in candidates)
                if (candidate.Line.Express && localByGroup.TryGetValue(candidate.Line.ServiceGroup, out Candidate local))
                    candidate.Local = local;

            var kept = new List<Candidate>();
            var lowest = new float[trips.Length];
            var costs = new float[trips.Length];
            var bestCosts = new float[trips.Length];
            float[] priorities = DemandPriorities(trips);
            int backboneLimit = options.MaxBackboneLines;
            int feederLimit = options.MaxFeederLines;
            for (int i = 0; i < lowest.Length; i++) lowest[i] = float.PositiveInfinity;
            while (candidates.Count > 0)
            {
                int best = -1;
                float bestScore = 0f;
                int backbones = 0, feeders = 0, expresses = 0;
                foreach (Candidate line in kept)
                {
                    if (line.Line.Express) expresses++;
                    else if (line.Line.Feeder) feeders++;
                    else backbones++;
                }
                var feasible = new List<int>();
                for (int i = 0; i < candidates.Count; i++)
                {
                    Candidate candidate = candidates[i];
                    if (Conflicts(candidate, kept, options.MaxRouteOverlap)) continue;
                    if (candidate.Line.Express ? expresses >= options.MaxExpressLines :
                        candidate.Line.Feeder ? feeders >= feederLimit : backbones >= backboneLimit)
                        continue;
                    if (candidate.Line.Express && (candidate.Local == null || !kept.Contains(candidate.Local))) continue;
                    yield return -1;
                    feasible.Add(i);
                    System.Array.Copy(candidate.DirectCost, costs, costs.Length);
                    foreach (Candidate partner in kept)
                    {
                        foreach (var trip in TransferCosts(candidate, partner, trips, graph, scale, options.MaxDetourRatio))
                            costs[trip.Key] = math.min(costs[trip.Key], trip.Value);
                        foreach (var trip in TransferCosts(partner, candidate, trips, graph, scale, options.MaxDetourRatio))
                            costs[trip.Key] = math.min(costs[trip.Key], trip.Value);
                    }
                    float gain = 0f;
                    for (int j = 0; j < trips.Length; j++)
                    {
                        float cost = costs[j];
                        if (cost >= lowest[j]) continue;
                        float improvement = float.IsPositiveInfinity(lowest[j]) ? 1f :
                            (lowest[j] - cost) / math.max(1f, lowest[j]);
                        gain += priorities[j] * improvement;
                    }
                    if (gain <= bestScore) continue;
                    bestScore = gain;
                    best = i;
                    System.Array.Copy(costs, bestCosts, costs.Length);
                }
                if (best < 0)
                {
                    best = FindTransferSeed(candidates, feasible, lowest, priorities, trips, graph, scale, options,
                        backboneLimit - backbones, feederLimit - feeders);
                    if (best < 0) break;
                    // The itinerary will count only once both routes have been selected.
                    System.Array.Copy(candidates[best].DirectCost, bestCosts, bestCosts.Length);
                }

                Candidate selected = candidates[best];
                candidates.RemoveAt(best);
                kept.Add(selected);
                for (int j = 0; j < trips.Length; j++)
                    lowest[j] = math.min(lowest[j], bestCosts[j]);
            }

            yield return -1;
            AssignTrips(kept, trips, graph, scale, options.MaxDetourRatio, out int direct, out int transfers);
            SizeFleet(kept, interval, dwell, options.TimeOfDayFleet);
            coverage?.Begin(trips, options.CoverageTarget, recordedObserved, unroutedWeight);
            lines.Clear();
            int day = 0, night = 0, express = 0, feeder = 0, connector = 0;
            var coverageIndices = new List<int>(kept.Count);
            foreach (Candidate candidate in kept)
            {
                PlannedLine line = candidate.Line;
                day += line.DayBuses;
                night += line.NightBuses;
                if (line.Express) express++;
                if (line.Feeder) feeder++;
                if (line.Connector) connector++;
                line.CoverageIndex = coverage?.KeepLine(candidate.DirectCost) ?? -1;
                coverageIndices.Add(line.CoverageIndex);
                lines.Add(line);
            }
            if (coverage != null && !scale.DirectOnly)
            {
                for (int first = 0; first < kept.Count; first++)
                for (int second = 0; second < kept.Count; second++)
                {
                    if (first == second) continue;
                    coverage.KeepTransfer(coverageIndices[first], coverageIndices[second],
                        TransferCosts(kept[first], kept[second], trips, graph, scale, options.MaxDetourRatio));
                }
            }
            ModEntry.Log.Info($"Candidate losses: {rejected[(int)Rejection.Access]} invalid stop access, {rejected[(int)Rejection.MissingLeg]} unreachable stop-to-stop leg, {rejected[(int)Rejection.LegDetour]} stop-to-stop detour, {rejected[(int)Rejection.Shape]} invalid loop shape, {rejected[(int)Rejection.Detour]} excessive full-cycle detour, {withoutDirectService} missed anchor and no other direct journeys, {candidates.Count} unselected after demand and overlap checks; {repaired} saved by revising the stop sequence, {alternativeService} considered for other direct journeys.");
            ModEntry.Log.Info($"Network selection: {kept.Count}/{original} loops kept ({connector} long connections, {express} express, {feeder} feeder), {direct}/{trips.Length} modeled OD pairs direct, {transfers} with one transfer, estimated day/night service needs {day}/{night} buses.");
            if (alternatives != null)
                foreach (Candidate candidate in candidates)
                    if (!candidate.Line.Express) alternatives.Add(candidate.Line);
            coverage?.Report(coverageIndices, approved: false);
            yield return original - kept.Count;
        }

        private static Candidate RepairStopSequence(RoadGraph graph, PathSearch search, PlannedLine line,
            NativeList<RoadsideStop> sites, NetworkScale scale, PlannerOptions options, HashSet<int> hubs,
            Dictionary<RoadsideStop, Station> stations, NativeList<int> path, NativeList<int> nearby, int failedLeg)
        {
            int minimum = line.Connector ? 3 : line.Feeder ? options.FeederMinStops : options.MinStopsPerLine;
            if (failedLeg < 0 || line.StopCount <= math.max(3, minimum)) return null;

            Candidate best = null;
            float bestCost = float.PositiveInfinity;
            int start = sites.Length;
            for (int side = 0; side < 2; side++)
            {
                int skip = (failedLeg + side) % line.StopCount;
                if (hubs.Contains(graph.StopNode(sites[line.FirstStop + skip]))) continue;
                PlannedLine trial = line;
                trial.FirstStop = sites.Length;
                trial.StopCount--;
                for (int j = 0; j < line.StopCount; j++)
                    if (j != skip) sites.Add(sites[line.FirstStop + j]);
                Candidate candidate = ModelLine(graph, search, trial, sites, scale, options.MaxDetourRatio,
                    stations, path, nearby, out _, out _);
                sites.ResizeUninitialized(trial.FirstStop);
                if (candidate == null) continue;
                float cost = line.DemandRoute ? DirectCost(candidate, line.AnchorTrip, scale, options.MaxDetourRatio) : candidate.Length;
                if (cost >= bestCost) continue;
                best = candidate;
                bestCost = cost;
            }
            if (best == null) return null;
            best.Line.FirstStop = start;
            foreach (Station stop in best.Stops) sites.Add(stop.Site);
            return best;
        }

        private static float[] DemandPriorities(NativeArray<RoutedTrip> trips)
        {
            var parts = new Dictionary<int, float>();
            float total = 0f;
            for (int i = 0; i < trips.Length; i++)
            {
                RoutedTrip trip = trips[i];
                float weight = trip.Day + trip.Night;
                parts.TryGetValue(trip.Component, out float previous);
                parts[trip.Component] = previous + weight;
                total += weight;
            }
            var priorities = new float[trips.Length];
            for (int i = 0; i < trips.Length; i++)
            {
                RoutedTrip trip = trips[i];
                float part = parts[trip.Component];
                float multiplier = total > 0f && part >= total * 0.05f ? math.min(2f, math.sqrt(total / part)) : 1f;
                priorities[i] = (trip.Day + trip.Night) * multiplier;
            }
            return priorities;
        }

        private static void PrepareTrips(Candidate candidate, NativeArray<RoutedTrip> trips, NetworkScale scale, float detour)
        {
            candidate.DirectCost = new float[trips.Length];
            candidate.Access = new byte[trips.Length];
            candidate.Origins.Clear();
            // Resolve walking access once per stop, then reuse the short list of
            // actual boarding calls at a node for every OD and transfer combination.
            candidate.CallsAt.Clear();
            for (int i = 0; i < candidate.Stops.Length; i++)
            foreach (var walk in candidate.Stops[i].Walk)
            {
                if (!candidate.CallsAt.TryGetValue(walk.Key, out var calls))
                {
                    calls = new List<(int, float)>(2);
                    candidate.CallsAt.Add(walk.Key, calls);
                }
                calls.Add((i, walk.Value));
            }
            foreach (var calls in candidate.CallsAt.Values)
                if (calls.Count > 1) calls.Sort((a, b) => a.Walk.CompareTo(b.Walk));
            for (int j = 0; j < trips.Length; j++)
            {
                RoutedTrip trip = trips[j];
                if (candidate.CallsAt.TryGetValue(trip.From, out var start) && start[0].Walk + trip.OriginAccess <= scale.Reach)
                {
                    candidate.Access[j] |= 1;
                    candidate.Origins.Add(j);
                }
                if (candidate.CallsAt.TryGetValue(trip.To, out var end) && end[0].Walk + trip.DestinationAccess <= scale.Reach)
                    candidate.Access[j] |= 2;
                candidate.DirectCost[j] = candidate.Access[j] == 3 ? DirectCost(candidate, trip, scale, detour) : float.PositiveInfinity;
            }
        }

        internal static JourneyCoverage.Result MeasureVerified(RoadGraph graph, PathSearch search,
            NativeArray<RoutedTrip> trips, NativeList<PlannedLine> lines, NativeList<RoadsideStop> resolvedSites,
            IReadOnlyList<(int Index, float[] Lengths)> routes, NetworkScale scale, float detour, JourneyCoverage coverage,
            float interval, float dwell, bool periods, int requested, out List<int> chosen,
            float coverageTarget = JourneyCoverage.MinimumPercent, int recordedObserved = 0, float unroutedWeight = 0f,
            int firstReserve = int.MaxValue, int automaticLimit = 0, float maxOverlap = 1f, bool preview = false,
            bool playerSelected = false, Baseline baseline = null)
        {
            List<int> selected = null;
            JourneyCoverage.Result result = default;
            foreach (int step in MeasureVerifiedSteps(graph, search, trips, lines, resolvedSites, routes, scale, detour,
                coverage, interval, dwell, periods, requested, (r, ids) => { result = r; selected = ids; },
                coverageTarget, recordedObserved, unroutedWeight, firstReserve, automaticLimit, maxOverlap, preview, playerSelected, baseline)) { }
            chosen = selected;
            return result;
        }

        internal static IEnumerable<int> MeasureVerifiedSteps(RoadGraph graph, PathSearch search,
            NativeArray<RoutedTrip> trips, NativeList<PlannedLine> lines, NativeList<RoadsideStop> resolvedSites,
            IReadOnlyList<(int Index, float[] Lengths)> routes, NetworkScale scale, float detour, JourneyCoverage coverage,
            float interval, float dwell, bool periods, int requested,
            System.Action<JourneyCoverage.Result, List<int>> complete,
            float coverageTarget = JourneyCoverage.MinimumPercent, int recordedObserved = 0, float unroutedWeight = 0f,
            int firstReserve = int.MaxValue, int automaticLimit = 0, float maxOverlap = 1f, bool preview = false,
            bool playerSelected = false, Baseline baseline = null, bool directGapsOnly = false)
        {
            coverage.Begin(trips, coverageTarget, recordedObserved, unroutedWeight);
            var candidates = new List<Candidate>(routes.Count);
            var stations = new Dictionary<RoadsideStop, Station>();
            var indices = new List<int>(routes.Count);
            var routeIndices = new List<int>(routes.Count);
            var reserves = new List<Candidate>();
            var reserveIndices = new List<int>();
            foreach (var route in routes)
            {
                yield return route.Index;
                if (directGapsOnly && baseline.Duplicate(lines[route.Index], resolvedSites, false, graph.BlockLength)) continue;
                Candidate candidate;
                using (var path = new NativeList<int>(256, Allocator.Temp))
                using (var nearby = new NativeList<int>(64, Allocator.Temp))
                    candidate = ModelLine(graph, search, lines[route.Index], resolvedSites, scale, detour,
                        stations, path, nearby, out _, out _, route.Lengths, firstReserve != int.MaxValue);
                if (candidate == null) continue;
                PrepareTrips(candidate, trips, scale, detour);
                if (playerSelected || route.Index < firstReserve)
                {
                    routeIndices.Add(route.Index);
                    candidates.Add(candidate);
                }
                else
                {
                    reserveIndices.Add(route.Index);
                    reserves.Add(candidate);
                }
            }
            var chosen = routeIndices;
            // For an append recommendation compare all shortlisted lines before
            // trimming the list. A reserve can fill a gap while a trunk duplicates
            // an existing line. Manual choices never take this branch.
            bool incremental = preview && !playerSelected && requested > 0 &&
                baseline?.All != null && (directGapsOnly || baseline.Lines.Count > 0);
            if (requested > 0 && !playerSelected && !incremental)
            {
                var ranked = new List<int>();
                foreach (int step in RankVerifiedSteps(candidates, trips, graph, scale, detour, requested, ranked)) yield return step;
                var selected = new List<Candidate>(ranked.Count);
                chosen = new List<int>(ranked.Count);
                foreach (int index in ranked)
                {
                    selected.Add(candidates[index]);
                    chosen.Add(routeIndices[index]);
                }
                candidates = selected;
            }
            int limit = incremental ? int.MaxValue : requested > 0 ? requested : automaticLimit;
            if (reserves.Count > 0 && limit > candidates.Count)
            {
                // Rank the same reserve pool for every requested count, including two-line transfers.
                int room = limit - candidates.Count;
                int reserveLimit = requested > 0 ? reserves.Count : room;
                var groupEnds = requested > 0 ? new List<int>() : null;
                var ranked = new List<int>();
                foreach (int step in RankReserveSteps(reserves, candidates, trips, graph, scale, detour,
                    maxOverlap, reserveLimit, ranked, alternatives: false, groupEnds: groupEnds)) yield return step;
                int included = groupEnds == null ? ranked.Count : math.max(0, groupEnds.FindLast(end => end <= room));
                for (int i = 0; i < included; i++) chosen.Add(reserveIndices[ranked[i]]);
                // A transfer pair only provides its ranked benefit if both routes fit.
                if (included < ranked.Count) candidates.RemoveRange(chosen.Count, ranked.Count - included);
            }
            if (incremental)
            {
                var ranked = new List<int>();
                foreach (int step in RankVerifiedSteps(candidates, trips, graph, scale, detour, requested,
                    ranked, directGapsOnly ? baseline.All : baseline.Ranking ?? baseline.All, directGapsOnly)) yield return step;
                var selected = new List<Candidate>(ranked.Count);
                var ids = new List<int>(ranked.Count);
                foreach (int index in ranked)
                {
                    selected.Add(candidates[index]);
                    ids.Add(chosen[index]);
                }
                candidates = selected;
                chosen = ids;
            }
            foreach (Candidate candidate in candidates) indices.Add(coverage.KeepLine(candidate.DirectCost));
            for (int first = 0; !directGapsOnly && first < candidates.Count; first++)
            for (int second = 0; second < candidates.Count; second++)
                if (first != second)
                {
                    coverage.KeepTransfer(indices[first], indices[second],
                        TransferCosts(candidates[first], candidates[second], trips, graph, scale, detour));
                    yield return -1;
                }
            JourneyCoverage.Result result = coverage.Report(indices, approved: !preview);
            if (!preview && (result.MeetsTarget || requested > 0))
            {
                AssignTrips(candidates, trips, graph, scale, detour, out _, out _);
                SizeFleet(candidates, interval, dwell, periods);
                for (int i = 0; i < candidates.Count; i++) lines[chosen[i]] = candidates[i].Line;
            }
            complete(result, chosen);
        }

        internal static List<PlannedLine> ShortlistReserves(RoadGraph graph, PathSearch search,
            NativeArray<RoutedTrip> trips, NativeList<PlannedLine> lines, NativeList<RoadsideStop> resolvedSites,
            IReadOnlyList<(int Index, float[] Lengths)> routes, HashSet<int> approved,
            List<PlannedLine> alternatives, NativeList<RoadsideStop> sites, NetworkScale scale, PlannerOptions options, int limit,
            bool allowPairs = true, System.Func<RoadsideStop, RoadsideStop, bool> repeatedFailure = null)
        {
            var shortlist = new List<PlannedLine>();
            foreach (int step in ShortlistReserveSteps(graph, search, trips, lines, resolvedSites, routes, approved,
                alternatives, sites, scale, options, limit, shortlist, allowPairs, repeatedFailure)) { }
            return shortlist;
        }

        internal static IEnumerable<int> ShortlistReserveSteps(RoadGraph graph, PathSearch search,
            NativeArray<RoutedTrip> trips, NativeList<PlannedLine> lines, NativeList<RoadsideStop> resolvedSites,
            IReadOnlyList<(int Index, float[] Lengths)> routes, HashSet<int> approved,
            List<PlannedLine> alternatives, NativeList<RoadsideStop> sites, NetworkScale scale, PlannerOptions options, int limit,
            List<PlannedLine> shortlist, bool allowPairs = true,
            System.Func<RoadsideStop, RoadsideStop, bool> repeatedFailure = null)
        {
            var primary = new List<Candidate>(approved.Count);
            var reserves = new List<Candidate>(alternatives.Count);
            var stations = new Dictionary<RoadsideStop, Station>();
            foreach (var route in routes)
            {
                if (!approved.Contains(route.Index)) continue;
                yield return route.Index;
                Candidate candidate;
                using (var path = new NativeList<int>(256, Allocator.Temp))
                using (var nearby = new NativeList<int>(64, Allocator.Temp))
                    candidate = ModelLine(graph, search, lines[route.Index], resolvedSites, scale, options.MaxDetourRatio,
                        stations, path, nearby, out _, out _, route.Lengths, mapStreets: true);
                if (candidate == null) continue;
                PrepareTrips(candidate, trips, scale, options.MaxDetourRatio);
                primary.Add(candidate);
            }
            foreach (PlannedLine line in alternatives)
            {
                yield return -1;
                Candidate candidate;
                using (var path = new NativeList<int>(256, Allocator.Temp))
                using (var nearby = new NativeList<int>(64, Allocator.Temp))
                    candidate = ModelLine(graph, search, line, sites, scale, options.MaxDetourRatio,
                        stations, path, nearby, out _, out _);
                if (candidate == null) continue;
                PrepareTrips(candidate, trips, scale, options.MaxDetourRatio);
                if (repeatedFailure != null)
                    for (int i = 0; i < candidate.Stops.Length; i++)
                        if (repeatedFailure(candidate.Stops[i].Site, candidate.Stops[(i + 1) % candidate.Stops.Length].Site))
                            candidate.KnownFailures++;
                reserves.Add(candidate);
            }

            var ranked = new List<int>();
            foreach (int step in RankReserveSteps(reserves, primary, trips, graph, scale, options.MaxDetourRatio,
                options.MaxRouteOverlap, limit, ranked, alternatives: true, allowPairs: allowPairs)) yield return step;
            foreach (int index in ranked) shortlist.Add(reserves[index].Line);
        }

        private static IEnumerable<int> RankReserveSteps(List<Candidate> reserves, List<Candidate> primary,
            NativeArray<RoutedTrip> trips, RoadGraph graph, NetworkScale scale, float detour, float maxOverlap,
            int limit, List<int> chosen, bool alternatives, bool allowPairs = true, List<int> groupEnds = null)
        {
            if (limit <= 0) yield break;
            var covered = new bool[trips.Length];
            foreach (Candidate line in primary)
            {
                for (int i = 0; i < trips.Length; i++)
                    covered[i] |= !float.IsPositiveInfinity(line.DirectCost[i]);
                foreach (Candidate other in primary)
                {
                    if (line == other) continue;
                    foreach (int trip in TransferCosts(line, other, trips, graph, scale, detour).Keys)
                        covered[trip] = true;
                    yield return -1;
                }
            }
            var gains = new HashSet<int>[reserves.Count];
            for (int i = 0; i < reserves.Count; i++)
            {
                Candidate line = reserves[i];
                if (Conflicts(line, primary, maxOverlap)) continue;
                var gained = new HashSet<int>();
                for (int trip = 0; trip < trips.Length; trip++)
                    if (!covered[trip] && !float.IsPositiveInfinity(line.DirectCost[trip])) gained.Add(trip);
                foreach (Candidate partner in primary)
                {
                    AddReserveTransfers(line, partner, trips, graph, scale, detour, covered, gained);
                    yield return -1;
                }
                gains[i] = gained;
            }
            var claims = new int[trips.Length];
            float[] priorities = DemandPriorities(trips);
            var bundles = new List<(int First, int Second, HashSet<int> Transfers)>();
            if (allowPairs && !scale.DirectOnly && limit >= 2)
                foreach (var bundle in ReserveBundleSteps(reserves, gains, covered, priorities, trips, graph, scale, detour, maxOverlap, bundles))
                    yield return bundle;
            var bundleTrips = new HashSet<int>();
            while (chosen.Count < limit)
            {
                int best = -1;
                float bestGain = 0f;
                HashSet<int> bestTrips = null;
                for (int i = 0; i < reserves.Count; i++)
                {
                    HashSet<int> gained = gains[i];
                    if (gained == null) continue;
                    float gain = 0f;
                    foreach (int trip in gained)
                        if (!covered[trip]) gain += priorities[trip] / (1 + claims[trip]);
                    gain /= 1 + reserves[i].KnownFailures;
                    if (gain <= bestGain) continue;
                    best = i;
                    bestGain = gain;
                    bestTrips = gained;
                }
                int partnerIndex = -1;
                if (chosen.Count + 2 <= limit)
                {
                    foreach (var bundle in bundles)
                    {
                        if (gains[bundle.First] == null || gains[bundle.Second] == null) continue;
                        if (gains[bundle.First].Count == 0 && gains[bundle.Second].Count == 0 &&
                            bundle.Transfers.Count == 0) continue;
                        bundleTrips.Clear();
                        bundleTrips.UnionWith(bundle.Transfers);
                        bundleTrips.UnionWith(gains[bundle.First]);
                        bundleTrips.UnionWith(gains[bundle.Second]);
                        float transferGain = 0f;
                        float gain = 0f;
                        foreach (int trip in bundleTrips)
                        {
                            if (covered[trip]) continue;
                            float value = priorities[trip] / (1 + claims[trip]);
                            gain += value;
                            if (bundle.Transfers.Contains(trip) && !gains[bundle.First].Contains(trip) &&
                                !gains[bundle.Second].Contains(trip)) transferGain += value;
                        }
                        float score = gain / (2 + reserves[bundle.First].KnownFailures + reserves[bundle.Second].KnownFailures);
                        if (transferGain <= 0f || score <= bestGain) continue;
                        bestGain = score;
                        best = bundle.First;
                        partnerIndex = bundle.Second;
                        bestTrips = new HashSet<int>(bundleTrips);
                    }
                }

                if (best < 0) break;
                chosen.Add(best);
                gains[best] = null;
                if (partnerIndex >= 0)
                {
                    chosen.Add(partnerIndex);
                    gains[partnerIndex] = null;
                }
                groupEnds?.Add(chosen.Count);
                foreach (int trip in bestTrips)
                {
                    if (alternatives) claims[trip]++;
                    else covered[trip] = true;
                }
                yield return best;
                if (alternatives) continue;
                Candidate selected = reserves[best];
                primary.Add(selected);
                if (partnerIndex >= 0) primary.Add(reserves[partnerIndex]);
                for (int i = 0; i < gains.Length; i++)
                {
                    if (gains[i] == null) continue;
                    Candidate line = reserves[i];
                    if (Conflicts(line, selected, maxOverlap) ||
                        (partnerIndex >= 0 && Conflicts(line, reserves[partnerIndex], maxOverlap)))
                    {
                        gains[i] = null;
                        continue;
                    }
                    AddReserveTransfers(line, selected, trips, graph, scale, detour, covered, gains[i]);
                    if (partnerIndex >= 0)
                        AddReserveTransfers(line, reserves[partnerIndex], trips, graph, scale, detour, covered, gains[i]);
                    yield return i;
                }
            }
        }

        private static IEnumerable<int> ReserveBundleSteps(List<Candidate> reserves,
            HashSet<int>[] gains, bool[] covered, float[] priorities, NativeArray<RoutedTrip> trips, RoadGraph graph,
            NetworkScale scale, float detour, float maxOverlap, List<(int First, int Second, HashSet<int> Transfers)> bundles)
        {
            var eligible = new List<(int Index, float Gain)>();
            for (int i = 0; i < gains.Length; i++)
            {
                if (gains[i] == null) continue;
                float gain = 0f;
                foreach (int trip in gains[i]) gain += priorities[trip];
                eligible.Add((i, gain / (1 + reserves[i].KnownFailures)));
            }
            eligible.Sort((a, b) =>
            {
                int order = b.Gain.CompareTo(a.Gain);
                if (order == 0) order = reserves[b.Index].Line.Flow.CompareTo(reserves[a.Index].Line.Flow);
                return order != 0 ? order : a.Index.CompareTo(b.Index);
            });
            // Keep bundle search bounded even when the city has hundreds of alternatives.
            int count = math.min(20, eligible.Count);
            for (int i = 0; i < count; i++)
            for (int j = i + 1; j < count; j++)
            {
                int first = eligible[i].Index, second = eligible[j].Index;
                if (Conflicts(reserves[first], reserves[second], maxOverlap)) continue;
                var transfers = new HashSet<int>();
                AddReserveTransfers(reserves[first], reserves[second], trips, graph, scale, detour, covered, transfers);
                transfers.ExceptWith(gains[first]);
                transfers.ExceptWith(gains[second]);
                if (transfers.Count > 0) bundles.Add((first, second, transfers));
                yield return first;
            }
        }

        private static void AddReserveTransfers(Candidate line, Candidate partner, NativeArray<RoutedTrip> trips,
            RoadGraph graph, NetworkScale scale, float detour, bool[] covered, HashSet<int> gained)
        {
            foreach (int trip in TransferCosts(line, partner, trips, graph, scale, detour).Keys)
                if (!covered[trip]) gained.Add(trip);
            foreach (int trip in TransferCosts(partner, line, trips, graph, scale, detour).Keys)
                if (!covered[trip]) gained.Add(trip);
        }

        private static IEnumerable<int> RankVerifiedSteps(List<Candidate> candidates, NativeArray<RoutedTrip> trips, RoadGraph graph,
            NetworkScale scale, float detour, int requested, List<int> selected, float[] existing = null, bool directGapsOnly = false)
        {
            var used = new bool[candidates.Count];
            var bestCosts = new float[trips.Length];
            var current = new float[trips.Length];
            var costs = new float[trips.Length];
            var priorities = DemandPriorities(trips);
            for (int j = 0; j < current.Length; j++) current[j] = existing == null ? float.PositiveInfinity : existing[j];
            while (selected.Count < math.min(requested, candidates.Count))
            {
                int best = -1;
                float bestGain = -1f;
                for (int i = 0; i < candidates.Count; i++)
                {
                    if (used[i]) continue;
                    Candidate candidate = candidates[i];
                    System.Array.Copy(candidate.DirectCost, costs, costs.Length);
                    foreach (int picked in selected)
                    {
                        if (directGapsOnly) break;
                        Candidate partner = candidates[picked];
                        foreach (var itinerary in TransferCosts(candidate, partner, trips, graph, scale, detour))
                            costs[itinerary.Key] = math.min(costs[itinerary.Key], itinerary.Value);
                        foreach (var itinerary in TransferCosts(partner, candidate, trips, graph, scale, detour))
                            costs[itinerary.Key] = math.min(costs[itinerary.Key], itinerary.Value);
                        yield return picked;
                    }
                    float gain = 0f;
                    for (int j = 0; j < current.Length; j++)
                    {
                        if (costs[j] >= current[j]) continue;
                        if (directGapsOnly)
                        {
                            if (float.IsPositiveInfinity(current[j])) gain += trips[j].Observed;
                            continue;
                        }
                        float factor = existing != null && !float.IsPositiveInfinity(existing[j]) ? 0.1f : 1f;
                        gain += factor * priorities[j] * (float.IsPositiveInfinity(current[j]) ? 1f :
                            (current[j] - costs[j]) / math.max(1f, current[j]));
                    }
                    yield return i;
                    if (gain <= bestGain) continue;
                    bestGain = gain;
                    best = i;
                    System.Array.Copy(costs, bestCosts, costs.Length);
                }
                if (directGapsOnly && bestGain <= 0f) yield break;
                selected.Add(best);
                used[best] = true;
                for (int j = 0; j < current.Length; j++) current[j] = math.min(current[j], bestCosts[j]);
            }
        }

        private static int FindTransferSeed(List<Candidate> candidates, List<int> feasible, float[] lowest, float[] priorities,
            NativeArray<RoutedTrip> trips, RoadGraph graph, NetworkScale scale, PlannerOptions options,
            int backbonesLeft, int feedersLeft)
        {
            feasible.Sort((a, b) => candidates[b].Line.Flow.CompareTo(candidates[a].Line.Flow));
            int count = math.min(feasible.Count, 24);
            int best = -1;
            float bestScore = 0f;
            for (int i = 0; i < count; i++)
            for (int j = i + 1; j < count; j++)
            {
                Candidate a = candidates[feasible[i]], b = candidates[feasible[j]];
                if (a.Line.Express || b.Line.Express) continue;
                int feederCount = (a.Line.Feeder ? 1 : 0) + (b.Line.Feeder ? 1 : 0);
                if (feederCount > feedersLeft || 2 - feederCount > backbonesLeft) continue;
                if (Conflicts(a, b, options.MaxRouteOverlap)) continue;
                var forward = TransferCosts(a, b, trips, graph, scale, options.MaxDetourRatio);
                var reverse = TransferCosts(b, a, trips, graph, scale, options.MaxDetourRatio);
                float gain = 0f;
                foreach (var trip in forward)
                    if (trip.Value < lowest[trip.Key]) gain += priorities[trip.Key];
                foreach (var trip in reverse)
                    if (trip.Value < lowest[trip.Key] &&
                        (!forward.TryGetValue(trip.Key, out float otherCost) || otherCost >= lowest[trip.Key]))
                        gain += priorities[trip.Key];
                if (gain <= bestScore) continue;
                bestScore = gain;
                best = feasible[i];
            }
            return best;
        }

        private static Candidate ModelLine(RoadGraph graph, PathSearch search, PlannedLine line,
            NativeList<RoadsideStop> sites, NetworkScale scale, float detour, Dictionary<RoadsideStop, Station> cache,
            NativeList<int> path, NativeList<int> nearby, out Rejection rejection, out int failedLeg, float[] measured = null,
            bool mapStreets = false)
        {
            rejection = Rejection.Access;
            failedLeg = -1;
            var candidate = new Candidate { Line = line, Stops = new Station[line.StopCount], Distance = new float[line.StopCount] };
            for (int i = 0; i < line.StopCount; i++)
            {
                RoadsideStop site = sites[line.FirstStop + i];
                if (!cache.TryGetValue(site, out Station station))
                {
                    station = new Station { Site = site, Node = graph.StopNode(site) };
                    if (station.Node < 0) return null;
                    search.WalkFromStop(graph, site, scale.Reach, nearby);
                    for (int j = 0; j < nearby.Length; j++) station.Walk[nearby[j]] = search.ReachedCost(nearby[j]);
                    cache.Add(site, station);
                }
                candidate.Stops[i] = station;
                if (measured != null)
                {
                    candidate.Distance[i] = candidate.Length;
                    candidate.Length += measured[i];
                }
            }
            if (measured != null)
            {
                candidate.Line.CycleMeters = candidate.Length;
                if (mapStreets)
                    for (int i = 0; i < line.StopCount; i++)
                        if (search.DriveBetweenStops(graph, candidate.Stops[i].Site,
                            candidate.Stops[(i + 1) % line.StopCount].Site, path, out _, out _))
                            for (int j = 0; j < path.Length; j++) RecordStreet(candidate, graph, path[j]);
                rejection = Rejection.None;
                return candidate;
            }

            float duration = 0f;
            float repeat = 0f;
            float span = 0f;
            var traversed = new Dictionary<int, float>();
            for (int i = 0; i < line.StopCount; i++)
            {
                Station first = candidate.Stops[i];
                Station second = candidate.Stops[(i + 1) % line.StopCount];
                for (int j = i + 1; j < line.StopCount; j++)
                    span = math.max(span, math.distance(first.Site.Position, candidate.Stops[j].Site.Position));
                candidate.Distance[i] = candidate.Length;
                failedLeg = i;
                rejection = Rejection.MissingLeg;
                if (!search.DriveBetweenStops(graph, first.Site, second.Site, path, out float length, out float legDuration))
                    return null;
                rejection = Rejection.LegDetour;
                float stopGap = math.distance(first.Site.Position, second.Site.Position);
                if (length > RouteQuality.LegLimit(stopGap, graph.BlockLength)) return null;
                candidate.Length += length;
                duration += legDuration;
                for (int j = 0; j < path.Length; j++)
                {
                    RoadLink edge = graph.Link(path[j]);
                    float start = j == 0 ? graph.StopTravelFraction(first.Site) : 0f;
                    float end = j == path.Length - 1 ? graph.StopTravelFraction(second.Site) : 1f;
                    float portion = math.max(0f, end - start) * edge.Length;
                    if (portion <= 0f) continue;
                    traversed.TryGetValue(path[j], out float used);
                    repeat += math.max(0f, used + portion - edge.Length);
                    traversed[path[j]] = math.min(edge.Length, used + portion);
                    RecordStreet(candidate, graph, path[j]);
                }
            }
            rejection = Rejection.Shape;
            failedLeg = -1;
            if (candidate.UniqueLength <= 0f) return null;
            if (line.Connector && span < RouteQuality.ConnectorSpan(scale, graph.BlockLength)) return null;
            if (!RouteQuality.AllowsCycle(candidate.Length, span, repeat, scale, graph.BlockLength)) return null;
            int far = 0;
            float separation = 0f;
            for (int i = 1; i < line.StopCount; i++)
            {
                float distance = math.min(candidate.Distance[i], candidate.Length - candidate.Distance[i]);
                if (distance > separation) { far = i; separation = distance; }
            }
            int a = candidate.Stops[0].Node;
            int b = candidate.Stops[far].Node;
            rejection = Rejection.Detour;
            if (!search.Find(graph, a, b, path)) return null;
            float reference = graph.PathLength(path);
            if (!search.Find(graph, b, a, path)) return null;
            reference += graph.PathLength(path);
            if (candidate.Length > math.max(graph.BlockLength, reference) * math.max(1f, detour)) return null;
            candidate.Line.CycleMeters = candidate.Length;
            candidate.Line.RunningDuration = duration;
            candidate.Line.Span = span;
            rejection = Rejection.None;
            return candidate;
        }

        private static void RecordStreet(Candidate candidate, RoadGraph graph, int link)
        {
            RoadLink edge = graph.Link(link);
            int undirected = math.min(link, edge.Twin);
            if (candidate.Streets.ContainsKey(undirected)) return;
            candidate.Streets.Add(undirected, edge.Length);
            candidate.UniqueLength += edge.Length;
        }

        private static float DirectCost(Candidate candidate, RoutedTrip trip, NetworkScale scale, float detour)
        {
            float best = float.PositiveInfinity;
            for (int i = 0; i < candidate.Stops.Length; i++)
            {
                if (!candidate.Stops[i].Walk.TryGetValue(trip.From, out float from) || from + trip.OriginAccess > scale.Reach) continue;
                for (int j = 0; j < candidate.Stops.Length; j++)
                {
                    if (i == j || !candidate.Stops[j].Walk.TryGetValue(trip.To, out float to) || to + trip.DestinationAccess > scale.Reach) continue;
                    float ride = candidate.Ride(i, j);
                    if (ride <= trip.DirectLength * detour)
                        best = math.min(best, ride + 2f * (from + to + trip.OriginAccess + trip.DestinationAccess) + StopPenalty(scale, candidate.StopsBetween(i, j)));
                }
            }
            return best;
        }

        private static float StopPenalty(NetworkScale scale, int stops) => 0.15f * scale.StopSpacing * stops;

        private static bool Conflicts(Candidate candidate, List<Candidate> selected, float maxOverlap)
        {
            foreach (Candidate other in selected)
                if (Conflicts(candidate, other, maxOverlap)) return true;
            return false;
        }

        private static bool Conflicts(Candidate candidate, Candidate other, float maxOverlap)
        {
            bool parallelExpress = candidate.Line.Express != other.Line.Express &&
                candidate.Line.ServiceGroup == other.Line.ServiceGroup;
            if (parallelExpress) return false;
            float shared = 0f;
            foreach (var edge in candidate.Streets)
                if (other.Streets.ContainsKey(edge.Key)) shared += edge.Value;
            return shared > maxOverlap * math.min(candidate.UniqueLength, other.UniqueLength);
        }

        private static void AddExpress(NativeList<PlannedLine> lines, NativeList<RoadsideStop> sites,
            int limit, RoadGraph graph, HashSet<int> hubs)
        {
            int original = lines.Length;
            int added = 0;
            for (int i = 0; i < original; i++)
            {
                PlannedLine trunk = lines[i];
                trunk.ServiceGroup = i + 1;
                lines[i] = trunk;
                if (trunk.Feeder || trunk.Connector || trunk.StopCount < 8 || added >= limit) continue;
                int start = sites.Length;
                for (int j = 0; j < trunk.StopCount; j++)
                {
                    RoadsideStop station = sites[trunk.FirstStop + j];
                    if ((j & 1) == 0 || j == trunk.StopCount - 1 || hubs.Contains(graph.StopNode(station))) sites.Add(station);
                }
                int count = sites.Length - start;
                if (count >= trunk.StopCount - 1)
                {
                    sites.ResizeUninitialized(start);
                    continue;
                }
                trunk.FirstStop = start;
                trunk.StopCount = count;
                trunk.Express = true;
                lines.Add(trunk);
                added++;
            }
        }

        private struct Transfer
        {
            public int Alight, Board;
            public float Walk;
        }

        private static Dictionary<int, float> TransferCosts(Candidate before, Candidate after, NativeArray<RoutedTrip> trips,
            RoadGraph graph, NetworkScale scale, float detour)
        {
            if (scale.DirectOnly) return NoTransfers;
            if (before.TransferCosts.TryGetValue(after, out var costs)) return costs;
            var connections = new List<Transfer>();
            float limit = math.min(scale.Reach, scale.TransferWalk > 0f ? scale.TransferWalk : graph.BlockLength);
            for (int a = 0; a < before.Stops.Length; a++)
            for (int b = 0; b < after.Stops.Length; b++)
            {
                Station start = before.Stops[a], end = after.Stops[b];
                if (math.distancesq(start.Site.Position, end.Site.Position) > limit * limit) continue;
                float walk = float.PositiveInfinity;
                if (start.Site.Road == end.Site.Road && math.dot(start.Site.Outward, end.Site.Outward) > 0.7f)
                {
                    walk = math.distance(start.Site.Position, end.Site.Position);
                }
                else if (graph.TryStopRoad(end.Site, out int firstNode, out int secondNode, out float length))
                {
                    if (start.Walk.TryGetValue(firstNode, out float viaFirst))
                        walk = viaFirst + end.Site.RoadFraction * length;
                    if (start.Walk.TryGetValue(secondNode, out float viaSecond))
                        walk = math.min(walk, viaSecond + (1f - end.Site.RoadFraction) * length);
                }
                if (walk <= limit) connections.Add(new Transfer { Alight = a, Board = b, Walk = walk });
            }
            if (connections.Count == 0)
            {
                before.TransferCosts.Add(after, NoTransfers);
                return NoTransfers;
            }
            costs = new Dictionary<int, float>();
            before.TransferCosts.Add(after, costs);
            foreach (int k in before.Origins)
            {
                float best = float.PositiveInfinity;
                if ((after.Access[k] & 2) == 0) continue;
                RoutedTrip trip = trips[k];
                var starts = before.CallsAt[trip.From];
                var ends = after.CallsAt[trip.To];
                float maxRide = trip.DirectLength * detour;
                foreach (Transfer transfer in connections)
                {
                    foreach (var (i, access) in starts)
                    {
                        if (access + trip.OriginAccess > scale.Reach) break;
                        if (i == transfer.Alight) continue;
                        float inbound = before.Ride(i, transfer.Alight);
                        if (inbound >= maxRide) continue;
                        foreach (var (j, egress) in ends)
                        {
                            if (egress + trip.DestinationAccess > scale.Reach) break;
                            if (j == transfer.Board) continue;
                            float ride = inbound + after.Ride(transfer.Board, j);
                            if (ride > maxRide) continue;
                            float cost = ride + 2f * (access + egress + trip.OriginAccess + trip.DestinationAccess + transfer.Walk) +
                                graph.BlockLength + StopPenalty(scale, before.StopsBetween(i, transfer.Alight) + after.StopsBetween(transfer.Board, j));
                            best = math.min(cost, best);
                        }
                    }
                }
                if (!float.IsPositiveInfinity(best)) costs.Add(k, best);
            }
            return costs;
        }

        private static void AssignTrips(List<Candidate> lines, NativeArray<RoutedTrip> trips, RoadGraph graph,
            NetworkScale scale, float detour, out int direct, out int transfers)
        {
            direct = 0;
            transfers = 0;
            var first = new Candidate[trips.Length];
            var second = new Candidate[trips.Length];
            var best = new float[trips.Length];
            for (int k = 0; k < best.Length; k++) best[k] = float.PositiveInfinity;
            foreach (Candidate line in lines)
            {
                for (int k = 0; k < trips.Length; k++)
                {
                    if (line.DirectCost[k] >= best[k]) continue;
                    best[k] = line.DirectCost[k];
                    first[k] = line;
                }
            }
            foreach (Candidate before in lines)
            foreach (Candidate after in lines)
            {
                if (before == after) continue;
                foreach (var itinerary in TransferCosts(before, after, trips, graph, scale, detour))
                {
                    int k = itinerary.Key;
                    if (itinerary.Value >= best[k]) continue;
                    best[k] = itinerary.Value;
                    first[k] = before;
                    second[k] = after;
                }
            }
            for (int k = 0; k < trips.Length; k++)
            {
                if (first[k] == null) continue;
                RoutedTrip trip = trips[k];
                first[k].Day += trip.Day;
                first[k].Night += trip.Night;
                if (second[k] == null) direct++;
                else
                {
                    second[k].Day += trip.Day;
                    second[k].Night += trip.Night;
                    transfers++;
                }
            }
        }

        // This path is intentionally independent of ranking. Input indices and stop
        // order are immutable. Each journey contributes once to each line it rides.
        internal static IEnumerable<int> SizeSelection(RoadGraph graph, PathSearch search, NativeArray<RoutedTrip> trips,
            NativeList<PlannedLine> lines, NativeList<RoadsideStop> sites, IReadOnlyList<int> ids,
            IReadOnlyDictionary<int, float[]> lengths, NetworkScale scale, float detour,
            float interval, float dwell, bool periods, JourneyCoverage coverage,
            float target, int observed, float unrouted, Baseline baseline = null, bool replace = false,
            SelectionImpact impact = null, System.Action<int> transferForecast = null)
        {
            var selected = new List<Candidate>(ids.Count);
            var stations = new Dictionary<RoadsideStop, Station>();
            var best = new float[trips.Length];
            var first = new Candidate[trips.Length];
            var second = new Candidate[trips.Length];
            float[] retained = replace ? baseline?.Retained : baseline?.All;
            var viaExisting = impact != null && retained != null ? new bool[trips.Length] : null;
            impact?.Begin(ids.Count, trips.Length, retained, replace ? baseline?.RetainedDirect : baseline?.Direct);
            for (int i = 0; i < best.Length; i++) best[i] = float.PositiveInfinity;
            foreach (int id in ids)
            {
                yield return id;
                using var path = new NativeList<int>(8, Allocator.Temp);
                using var nearby = new NativeList<int>(64, Allocator.Temp);
                var line = ModelLine(graph, search, lines[id], sites, scale, detour, stations, path, nearby,
                    out _, out _, lengths[id]);
                int i = selected.Count;
                selected.Add(line);
                if (line == null) continue;
                line.SelectionIndex = i;
                if (impact != null && baseline != null && baseline.Duplicate(lines[id], sites, replace, graph.BlockLength))
                {
                    impact.Duplicate[i] = true;
                    impact.Duplicated++;
                }
                PrepareTrips(line, trips, scale, detour);
                for (int k = 0; k < trips.Length; k++)
                {
                    if (impact != null && !float.IsPositiveInfinity(line.DirectCost[k]))
                    {
                        impact.Direct[k] = true;
                        impact.Include(k, i);
                    }
                    if (line.DirectCost[k] >= best[k]) continue;
                    best[k] = line.DirectCost[k];
                    first[k] = line;
                }
                line.DirectCost = null;
            }
            if (!scale.DirectOnly)
            for (int i = 0; i < selected.Count; i++)
            {
                Candidate a = selected[i];
                if (a == null) continue;
                for (int j = 0; j < selected.Count; j++)
                {
                    Candidate b = selected[j];
                    if (b == null || a == b) continue;
                    yield return -1;
                    foreach (var trip in TransferCosts(a, b, trips, graph, scale, detour))
                    {
                        impact?.Include(trip.Key, i, j);
                        if (trip.Value >= best[trip.Key]) continue;
                        best[trip.Key] = trip.Value;
                        first[trip.Key] = a;
                        second[trip.Key] = b;
                    }
                    a.TransferCosts.Clear();
                }
            }
            // Preserve the standalone preview. Existing buses can only affect the
            // comparative metrics and how demand is apportioned to the new lines.
            coverage.Begin(trips, target, observed, unrouted);
            coverage.Report(new[] { coverage.KeepLine(best) }, approved: false);
            if (retained != null)
            {
                for (int k = 0; k < trips.Length; k++)
                {
                    if (retained[k] > best[k] || float.IsPositiveInfinity(retained[k])) continue;
                    best[k] = retained[k];
                    first[k] = second[k] = null;
                }
                foreach (var prior in baseline.Lines)
                {
                    if (replace && prior.Removable) continue;
                    if (impact != null) impact.RetainedLines++;
                    if (scale.DirectOnly) continue;
                    for (int i = 0; i < selected.Count; i++)
                    {
                        Candidate next = selected[i];
                        if (next == null) continue;
                        yield return -1;
                        for (int direction = 0; direction < 2; direction++)
                        {
                            Candidate a = direction == 0 ? prior.Model : next;
                            Candidate b = direction == 0 ? next : prior.Model;
                            foreach (var trip in TransferCosts(a, b, trips, graph, scale, detour))
                            {
                                int k = trip.Key;
                                impact?.Include(k, i);
                                if (trip.Value >= best[k]) continue;
                                best[k] = trip.Value;
                                if (viaExisting != null) viaExisting[k] = true;
                                first[k] = next;
                                second[k] = null;
                            }
                            a.TransferCosts.Clear();
                        }
                    }
                }
            }
            if (scale.DirectOnly && transferForecast != null)
            {
                var network = selected.FindAll(candidate => candidate != null);
                int newCount = network.Count;
                if (baseline != null)
                    foreach (var prior in baseline.Lines)
                        if (!replace || !prior.Removable) network.Add(prior.Model);

                // Count sampled trips modeled to gain a single transfer option
                // involving a selected line, only when no direct service exists.
                // Keep this result separate from assignment, coverage and fleet sizing.
                var forecast = new HashSet<int>();
                NetworkScale forecastScale = scale;
                forecastScale.DirectOnly = false;
                for (int i = 0; i < network.Count; i++)
                {
                    int partners = i < newCount ? network.Count : newCount;
                    for (int j = 0; j < partners; j++)
                    {
                        if (i == j) continue;
                        yield return -1;
                        foreach (int trip in TransferCosts(network[i], network[j], trips, graph, forecastScale, detour).Keys)
                            if (float.IsPositiveInfinity(best[trip]) && trips[trip].Observed > 0) forecast.Add(trip);
                        network[i].TransferCosts.Clear();
                    }
                }
                int observedWithTransfer = 0;
                foreach (int trip in forecast) observedWithTransfer += trips[trip].Observed;
                transferForecast(observedWithTransfer);
            }
            impact?.Finish(trips, baseline?.All, unrouted, baseline?.Direct);
            for (int k = 0; k < trips.Length; k++)
            {
                if (first[k] == null) continue;
                var trip = trips[k];
                // Count observed journeys on the winning itinerary. A transfer uses each leg once.
                if (impact != null && trip.Observed > 0)
                {
                    int a = first[k].SelectionIndex;
                    impact.Assigned[a] += trip.Observed;
                    if (second[k] != null || viaExisting?[k] == true) impact.TransferTrips[a] += trip.Observed;
                    if (second[k] != null)
                    {
                        int b = second[k].SelectionIndex;
                        impact.Assigned[b] += trip.Observed;
                        impact.TransferTrips[b] += trip.Observed;
                    }
                }
                first[k].Day += trip.Day;
                first[k].Night += trip.Night;
                if (second[k] == null) continue;
                second[k].Day += trip.Day;
                second[k].Night += trip.Night;
            }
            SizeFleet(selected.FindAll(line => line != null), interval, dwell, periods);
            for (int i = 0; i < ids.Count; i++)
            {
                PlannedLine plan = lines[ids[i]];
                if (selected[i] != null) plan.CycleMeters = selected[i].Length;
                if (selected[i] == null || (selected[i].Day <= 0 && selected[i].Night <= 0))
                    plan.DayBuses = plan.NightBuses = FleetBudget.EstimateVehicles(plan, interval, dwell);
                else
                {
                    plan.DayBuses = selected[i].Line.DayBuses;
                    plan.NightBuses = selected[i].Line.NightBuses;
                }
                int limit = FleetBudget.DefaultLimit(plan.CycleMeters);
                plan.DayBuses = math.clamp(plan.DayBuses, 1, limit);
                plan.NightBuses = math.clamp(plan.NightBuses, 1, limit);
                lines[ids[i]] = plan;
            }
        }

        private static void SizeFleet(List<Candidate> lines, float interval, float dwell, bool periods)
        {
            float peak = 0f;
            foreach (Candidate line in lines)
                peak = math.max(peak, periods ? math.max(line.Day * 1.5f, line.Night * 3f) : line.Day + line.Night);
            foreach (Candidate line in lines)
            {
                float dayLoad = periods ? line.Day * 1.5f : line.Day + line.Night;
                line.Line.DayBuses = VehiclesForLoad(line.Line, dayLoad, peak, interval, dwell);
                line.Line.NightBuses = periods
                    ? VehiclesForLoad(line.Line, line.Night * 3f, peak, interval, dwell)
                    : line.Line.DayBuses;
                // Scale both periods together so a saturated daytime plan does not erase
                // the difference between peak and off-peak service.
                int largest = math.max(line.Line.DayBuses, line.Line.NightBuses);
                int limit = FleetBudget.DefaultLimit(line.Line.CycleMeters);
                if (largest > limit)
                {
                    line.Line.DayBuses = math.max(1, (int)math.round((float)line.Line.DayBuses * limit / largest));
                    line.Line.NightBuses = math.max(1, (int)math.round((float)line.Line.NightBuses * limit / largest));
                }
            }
        }

        private static int VehiclesForLoad(PlannedLine line, float load, float peak, float interval, float dwell)
        {
            float share = peak > 0f ? math.saturate(load / peak) : 0f;
            float headway = interval * (1.5f - math.sqrt(share));
            return math.max(1, (int)math.round(FleetBudget.CycleDuration(line, dwell) / math.max(1f, headway)));
        }
    }
}
