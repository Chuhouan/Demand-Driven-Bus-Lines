using DemandBusLines;
using DemandBusLines.Demand;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Entities;
using Unity.Mathematics;

internal static class JourneyDemandFixture
{
    internal static void Run()
    {
        using (var crossTownSearch = new PathSearch(8))
        using (var drive = new Unity.Collections.NativeList<int>(8, Unity.Collections.Allocator.Temp))
        {
            var crossTown = new RoadGraph(5, 5);
            crossTown.Add(0, 1, 120);
            crossTown.Add(1, 2, 120);
            crossTown.Add(0, 2, 200, highway: true);
            crossTown.Add(2, 3, 120, twoWay: false, highway: true);
            crossTown.Add(3, 4, 120);
            if (!crossTownSearch.Find(crossTown, 0, 2, drive) ||
                Enumerable.Range(0, drive.Length).Any(i => crossTown.Link(drive[i]).Highway))
                throw new InvalidOperationException("A comparable local route should win over a highway shortcut.");
            if (!crossTownSearch.Find(crossTown, 0, 4, drive) ||
                !Enumerable.Range(0, drive.Length).Any(i => crossTown.Link(drive[i]).Highway) ||
                crossTownSearch.Find(crossTown, 4, 0, drive))
                throw new InvalidOperationException("A necessary highway connection is usable only in its legal direction.");
            Console.WriteLine("PASS a local route wins over a highway shortcut and a necessary one-way connection is usable");
        }

        var origin = new JourneyEndpoint { Building = new Entity(1) };
        var destination = new JourneyEndpoint { Building = new Entity(2) };
        var another = new JourneyEndpoint { Building = new Entity(3) };
        var citizen = new Entity(77);
        var history = new JourneyHistory();
        history.Begin(0);
        history.Observe(citizen, origin, destination, purpose: 5, night: false);
        history.Observe(citizen, origin, destination, purpose: 5, night: false);
        history.End();
        const uint interval = JourneyHistory.SampleInterval;
        if (history.Begin(interval - 1)) throw new InvalidOperationException("A scan started before its interval.");
        history.Begin(interval);
        history.Observe(citizen, origin, destination, purpose: 5, night: false);
        history.Observe(new Entity(78), origin, destination, purpose: 5, night: false);
        history.End();
        history.Begin(2 * interval);
        history.End();
        history.Begin(3 * interval);
        history.Observe(citizen, origin, destination, purpose: 5, night: false);
        history.Observe(citizen, destination, another, purpose: 1, night: true);
        history.End();
        if (history.ScanCount != 4 || history.Count != 3 ||
            Math.Abs(history.ObservedMinutes - 3 * interval / GameUnits.TicksPerMinute) > 0.01f)
            throw new InvalidOperationException("A brief gap must not duplicate a trip, and scan time must follow the simulation clock.");
        var journeys = new OdMatrix();
        history.AddTo(journeys, 3 * interval);
        if (journeys.Observed != 3 || journeys.PairCount != 2 || journeys.Pairs.Single(pair =>
                pair.Destination.Building == another.Building).ObservedNight != 1)
            throw new InvalidOperationException("The same ongoing trip must be counted once, and a changed building pair is a new journey.");
        journeys.Clear();
        history.AddTo(journeys, 3 * interval, purpose => purpose == 5 ? 2f : 0f);
        if (journeys.Recorded != 3 || journeys.Observed != 2 || journeys.PairCount != 1 ||
            journeys.ObservedWeight != 4f)
            throw new InvalidOperationException("New planning preferences must reweight existing history without changing raw recording counts.");
        Console.WriteLine("PASS purpose preferences reweight stored trips and leave excluded trips in the raw count");
        journeys.Clear();
        history.AddTo(journeys, GameUnits.TicksPerDay + 3 * interval);
        if (journeys.Observed != 0 || history.ScanCount != 0 || history.ObservedMinutes != 0f)
            throw new InvalidOperationException("Old requests and scan times must expire.");
        history.Clear();
        if (!history.Begin(0) || history.Count != 0 || history.ScanCount != 1)
            throw new InvalidOperationException("A new city must start its own observation window.");
        history.End();
        Console.WriteLine("PASS short sampling interval, transient-trip deduplication and a save-local observation clock");
        Console.WriteLine("PASS repeats are deduplicated, new destinations and travel periods counted, and old requests expire");

        using var search = new PathSearch(1);
        var options = new PlannerOptions { MaxBackboneLines = 2 };
        var scale = new NetworkScale { Reach = 150, StopSpacing = 150, ChainBudget = 2200 };
        for (int layout = 0; layout < 2; layout++)
        {
            bool bend = layout == 1;
            int center = bend ? 16 : 14;
            float3 shift = bend ? new float3(1730, 12, -2580) : new float3(-3100, 0, 2050);
            var graph = new RoadGraph(22, 22, shift: shift);
            if (bend)
                for (int node = 0; node < 22; node++)
                    graph.SetNodePosition(node, shift + new float3(Math.Min(node, 10) * 100, 0, Math.Max(0, node - 10) * 100));
            for (int i = 0; i < 21; i++)
            {
                if (bend && i == 17) continue;
                graph.Add(i, i + 1, 100);
                graph.AddWalk(i, i + 1, 100);
            }
            var od = new OdMatrix();
            for (int from = 0; from <= 12; from += 2)
            {
                Add(od, graph, from, center, from == 0 ? 70 : 10, observed: true);
                Add(od, graph, center, from, 8, observed: true);
            }
            Add(od, graph, 18, 21, 12, observed: false);
            using var corridors = new CorridorMap();
            corridors.Begin(graph, search, od, scale.Reach);
            while (!corridors.Step(graph, search)) { }
            using var planner = new NetworkPlanner();
            planner.AddDemandRoutes(graph, corridors, options, scale, new StopRegistry(), search, new HashSet<int>());
            using var sliced = new NetworkPlanner();
            using (var steps = sliced.DemandRouteSteps(graph, corridors, options, scale,
                new StopRegistry(), search, new HashSet<int>()).GetEnumerator())
            {
                if (!steps.MoveNext() || sliced.Lines.Length != 0)
                    throw new InvalidOperationException("Expected a pause before the first demand route.");
                int pauses = 1;
                while (steps.MoveNext()) pauses++;
                if (pauses <= 1 || sliced.Lines.Length != planner.Lines.Length || sliced.Stops.Length != planner.Stops.Length)
                    throw new InvalidOperationException("Resumed search changed the candidate counts.");
                for (int i = 0; i < planner.Lines.Length; ++i)
                    if (!planner.Lines[i].Equals(sliced.Lines[i])) throw new InvalidOperationException("Route order changed.");
                for (int i = 0; i < planner.Stops.Length; ++i)
                    if (!planner.Stops[i].Equals(sliced.Stops[i])) throw new InvalidOperationException("Stop order changed.");
            }
            Console.WriteLine("PASS demand search resumes with identical routes and stop order");
            if (planner.Lines.Length == 0 || planner.Lines[0].AnchorTrip.To != center ||
                !planner.Lines[0].Connector || planner.Lines[0].AnchorTrip.Observed == 0)
                throw new InvalidOperationException("The route must follow the measured rush to the destination on either map layout.");
        }
        Console.WriteLine("PASS the same planner follows different destinations on two differently shaped road networks");
        CheckFullDemand(search);
        CheckUnservedCorridor(search);
        CheckPedestrianAccess(search);
        CheckCoverageFloor();
        CheckLongCorridor(search);
    }

