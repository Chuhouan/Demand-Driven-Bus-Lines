using System.Diagnostics;
using DemandBusLines.Demand;
using DemandBusLines.Diagnostics;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

internal static class BaselineFixture
{
    public static void Run()
    {
        // Two adjacent loops. Only the interchange at 2 connects either half to
        // the other. Observed counts deliberately differ from demand weights.
        var graph = new RoadGraph(5, 5);
        for (int i = 0; i < 4; i++) graph.Add(i, i + 1, 100);
        var scale = new NetworkScale { Reach = 25, StopSpacing = 100, TransferWalk = 25 };
        using var search = new PathSearch(5);
        using var trips = new NativeArray<RoutedTrip>(new[] {
            new RoutedTrip { From = 0, To = 2, Day = 60, DirectLength = 200, Observed = 130 },
            new RoutedTrip { From = 2, To = 4, Day = 5, DirectLength = 200, Observed = 5 },
            new RoutedTrip { From = 0, To = 4, Day = 15, DirectLength = 400, Observed = 20 },
            new RoutedTrip { From = 4, To = 0, Night = 10, DirectLength = 400, Observed = 10 }
        });
        using var sites = new NativeList<RoadsideStop>(6, Allocator.Temp);
        using var lines = new NativeList<PlannedLine>(2, Allocator.Temp);
        var lengths = new Dictionary<int, float[]>();
        for (int i = 0; i < 2; i++)
        {
            lines.Add(new PlannedLine { FirstStop = sites.Length, StopCount = 3, RunningDuration = 160 });
            for (int j = 0; j < 3; j++) sites.Add(graph.Station(i * 2 + j));
            lengths[i] = new[] { 100f, 100f, 200f };
        }
        var baseline = new NetworkDesign.Baseline();
        var standalone = new JourneyCoverage();
        void Prepare()
        {
            foreach (var _ in NetworkDesign.PrepareBaseline(baseline, graph, search, trips, scale, 1.7f)) { }
        }
        NetworkDesign.SelectionImpact EvaluateSelection(bool replace, int[] picked, Action<int> forecast = null)
        {
            var result = new NetworkDesign.SelectionImpact();
            foreach (var _ in NetworkDesign.SizeSelection(graph, search, trips, lines, sites, picked, lengths,
                scale, 1.7f, 100f, 5f, true, standalone, 50f, 175, 10f, baseline, replace, result, forecast)) { }
            if (result.Before + result.Gained - result.Lost != result.After)
                throw new Exception("Appended and lost trips do not reconcile.");
            return result;
        }
        NetworkDesign.SelectionImpact Evaluate(bool replace, params int[] picked) => EvaluateSelection(replace, picked);
        void Expect(bool condition, string description)
        {
            if (!condition) throw new Exception(description);
            Console.WriteLine("PASS " + description);
        }
        Prepare();
        var empty = Evaluate(false, 0, 1);
        Expect(empty.Before == 0 && empty.Gained == 165 && empty.AfterPercent == 90 &&
            empty.Unique.SequenceEqual(new[] { 160, 35 }) && empty.Weighted.SequenceEqual(new[] { 85f, 30f }),
            "an empty city gets reconciled totals and loss of either transfer partner, including unrouted demand");

        var a = new[] { sites[1], sites[2], sites[0] };
        baseline.Routes.Add((a, new[] { 100f, 200f, 100f }, true));
        Prepare();
        var append = Evaluate(false, 1);
        Expect(append.Before == 130 && append.Gained == 35 && append.After == 165 &&
            append.RetainedLines == 1 && append.Unique[0] == 35 && standalone.Planned.ObservedServed == 5,
            "combined coverage counts new-to-old and old-to-new transfers while standalone stays separate");
        Expect(append.Assigned[0] == 35 && append.TransferTrips[0] == 30,
            "the proposed leg has five direct trips and thirty transfers to or from retained lines");
        var both = Evaluate(true, 0, 1);
        Expect(both.Assigned[0] == 160 && both.Assigned[1] == 35 &&
            both.TransferTrips[0] == 30 && both.TransferTrips[1] == 30,
            "a transfer counts once on each proposed leg and direct trips stay on their own line");
        var replace = Evaluate(true, 1);
        Expect(replace.Gained == 5 && replace.Lost == 130 && replace.After == 5 && replace.RetainedLines == 0,
            "replacement removes generated lines from the future network, not from the before count");
        var duplicate = Evaluate(false, 0, 1);
        Expect(duplicate.Duplicated == 1 && duplicate.Duplicate[0] && duplicate.Unique[0] == 0 &&
            duplicate.Unique[1] == 35 && !Evaluate(true, 0).Duplicate[0],
            "a rotated station sequence duplicates retained service and does not artificially raise incremental coverage");
        var measurements = new[] { (0, lengths[0]), (1, lengths[1]) };
        NetworkDesign.MeasureVerified(graph, search, trips, lines, sites, measurements, scale, 1.7f,
            standalone, 100, 5, false, 1, out var ordered, preview: true, baseline: baseline);
        Expect(ordered.SequenceEqual(new[] { 1 }), "append ranking prioritizes the unserved branch over the busiest existing line");
        scale.DirectOnly = true;
        Prepare();
        var direct = Evaluate(false, 1);
        Expect(direct.After == 135 && direct.Gained == 5, "direct-only analysis excludes both interchange directions");
        List<int> recommended = null;
        foreach (var _ in NetworkDesign.MeasureVerifiedSteps(graph, search, trips, lines, sites, measurements,
            scale, 1.7f, new JourneyCoverage(), 100, 5, false, 5, (_, ids) => recommended = ids,
            preview: true, baseline: baseline, directGapsOnly: true)) { }
        Expect(recommended.SequenceEqual(new[] { 1 }),
            "automatic recommendations exclude the covered loop and stop before filling unused slots");
        var initialFleet = (lines[1].DayBuses, lines[1].NightBuses);
        int? forecast = null;
        var directWithForecast = EvaluateSelection(false, new[] { 1 }, count => forecast = count);
        Expect(forecast == 30 && directWithForecast.After == direct.After && directWithForecast.Gained == direct.Gained &&
            directWithForecast.TransferTrips[0] == 0 && initialFleet == (lines[1].DayBuses, lines[1].NightBuses),
            "transfer forecast is separate from coverage, addition benefit and initial fleet");
        EvaluateSelection(true, new[] { 1 }, count => forecast = count);
        Expect(forecast == 0, "transfer forecast excludes existing lines removed by replacement");
        baseline.Routes.Add((new[] { sites[3], sites[4], sites[5] }, lengths[1], false));
        Prepare();
        foreach (var _ in NetworkDesign.MeasureVerifiedSteps(graph, search, trips, lines, sites, measurements,
            scale, 1.7f, new JourneyCoverage(), 100, 5, false, 5, (_, ids) => recommended = ids,
            preview: true, baseline: baseline, directGapsOnly: true)) { }
        Expect(recommended.Count == 0, "automatic recommendations leave interchange-only gaps without a direct candidate");
        scale.DirectOnly = false;
        Prepare();
        var protectedOnly = Evaluate(true);
        Expect(protectedOnly.Before == 165 && protectedOnly.After == 5 && protectedOnly.Lost == 160 &&
            protectedOnly.RetainedLines == 1 && protectedOnly.Gained == 0,
            "manual and protected lines survive replacement and loss of old-to-old transfers is reported");
        Expect(Evaluate(true, 0).After == 165 && lines[0].FirstStop == 0 && lines[1].FirstStop == 3,
            "new service can reconnect to protected lines without changing selected stop order");

        baseline.Routes.Clear();
        baseline.Routes.Add((new[] { sites[0], sites[2], sites[5] }, new[] { 200f, 200f, 400f }, true));
        Prepare();
        var downgraded = Evaluate(true, 0, 1);
        Expect(downgraded.Gained == 0 && downgraded.Lost == 0 && downgraded.NowTransfer == 30 &&
            downgraded.NowDirect == 0 && Evaluate(false, 0, 1).NowTransfer == 0,
            "direct-to-transfer changes stay visible even if net coverage does not change");

        graph.AccessDetails = new[] { default, new StreetAccess(0, 15, AccessKind.Frontage),
            new StreetAccess(0, 45, AccessKind.Frontage), new StreetAccess(2, 10, AccessKind.Frontage),
            new StreetAccess(2, 40, AccessKind.Frontage), new StreetAccess(0, 15, AccessKind.Frontage) };
        var od = new OdMatrix();
        JourneyEndpoint At(int index) => new JourneyEndpoint { Building = new Entity(index), Position = new float3(index, 0, 0) };
        for (int i = 0; i < 5; i++) od.Add(At(1), At(3), false, true);
        od.Add(At(5), At(3), false, true);
        od.Add(At(2), At(3), false, true);
        od.Add(At(1), At(4), false, true);
        scale.Reach = 50;
        using var mapped = new CorridorMap();
        mapped.Begin(graph, search, od, scale.Reach);
        while (!mapped.Step(graph, search)) { }
        Expect(mapped.Trips.Length == 1 && mapped.SelectionTrips.Length == 3,
            "one road search can retain different home and destination walks and merge identical distances");
        var stopSites = sites;
        var departure = sites[0];
        var arrival = sites[2];
        departure.RoadFraction = arrival.RoadFraction = 0.2f;
        stopSites[0] = departure;
        stopSites[2] = arrival;
        foreach (var _ in NetworkDesign.SizeSelection(graph, search, mapped.SelectionTrips, lines, sites,
            new[] { 0 }, lengths, scale, 1.7f, 100f, 5f, true, standalone, 50, 8, 0)) { }
        var heat = mapped.MapOrigins(standalone.PlannedServed);
        Expect(standalone.Planned.ObservedServed == 6 && heat[At(1).Position] == (5, 1) &&
            heat[At(2).Position] == (0, 1) && heat[At(5).Position] == (1, 0) &&
            mapped.TripsForMask(standalone.PlannedServed).Length == 3,
            "a distant origin and a distant destination stay unserved despite their road pair's accessible mean");
        var rank = mapped.RankingCosts(new[] { 10f, float.PositiveInfinity, 10f });
        Expect(rank.Length == 1 && float.IsPositiveInfinity(rank[0]),
            "partially served road pairs remain available for append recommendations");

        var loop = new RoadGraph(12, 12);
        using var outbound = new NativeList<int>(6, Allocator.Temp);
        using var inbound = new NativeList<int>(6, Allocator.Temp);
        var flows = new OdMatrix();
        for (int i = 0; i < 12; i++)
        {
            loop.Add(i, (i + 1) % 12, 100);
            (i < 6 ? outbound : inbound).Add(i);
            flows.Add(new JourneyEndpoint { Building = new Entity(i + 1), Position = loop.NodePosition(i) },
                new JourneyEndpoint { Building = new Entity((i + 1) % 12 + 1), Position = loop.NodePosition((i + 1) % 12) },
                false, true);
        }
        mapped.Begin(loop, search, flows, scale.Reach);
        while (!mapped.Step(loop, search)) { }
        var options = new DemandBusLines.PlannerOptions { MaxStopsPerLine = 7 };
        var registry = new StopRegistry();
        using var stops = new NativeList<RoadsideStop>(12, Allocator.Temp);
        StopPlacement.Append(outbound, loop, search, options, scale, registry, stops, 0, new(), mapped);
        StopPlacement.Append(inbound, loop, search, options, scale, registry, stops, 0, new(), mapped);
        Expect(stops.Length == 7, "an odd stop limit is available across the outbound and return legs");
        stops.Clear();
        stops.Add(loop.Station(11));
        StopPlacement.Append(outbound, loop, search, options, scale, registry, stops, 0, new(), mapped, lineStart: 0);
        int split = stops.Length;
        stops.Add(loop.Station(5));
        StopPlacement.Append(inbound, loop, search, options, scale, registry, stops, split, new(), mapped, lineStart: 0);
        Expect(stops.Length == 7, "both fixed shuttle terminals count toward the same stop limit");
    }

