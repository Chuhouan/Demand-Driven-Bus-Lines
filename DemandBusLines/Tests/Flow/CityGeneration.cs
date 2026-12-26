using System.Text.Json;
using DemandBusLines;
using DemandBusLines.Demand;
using DemandBusLines.Diagnostics;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

internal static class CityGeneration
{
    private sealed record Parameters(float? Reach, float? Spacing, float? Transfer, float? Overlap, bool? Direct, int? Count);

    internal static void Run(string path, string output, string parameters = null)
    {
        using var input = File.OpenRead(path);
        ReplaySnapshot snapshot = ReplaySnapshot.Read(input, id => new Entity(id));
        var settings = snapshot.Candidates ?? throw new InvalidDataException("Missing planning settings");
        var graph = new RoadGraph(snapshot.Nodes.Length, snapshot.WalkNodes) { SynthesizeReplayStops = true };
        graph.LoadReplay(snapshot);
        OdMatrix demand = OdMatrix.Restore(snapshot.Pairs, snapshot.Scheduled, snapshot.Observed,
            snapshot.Recorded, snapshot.ObservedWeight);
        var inputSettings = parameters == null ? null : JsonSerializer.Deserialize<Parameters>(parameters);
        var options = new PlannerOptions
        {
            CoverageTarget = 50, MaxBackboneLines = settings.MaxBackbone, MaxFeederLines = settings.MaxFeeder,
            MaxExpressLines = settings.MaxExpress, MinStopsPerLine = settings.MinStops, MaxStopsPerLine = settings.MaxStops,
            FeederMinStops = settings.FeederMinStops, MaxDetourRatio = settings.Detour, MaxRouteOverlap = inputSettings?.Overlap ?? settings.Overlap,
            TimeOfDayFleet = settings.TimeOfDayFleet, AdaptiveReplaySpacing = true
        };
        NetworkScale scale = settings.Scale;
        if (inputSettings?.Reach is float reach) scale.Reach = reach * graph.BlockLength;
        if (inputSettings?.Spacing is float spacing) scale.StopSpacing = spacing * graph.BlockLength;
        if (inputSettings?.Transfer is float transfer) scale.TransferWalk = transfer * graph.BlockLength;
        scale.TransferWalk = Math.Min(scale.TransferWalk, scale.Reach);
        scale.DirectOnly = inputSettings?.Direct ?? scale.DirectOnly;
        scale.ChainBudget = 20f * graph.BlockLength;
        var hubs = new HashSet<int>(settings.Hubs);
        using var search = new PathSearch(graph.NodeCount);
        using var corridors = new CorridorMap();
        corridors.Begin(graph, search, demand, scale.Reach, snapshot.ObservedShare);
        while (!corridors.Step(graph, search)) { }
        if (inputSettings?.Reach == null && (corridors.RoutedObserved != snapshot.RoutableObserved || corridors.Trips.Length != snapshot.RoutablePairs))
            throw new InvalidDataException("Reconstructed demand differs from the capture");

        using var planner = new NetworkPlanner();
        using var feeder = new FeederPlanner();
        var registry = new StopRegistry();
        planner.Build(graph, corridors, options, scale, registry, search, hubs);
        planner.AddDemandRoutes(graph, corridors, options, scale, registry, search, hubs);
        feeder.Build(graph, corridors, search, options, scale, registry, planner.Stops, hubs);
        using var lines = new NativeList<PlannedLine>(128, Allocator.Temp);
        using var sites = new NativeList<RoadsideStop>(1024, Allocator.Temp);
        var coverage = new JourneyCoverage();
        var alternatives = new List<PlannedLine>();
        int passes = 0;
        for (;;)
        {
            lines.Clear();
            sites.Clear();
            Append(planner.Lines, planner.Stops);
            Append(feeder.Lines, feeder.Stops);
            Console.WriteLine($"Generation pass {passes + 1}: {lines.Length} candidates before screening.");
            NetworkDesign.Select(graph, search, corridors.Trips, lines, sites, options, scale, settings.Interval,
                settings.Dwell, hubs, coverage, corridors.ObservedTotal, corridors.UnroutedWeight, alternatives);
            if (coverage.Planned.Complete || ++passes >= 3) break;
            int before = planner.Lines.Length;
            planner.AddDemandRoutes(graph, corridors, options, scale, registry, search, hubs, coverage.PlannedServed);
            if (planner.Lines.Length == before) break;
        }

        using var routeLinks = new NativeList<int>(512, Allocator.Temp);
        var measurements = new List<(int Index, float[] Lengths)>();
        var geometry = new Dictionary<int, object>();
        MeasureFrom(0);
        int firstReserve = int.MaxValue;
        var primary = new JourneyCoverage();
        var primaryResult = NetworkDesign.MeasureVerified(graph, search, corridors.Trips, lines, sites, measurements,
            scale, options.MaxDetourRatio, primary, settings.Interval, settings.Dwell, options.TimeOfDayFleet,
            0, out List<int> primaryOrder, options.CoverageTarget, corridors.ObservedTotal, corridors.UnroutedWeight, preview: true);
        if (primaryResult.Unserved > 0)
        {
            int before = planner.Lines.Length;
            planner.AddDemandRoutes(graph, corridors, options, scale, registry, search, hubs, primary.PlannedServed,
                auditCandidateLimit: Math.Max(8, options.MaxBackboneLines * 2));
            var extraLines = planner.Lines;
            var extraStops = planner.Stops;
            for (int i = before; i < extraLines.Length; i++)
            {
                PlannedLine line = extraLines[i];
                int offset = sites.Length;
                for (int call = 0; call < line.StopCount; call++) sites.Add(extraStops[line.FirstStop + call]);
                line.FirstStop = offset;
                line.ServiceGroup = -i - 1;
                alternatives.Add(line);
            }
            var shortlist = NetworkDesign.ShortlistReserves(graph, search, corridors.Trips, lines, sites,
                measurements, primaryOrder.ToHashSet(), alternatives, sites, scale, options, Math.Max(8, options.MaxBackboneLines));
            if (shortlist.Count > 0)
            {
                firstReserve = lines.Length;
                foreach (PlannedLine line in shortlist) lines.Add(line);
                MeasureFrom(firstReserve);
            }
            Console.WriteLine($"Modeled reserve checks: {shortlist.Count} shortlisted for underserved demand.");
        }
        if (measurements.Count == 0) throw new InvalidOperationException("No candidate passed model routing");
        var scenarios = new List<object>();
        List<int> previous = new();
        using var routedTrips = corridors.Trips;
        foreach (int count in (inputSettings?.Count is int countLimit ? new[] { countLimit } : new[] { 10, 20, 30, 64 }))
        {
            var scenarioCoverage = new JourneyCoverage();
            JourneyCoverage.Result result = NetworkDesign.MeasureVerified(graph, search, routedTrips, lines, sites,
                measurements, scale, options.MaxDetourRatio, scenarioCoverage, settings.Interval, settings.Dwell,
                options.TimeOfDayFleet, count == 0 ? int.MaxValue : count, out List<int> selected, options.CoverageTarget,
                corridors.ObservedTotal, corridors.UnroutedWeight, firstReserve, maxOverlap: options.MaxRouteOverlap, preview: true);
            if (!selected.Take(previous.Count).SequenceEqual(previous))
                throw new InvalidOperationException("Manual route limit changed the ordering");
            previous = selected;
            var lookup = measurements.ToDictionary(x=>x.Index,x=>x.Lengths);
            var measured = new JourneyCoverage();
            var stopOrder=selected.Select(i=>(lines[i].FirstStop,lines[i].StopCount)).ToArray();
            foreach(var step in NetworkDesign.SizeSelection(graph, search, routedTrips, lines, sites, selected, lookup, scale, options.MaxDetourRatio, settings.Interval, settings.Dwell, options.TimeOfDayFleet, measured, options.CoverageTarget, corridors.ObservedTotal, corridors.UnroutedWeight)){}
            if(!stopOrder.SequenceEqual(selected.Select(i=>(lines[i].FirstStop,lines[i].StopCount))) || measured.Planned.ObservedServed!=result.ObservedServed || selected.Any(i=>lines[i].DayBuses<=0||lines[i].NightBuses<=0))throw new Exception("Fleet or coverage regression");
            Console.WriteLine($"PASS exact selection equality, positive targets, served={measured.Planned.ObservedServed}");
            foreach (int id in selected)
            {
                var plan = lines[id];
                int limit = FleetBudget.DefaultLimit(plan.CycleMeters);
                if (!(plan.CycleMeters > 0) || plan.DayBuses < 1 || plan.NightBuses < 1 ||
                    plan.DayBuses > limit || plan.NightBuses > limit)
                    throw new InvalidDataException($"Bad fleet for {id}: {plan.CycleMeters} m {plan.DayBuses}/{plan.NightBuses} vs {limit}");
            }
            if (selected.Count > 0)
                Console.WriteLine($"PASS replay limits for {selected.Count} routes, largest target {selected.Max(i=>Math.Max(lines[i].DayBuses,lines[i].NightBuses))}");
            var zeroFleet = selected.Where(i=>lines[i].DayBuses<=0 || lines[i].NightBuses<=0).ToList();
            Console.WriteLine($"PREVIEW {selected.Count}: {selected.Count(i=>i>=firstReserve)} reserves, {zeroFleet.Count} with missing day or night fleet. Slots: {string.Join(",",zeroFleet)}.");
            if (zeroFleet.Any()) {
                var example=lines[zeroFleet.First()];
                Console.WriteLine($"First missing target: stops={example.StopCount}, duration={example.RunningDuration}, day={example.DayBuses}, night={example.NightBuses}, saved day={ServiceProfile.Decode(ServiceProfile.Encode(example),false)}");
            }
            Console.WriteLine($"LIMIT {count}: {selected.Count} lines; {result.ObservedServed}/{result.Observed} trips ({result.ObservedPercent:F2}%); weighted {result.Percent:F2}%; {result.Total-result.Unserved}/{result.Total} routable OD pairs.");
            var picked = measurements.Where(m=>selected.Contains(m.Index)).ToList();
            var initialFleet = selected.ToDictionary(i=>i,i=>lines[i]);
            var oldDay = selected.Sum(i=>ServiceProfile.Decode(ServiceProfile.Encode(lines[i]),false));
            var oldNight = selected.Sum(i=>ServiceProfile.Decode(ServiceProfile.Encode(lines[i]),true));
            Console.WriteLine($"Both unset: {selected.Count(i=>lines[i].DayBuses==0 && lines[i].NightBuses==0)}. Encoded day/night {oldDay}/{oldNight}, UI sum {selected.Sum(i=>lines[i].DayBuses)}/{selected.Sum(i=>lines[i].NightBuses)}");
            NetworkDesign.MeasureVerified(graph, search, routedTrips, lines, sites,
                picked, scale, options.MaxDetourRatio, new JourneyCoverage(), settings.Interval, settings.Dwell,
                options.TimeOfDayFleet, selected.Count, out var exact, options.CoverageTarget,
                corridors.ObservedTotal, corridors.UnroutedWeight, firstReserve, maxOverlap: options.MaxRouteOverlap, playerSelected:true);
            if(!selected.ToHashSet().SetEquals(exact)||exact.Count!=selected.Count||exact.Any(i=>initialFleet[i].FirstStop!=lines[i].FirstStop||initialFleet[i].StopCount!=lines[i].StopCount))throw new Exception("Assignment changed selection");
            Console.WriteLine($"Control: {exact.Count} same line IDs and stop slices, {exact.Count(i=>lines[i].DayBuses==0 || lines[i].NightBuses==0)} missing fleet, day/night {exact.Sum(i=>lines[i].DayBuses)}/{exact.Sum(i=>lines[i].NightBuses)}.");
            if (selected.Count == 0) continue;
            int[] shortList = selected.Take(4).Reverse().ToArray();
            foreach(int[] selection in new[]{shortList, new[]{selected.Last()},Array.Empty<int>()}) {
                var m=new JourneyCoverage();
                foreach(var step in NetworkDesign.SizeSelection(graph, search, routedTrips, lines, sites, selection, lookup, scale, options.MaxDetourRatio, settings.Interval, settings.Dwell, options.TimeOfDayFleet, m, options.CoverageTarget, corridors.ObservedTotal, corridors.UnroutedWeight)){}
                if(selection.Length==0 && m.Planned.ObservedServed!=0 || m.Planned.ObservedServed>result.ObservedServed)throw new Exception("Stale selection metric");
                Console.WriteLine($"PASS subset {selection.Length}: {m.Planned.ObservedServed} recorded trips served");
            }
            var origins = new Dictionary<int, (int Served, int Missed)>();
            for (int i = 0; i < routedTrips.Length; i++)
            {
                RoutedTrip trip = routedTrips[i];
                if (trip.Observed <= 0) continue;
                var counts = origins.GetValueOrDefault(trip.From);
                if (scenarioCoverage.PlannedServed[i]) counts.Served += trip.Observed;
                else counts.Missed += trip.Observed;
                origins[trip.From] = counts;
            }
            var gaps = origins.Where(entry => entry.Value.Missed > 0)
                .Select(entry => new { point = Position(graph.NodePosition(entry.Key)), trips = entry.Value.Missed });
            var demandOrigins = origins.Select(entry =>
            {
                var point = Position(graph.NodePosition(entry.Key));
                return new[] { point[0], point[1], entry.Value.Served, entry.Value.Missed };
            });
            if (origins.Values.Sum(value => value.Served) != result.ObservedServed ||
                origins.Values.Sum(value => value.Missed) != corridors.RoutedObserved - result.ObservedServed)
                throw new InvalidOperationException("Mapped demand points do not reconcile with coverage");
            scenarios.Add(new { count, selected, gaps, demand = demandOrigins, covered = result.ObservedServed, recorded = result.Observed,
                observed = Math.Round(result.ObservedPercent, 2), weighted = Math.Round(result.Percent, 2),
                coveredPairs = result.Total-result.Unserved, routablePairs = result.Total });
        }
        var roads = snapshot.Drives.Where((link, index) => index % 2 == 0)
            .Select(link => new { a = Position(graph.NodePosition(link.From)), b = Position(graph.NodePosition(link.To)),
                highway = link.Highway });
        Directory.CreateDirectory(output);
        File.WriteAllText(Path.Combine(output, "routes.json"), JsonSerializer.Serialize(new { roads,
            scenarios, lines = geometry.Values, source = Path.GetFileName(path) }));

        for(int batch=1;batch<=2;batch++) {
            int old=planner.Lines.Length, oldFeed=feeder.Lines.Length;
            planner.ContinueBackbone(graph,corridors,options,scale,registry,search,hubs);
            feeder.ContinueFeeders(graph,corridors,search,options,scale,registry,hubs);
            int main = planner.Lines.Length-old;
            planner.AddDemandRoutes(graph,corridors,options,scale,registry,search,hubs,
                auditCandidateLimit:Math.Max(8, options.MaxBackboneLines), expand:true);
            if(planner.Lines.Length==old && feeder.Lines.Length==oldFeed){ Console.WriteLine("No further candidates.");break;}
            Console.WriteLine($"PASS expansion {batch} generated candidates: {main} backbone, {feeder.Lines.Length-oldFeed} feeder, {planner.Lines.Length-old-main} OD.");
        }

        void MeasureFrom(int first)
        {
            for (int index = first; index < lines.Length; index++)
            {
                PlannedLine line = lines[index];
                var stops = Enumerable.Range(line.FirstStop, line.StopCount).Select(i => sites[i]).ToArray();
                var legs = new float[stops.Length];
                var points = new List<float[]>();
                int connectedLegs = 0;
                for (int i = 0; i < stops.Length; i++)
                {
                    RoadsideStop start = stops[i], end = stops[(i + 1) % stops.Length];
                    if (!search.DriveBetweenStops(graph, start, end, routeLinks, out legs[i], out _)) break;
                    points.Add(Position(start.Position));
                    for (int link = 0; link + 1 < routeLinks.Length; link++)
                        points.Add(Position(graph.NodePosition(graph.Link(routeLinks[link]).To)));
                    points.Add(Position(end.Position));
                    connectedLegs++;
                }
                if (connectedLegs != stops.Length) continue;
                measurements.Add((index, legs));
                geometry[index] = new { id = index, stops = stops.Select(stop => Position(stop.Position)),
                    points, span = Math.Round(stops.Max(a => stops.Max(b => math.distance(a.Position, b.Position))) / graph.BlockLength, 1),
                    loop = Math.Round(legs.Sum() / graph.BlockLength, 1), trunk = line.Connector, feeder = line.Feeder, express = line.Express };
            }
        }

        void Append(NativeArray<PlannedLine> sourceLines, NativeArray<RoadsideStop> sourceStops)
        {
            int offset = sites.Length;
            for (int i = 0; i < sourceStops.Length; i++) sites.Add(sourceStops[i]);
            for (int i = 0; i < sourceLines.Length; i++)
            {
                PlannedLine line = sourceLines[i];
                line.FirstStop += offset;
                lines.Add(line);
            }
        }
    }

    private static float[] Position(float3 p) => new[] { MathF.Round(p.X, 1), MathF.Round(p.Z, 1) };
}