    private static void CheckLongCorridor(PathSearch search)
    {
        const int destination = 64;
        var graph = new RoadGraph(destination + 1, destination + 1) { DirectionAware = true };
        for (int j = 0; j < destination; j++)
        {
            graph.Add(j, j + 1, 100);
            graph.AddWalk(j, j + 1, 100);
        }
        var demand = new OdMatrix();
        for (int from = 0; from < destination; from += 8)
            Add(demand, graph, from, destination, from == 0 ? 200 : 10, observed: true);
        using var corridors = new CorridorMap();
        var scale = new NetworkScale { Reach = 150, StopSpacing = 150, ChainBudget = 1200 };
        corridors.Begin(graph, search, demand, scale.Reach);
        while (!corridors.Step(graph, search)) { }
        using var planner = new NetworkPlanner();
        planner.AddDemandRoutes(graph, corridors, new PlannerOptions(), scale,
            new StopRegistry(), search, new HashSet<int>());
        var candidates = planner.Lines;
        var candidateSites = planner.Stops;
        using var lines = new Unity.Collections.NativeList<PlannedLine>(candidates.Length, Unity.Collections.Allocator.Temp);
        using var sites = new Unity.Collections.NativeList<RoadsideStop>(candidateSites.Length, Unity.Collections.Allocator.Temp);
        for (int i = 0; i < candidates.Length; i++) lines.Add(candidates[i]);
        for (int i = 0; i < candidateSites.Length; i++) sites.Add(candidateSites[i]);
        NetworkDesign.Select(graph, search, corridors.Trips, lines, sites, new PlannerOptions(), scale, 450f, 5f, new HashSet<int>());
        if (!lines.Items.Any(line => line.Connector && line.AnchorTrip.From == 0 && line.AnchorTrip.To == destination))
            throw new InvalidOperationException("Demand planning and selection must both accept the 64-block corridor.");
        Console.WriteLine("PASS demand planning and route selection keep a direct 64-block corridor");
    }