    // Diagnostic only. Uses a deterministic subset of the saved proposals for a
    // repeatable comparison of identical lines, not a prediction for an active save.
    internal static void Profile(string path)
    {
        using var stream = File.OpenRead(path);
        var snapshot = ReplaySnapshot.Read(stream, id => new Entity(id));
        var selection = snapshot.Candidates ?? throw new InvalidDataException("No recorded candidates");
        var graph = new RoadGraph(snapshot.Nodes.Length, snapshot.WalkNodes);
        graph.LoadReplay(snapshot);
        using var search = new PathSearch(graph.NodeCount);
        var od = OdMatrix.Restore(snapshot.Pairs, snapshot.Scheduled, snapshot.Observed,
            snapshot.Recorded, snapshot.ObservedWeight);
        using var map = new CorridorMap();
        map.Begin(graph, search, od, snapshot.Reach, snapshot.ObservedShare);
        while (!map.Step(graph, search)) { }
        using var sites = new NativeList<RoadsideStop>(selection.Sites.Length, Allocator.Temp);
        using var lines = new NativeList<PlannedLine>(40, Allocator.Temp);
        using var leg = new NativeList<int>(32, Allocator.Temp);
        foreach (var site in selection.Sites)
            sites.Add(new RoadsideStop { Road = site.Road, TravelLink = site.Link, RoadFraction = site.Fraction,
                Position = site.Position, Outward = site.Outward });
        var lengths = new Dictionary<int, float[]>();
        var old = new NetworkDesign.Baseline();
        foreach (var line in selection.Lines)
        {
            if (old.Routes.Count >= 10 && lines.Length >= 20) break;
            var calls = sites.Items.GetRange(line.FirstStop, line.StopCount).ToArray();
            float[] legs = new float[calls.Length];
            bool complete = true;
            for (int j = 0; j < calls.Length; j++)
                if (!search.DriveBetweenStops(graph, calls[j], calls[(j + 1) % calls.Length], leg, out legs[j], out _))
                { complete = false; break; }
            if (!complete) continue;
            if (old.Routes.Count < 10) old.Routes.Add((calls, legs, true));
            else { lengths[lines.Length] = legs; lines.Add(line); }
        }
        var ids = Enumerable.Range(0, lines.Length).ToArray();
        if (ids.Length == 0) throw new InvalidDataException("Too few usable candidate routes");
        void Measure(string label, NativeArray<RoutedTrip> rows)
        {
            var impact = new NetworkDesign.SelectionImpact();
            var coverage = new JourneyCoverage();
            var watch = Stopwatch.StartNew();
            foreach (var _ in NetworkDesign.PrepareBaseline(old, graph, search, rows, selection.Scale, selection.Detour)) { }
            long baseline = watch.ElapsedMilliseconds;
            long allocated = GC.GetAllocatedBytesForCurrentThread();
            watch.Restart();
            foreach (var _ in NetworkDesign.SizeSelection(graph, search, rows, lines, sites, ids, lengths, selection.Scale,
                selection.Detour, selection.Interval, selection.Dwell, true, coverage, 50, map.ObservedTotal,
                map.UnroutedWeight, old, false, impact)) { }
            watch.Stop();
            long delta = GC.GetAllocatedBytesForCurrentThread() - allocated;
            var origins = map.MapOrigins(impact.Served);
            if (origins.Values.Sum(item => item.Served) != impact.After ||
                impact.Before + impact.Gained - impact.Lost != impact.After)
                throw new InvalidDataException("Coverage and origin map differ.");
            Console.WriteLine($"PROFILE {label} rows={rows.Length}, prior={old.Lines.Count}, new={ids.Length}, baseline={baseline}ms, selection={watch.ElapsedMilliseconds}ms, managed allocations={delta / 1048576d:F2}MiB, before={impact.Before}, after={impact.After}, gained={impact.Gained}, lost={impact.Lost}");
        }
        Measure("warmup", map.Trips);
        Measure("precise", map.SelectionTrips);
        Measure("grouped", map.Trips);
        Measure("precise", map.SelectionTrips);
    }
}
