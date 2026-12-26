using DemandBusLines.Demand;
using DemandBusLines.Evaluation;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using DemandBusLines.Writing;
using Game.Net;
using Game.Pathfind;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

internal static class FullSimulation
{
    public static void Run()
    {
        using var search = new PathSearch(1);
        var settings = new DemandBusLines.PlannerOptions { MaxBackboneLines = 1, MaxExpressLines = 0 };
        var scale = new NetworkScale { Reach = 150, StopSpacing = 150, ChainBudget = 2200 };
        var graph = new RoadGraph(31, 31) { DirectionAware = true };
        for (int i = 0; i < 30; i++)
        {
            graph.Add(i, i + 1, 100);
            graph.AddWalk(i, i + 1, 100);
        }
        JourneyEndpoint At(int node) => new() { Building = new Entity(node + 1), Position = graph.NodePosition(node) };

        foreach (bool east in new[] { true, false })
        {
            int hot = east ? 30 : 0;
            int cold = east ? 0 : 30;
            var history = new JourneyHistory();
            int id = 100;
            history.Begin(0);
            for (int delta = 0; delta <= 12; delta += 2)
            {
                int from = east ? 16 + delta : 14 - delta;
                for (int i = 0; i < (delta == 0 ? 70 : 10); i++)
                {
                    var person = new Entity(id++);
                    history.Observe(person, At(from), At(hot), 1, false);
                    history.Observe(person, At(from), At(hot), 1, false);
                }
                for (int i = 0; i < 8; i++) history.Observe(new Entity(id++), At(hot), At(from), 3, false);
            }
            for (int i = 0; i < 12; i++) history.Observe(new Entity(id++), At(3 + (east ? 0 : 24)), At(cold), 1, false);
            history.End();

            var od = new OdMatrix();
            history.AddTo(od, 0);
            using var corridors = new CorridorMap();
            corridors.Begin(graph, search, od, scale.Reach);
            while (!corridors.Step(graph, search)) { }
            using var planner = new NetworkPlanner();
            planner.AddDemandRoutes(graph, corridors, settings, scale, new StopRegistry(), search, new HashSet<int>());
            using var lines = new NativeList<PlannedLine>(16, Allocator.Temp);
            using var sites = new NativeList<RoadsideStop>(128, Allocator.Temp);
            var candidateLines = planner.Lines;
            var candidateSites = planner.Stops;
            for (int i = 0; i < candidateLines.Length; i++) lines.Add(candidateLines[i]);
            for (int i = 0; i < candidateSites.Length; i++) sites.Add(candidateSites[i]);
            var coverage = new JourneyCoverage();
            NetworkDesign.Select(graph, search, corridors.Trips, lines, sites, settings, scale, 450f, 5, new HashSet<int>(), coverage);
            if (lines.Length != 1) throw new InvalidOperationException("Expected a single selected route");
            PlannedLine line = lines[0];
            using var candidates = new NativeArray<RoadsideStop>(sites.Items.ToArray());
            var calls = StopCallIndex.Bind(lines.AsArray(), candidates, site => (Site: site, Stop: At(site.Road).Building))[0];
            var em = new EntityManager();
            var route = new Entity(500);
            var segments = new RouteSegment[calls.Length];
            var waypoints = new RouteWaypoint[calls.Length];
            var expected = new NativeRouteAudit.Leg[calls.Length];
            using var path = new NativeList<int>(32, Allocator.Temp);
            for (int i = 0; i < calls.Length; i++)
            {
                var from = calls[i];
                var to = calls[(i + 1) % calls.Length];
                if (!search.DriveBetweenStops(graph, from.Site, to.Site, path, out float distance, out _))
                    throw new InvalidOperationException("No path");
                var leg = new Entity(600 + i);
                var waypoint = new Entity(700 + i);
                var lane = new Entity(800 + i);
                segments[i] = new RouteSegment { m_Segment = leg };
                waypoints[i] = new RouteWaypoint { m_Waypoint = waypoint };
                em.Set(waypoint, new Connected { m_Connected = from.Stop });
                em.Set(leg, new PathInformation { m_Distance = distance });
                em.Set(lane, new CarLane());
                em.Set(leg, new[] { new PathElement { m_Target = lane, m_TargetDelta = new float2(0, 1) } });
                expected[i] = new NativeRouteAudit.Leg { Planned = distance, Separation = math.distance(from.Site.Position, to.Site.Position), StartStop = from.Stop };
            }
            em.Set(route, segments);
            em.Set(route, waypoints);
            var result = NativeRouteAudit.Check(em, route, expected, graph.BlockLength, out float length, out string reason);
            Console.WriteLine($"DEMO hot={hot} observed={od.Observed} candidates={candidateLines.Length} stops={string.Join(",",calls.Select(c=>c.Site.Road))} fleet={line.DayBuses}/{line.NightBuses} covered={coverage.Planned.ObservedServed}/{coverage.Planned.Observed} audit={result} cycle={length} reason={reason}");
            if (coverage.Planned.Complete || !coverage.Planned.MeetsTarget)
                throw new InvalidOperationException("The well-covered example should clear the coverage target while reporting its unmet journeys.");
            if (result == NativeRouteAudit.Result.Accepted) coverage.Report(new[] { line.CoverageIndex }, approved: true);
            em.Set(new Entity(800), new CarLane { m_Flags = CarLaneFlags.Highway });
            var blocked = NativeRouteAudit.Check(em, route, expected, graph.BlockLength, out _, out reason);
            if (blocked != NativeRouteAudit.Result.Rejected || !reason.Contains("highway"))
                throw new InvalidOperationException("Injected highway should prevent activation");
            Console.WriteLine("DEMO injected highway audit: " + blocked);
        }
    }
}