    internal static CorridorMap OnRoads(RoadGraph graph, PathSearch search, params (int From, int To, int Count)[] requests)
    {
        var od = new OdMatrix();
        foreach (var request in requests) Add(od, graph, request.From, request.To, request.Count, observed: true);
        var corridors = new CorridorMap();
        corridors.Begin(graph, search, od, 30f);
        while (!corridors.Step(graph, search)) { }
        return corridors;
    }

    private static void CheckFullDemand(PathSearch search)
    {
        const int nodes = 32;
        var graph = new RoadGraph(nodes, nodes);
        for (int from = 0; from < nodes - 1; from++) graph.Add(from, from + 1, 100);
        var demand = new OdMatrix();
        for (int from = 0; from < nodes; from++)
        for (int to = 0; to < nodes; to++)
            if (from != to) Add(demand, graph, from, to, 1, observed: true);
        using var corridors = new CorridorMap();
        corridors.Begin(graph, search, demand, 30);
        while (!corridors.Step(graph, search, 0.2)) { }
        var trips = corridors.Trips;
        int observed = Enumerable.Range(0, trips.Length).Sum(i => trips[i].Observed);
        if (trips.Length != 992 || observed != 992)
            throw new InvalidOperationException("All 992 bidirectional journey pairs must be evaluated.");
        var coverage = new JourneyCoverage();
        coverage.Begin(corridors.Trips);
        var first = coverage.KeepLine(Enumerable.Range(0, 992).Select(i => i == 991 ? float.PositiveInfinity : 1f).ToArray());
        var last = coverage.KeepLine(Enumerable.Range(0, 992).Select(i => i == 991 ? 1f : float.PositiveInfinity).ToArray());
        if (coverage.Report(new[] { first }, approved: true).Complete ||
            !coverage.Report(new[] { first, last }, approved: true).Complete)
            throw new InvalidOperationException("Dropping even the least covered pair must change the network acceptance.");
        Console.WriteLine("PASS all 992 OD pairs evaluated and audited coverage rejects a missing pair");
    }

    private static void CheckUnservedCorridor(PathSearch search)
    {
        const int corridorsCount = 9;
        const int blocks = 14;
        const int stride = blocks + 2;
        var graph = new RoadGraph(corridorsCount * stride, corridorsCount * stride) { DirectionAware = true };
        var demand = new OdMatrix();
        int lastOrigin = (corridorsCount - 1) * stride;
        for (int i = 0; i < corridorsCount; i++)
        {
            int origin = i * stride;
            for (int j = 0; j < blocks; j++)
            {
                graph.Add(origin + j, origin + j + 1, 100);
                graph.AddWalk(origin + j, origin + j + 1, 100);
            }
            Add(demand, graph, origin, origin + blocks, origin == lastOrigin ? 1 : 100, observed: true);
            Add(demand, graph, origin + 6, origin + blocks, origin == lastOrigin ? 1 : 30, observed: true);
        }
        using var corridors = new CorridorMap();
        var scale = new NetworkScale { Reach = 150, StopSpacing = 150, ChainBudget = 2200 };
        corridors.Begin(graph, search, demand, scale.Reach);
        while (!corridors.Step(graph, search)) { }
        using var planner = new NetworkPlanner();
        var options = new PlannerOptions { MaxBackboneLines = 1 };
        var registry = new StopRegistry();
        var hubs = new HashSet<int>();
        planner.AddDemandRoutes(graph, corridors, options, scale, registry, search, hubs);
        int initial = planner.Lines.Length;
        var trips = corridors.Trips;
        var coverage = new JourneyCoverage();
        coverage.Begin(trips);
        int accepted = coverage.KeepLine(Enumerable.Range(0, trips.Length)
            .Select(i => trips[i].From < lastOrigin ? 1f : float.PositiveInfinity).ToArray());
        coverage.Report(new[] { accepted }, approved: true);
        if (initial != 5) throw new InvalidOperationException("The initial candidate budget should reserve space for local service.");
        planner.AddDemandRoutes(graph, corridors, options, scale, registry, search, hubs,
            coverage.VerifiedServed, auditCandidateLimit: 2);
        if (planner.Lines.Length <= initial || planner.Lines.Length > initial + 2 || planner.Lines[initial].AnchorTrip.From < lastOrigin)
            throw new InvalidOperationException("The audit coverage pass must add a candidate for the remaining outlying corridor.");
        Console.WriteLine("PASS audit coverage gaps generate a new route candidate for a previously missed corridor");
    }

    private static void CheckPedestrianAccess(PathSearch search)
    {
        var path = new RoadGraph(3, 6);
        path.Add(0, 1, 250);
        path.Add(1, 2, 200);
        path.AddWalk(3, 4, 100);
        path.AddWalk(4, 0, 45);
        using var walked = new Unity.Collections.NativeList<int>(16, Unity.Collections.Allocator.Temp);
        var found = StreetAccess.FromFrontage(path, search, walked, 3, 4, 80, 20, 70);
        var blocked = StreetAccess.FromFrontage(path, search, walked, 3, 4, 80, 20, 60);
        var island = StreetAccess.FromFrontage(path, search, walked, 5, -1, 1, 2, 600);
        if (found.Node != 0 || found.Walk != 65 || blocked.Node >= 0 || island.Node >= 0)
            throw new InvalidOperationException("Frontage distance or walk-only connector is incorrect");
        Console.WriteLine("PASS frontage routes over walk-only vertices, respects reach and refuses a disconnected island");
        path.AccessDetails = new[] { default,
            new StreetAccess(0, 20, AccessKind.Frontage, 1, 230),
            new StreetAccess(0, 100, AccessKind.Frontage, 1, 150),
            new StreetAccess(-1, 0, AccessKind.BeyondReach),
            new StreetAccess(2, 50, AccessKind.Frontage) };
        var fixture = new OdMatrix();
        Add(fixture, path, 0, 1, 12, true);
        Add(fixture, path, 0, 2, 5, true);
        using var split = new CorridorMap();
        split.Begin(path, search, fixture, 250);
        while (!split.Step(path, search)) {}
        if (split.Trips.Length != 1 || split.Trips[0].To != 1 || split.Trips[0].DestinationAccess != 150 ||
            split.RoutedObserved != 12 || split.NoAccess != 5 || split.MissedOrigins.Values.Sum() != 5 || split.ObservedTotal != 17)
            throw new InvalidOperationException("Shared access, missed heat layer or total mismatch");
        Console.WriteLine("PASS alternate road end for shared junction, missing origins on map, every observation counted once");

        // Two buildings share the same access node and the same destination.
        fixture.Clear();
        var first = new JourneyEndpoint { Building = new Entity(1), Position = new float3(17, 0, 11) };
        var second = new JourneyEndpoint { Building = new Entity(2), Position = new float3(30, 0, 28) };
        var end = new JourneyEndpoint { Building = new Entity(4), Position = path.NodePosition(2) };
        fixture.Add(first, end, false, true);
        fixture.Add(second, end, false, true);
        fixture.Add(second, end, true, true);
        fixture.Add(first, end, true, true, 0);
        split.Begin(path, search, fixture, 250);
        while (!split.Step(path, search)) {}
        var map = split.MapOrigins(new[] { true });
        var empty = split.MapOrigins(new[] { false });
        if (split.Trips.Length != 1 || map.Count != 2 || map[first.Position] != (1, 1) ||
            map[second.Position] != (2, 0) || empty[first.Position] != (0, 2) || empty[second.Position] != (0, 2))
            throw new InvalidOperationException("Origin points lost after aggregating, reselecting or excluding journeys");
        Console.WriteLine("PASS preview preserves distinct building positions and every observed trip across selections");

        var graph = new RoadGraph(7, 7);
        graph.Add(0, 1, 100);
        graph.Add(2, 3, 100);
        graph.Add(3, 4, 100);
        graph.Add(5, 6, 100);
        graph.AddWalk(1, 2, 100);
        var demand = new OdMatrix();
        Add(demand, graph, 1, 4, 200, observed: true);
        Add(demand, graph, 1, 6, 70, observed: true);
        using var corridors = new CorridorMap();
        corridors.Begin(graph, search, demand, 150);
        while (!corridors.Step(graph, search)) { }
        if (corridors.Trips.Length != 1 || corridors.Trips[0].From != 2 || corridors.Trips[0].To != 4 ||
            corridors.Trips[0].OriginAccess != 100f || corridors.Trips[0].Observed != 200)
            throw new InvalidOperationException("Pedestrian approaches must recover reachable access without faking a driving link.");
        Console.WriteLine("PASS a real pedestrian connection recovers bus access while a disconnected destination stays excluded");
    }

    private static void CheckCoverageFloor()
    {
        var trips = new Unity.Collections.NativeArray<RoutedTrip>(new[] {
            new RoutedTrip { Component = 0, Day = 100, Observed = 100 },
            new RoutedTrip { Component = 1, Day = 40, Observed = 40 },
            new RoutedTrip { Component = 1, Day = 20, Observed = 20 }
        });
        var coverage = new JourneyCoverage();
        coverage.Begin(trips);
        int main = coverage.KeepLine(new[] { 1f, float.PositiveInfinity, float.PositiveInfinity });
        int secondary = coverage.KeepLine(new[] { float.PositiveInfinity, 1f, float.PositiveInfinity });
        if (coverage.Report(new[] { main }, approved: true).MeetsTarget ||
            !coverage.Report(new[] { main, secondary }, approved: true).MeetsTarget)
            throw new InvalidOperationException("A majority within one area cannot substitute for service across major road components.");
        coverage.Begin(trips, 90);
        main = coverage.KeepLine(new[] { 1f, float.PositiveInfinity, float.PositiveInfinity });
        secondary = coverage.KeepLine(new[] { float.PositiveInfinity, 1f, float.PositiveInfinity });
        if (coverage.Report(new[] { main, secondary }, approved: true).MeetsTarget)
            throw new InvalidOperationException("The same network must fail when the player raises the automatic coverage target.");
        Console.WriteLine("PASS coverage targets accept substantial citywide service while rejecting a major unserved component");

        coverage.Begin(trips, 50, recordedObserved: 400, unroutedWeight: 240);
        int all = coverage.KeepLine(new[] { 1f, 1f, 1f });
        var citywide = coverage.Report(new[] { all }, approved: true);
        if (citywide.ObservedRoutable != 160 || citywide.Observed != 400 || citywide.ObservedServed != 160 ||
            citywide.ObservedPercent != 40f || citywide.Percent != 40f || citywide.MeetsTarget || citywide.Complete)
            throw new InvalidOperationException("Unroutable demand must count in both citywide denominators and keep a partial network from passing.");
        Console.WriteLine("PASS all recorded and weighted demand remain in the automatic coverage denominators");
    }

    private static void Add(OdMatrix od, RoadGraph graph, int from, int to, int count, bool observed)
    {
        var origin = new JourneyEndpoint { Building = new Entity(from + 1), Position = graph.NodePosition(from) };
        var destination = new JourneyEndpoint { Building = new Entity(to + 1), Position = graph.NodePosition(to) };
        for (int i = 0; i < count; i++) od.Add(origin, destination, night: false, observed: observed);
    }
}
