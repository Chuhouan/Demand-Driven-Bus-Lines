using DemandBusLines;
using DemandBusLines.Demand;
using DemandBusLines.Diagnostics;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

internal static class ReplayFixture
{
    public static void Run(string path, bool compare, bool sweep = false)
    {
        using var file = File.OpenRead(path);
        ReplayAndCompare(ReplaySnapshot.Read(file, id => new Entity(id)), compare, sweep);
    }

    private static void ReplayAndCompare(ReplaySnapshot snapshot, bool compare = true, bool sweep = false)
    {
        var graph = new RoadGraph(snapshot.Nodes.Length, snapshot.WalkNodes);
        graph.LoadReplay(snapshot);
        OdMatrix od = OdMatrix.Restore(snapshot.Pairs, snapshot.Scheduled, snapshot.Observed,
            snapshot.Recorded, snapshot.ObservedWeight);
        using var search = new PathSearch(graph.NodeCount);
        using var corridors = new CorridorMap();
        corridors.Begin(graph, search, od, snapshot.Reach, snapshot.ObservedShare);
        while (!corridors.Step(graph, search)) { }

        Console.WriteLine($"Street scale {snapshot.Block:F1}, walking reach {snapshot.Reach:F1}, " +
            $"road-access pairs {corridors.Trips.Length} (captured {snapshot.RoutablePairs}), " +
            $"recorded {corridors.ObservedTotal}, routable {corridors.RoutedObserved} (captured {snapshot.RoutableObserved}), " +
            $"unroutable weight {corridors.UnroutedWeight:F2} (captured {snapshot.UnroutedWeight:F2}).");
        float tolerance = Math.Max(0.001f, 0.00001f * snapshot.UnroutedWeight);
        if (compare && (corridors.Trips.Length != snapshot.RoutablePairs || corridors.RoutedObserved != snapshot.RoutableObserved ||
            Math.Abs(corridors.UnroutedWeight - snapshot.UnroutedWeight) > tolerance))
            throw new InvalidOperationException("Corridor results differ from the captured run. Inspect the counts above.");
        if (snapshot.Candidates is not { } selection) return;
        ReplaySelection(graph, search, corridors, selection, compare);
        if (!sweep) return;
        foreach (float overlap in new[] { 0.75f, 0.85f, 0.95f }.Where(value => value > selection.Overlap + 0.01f))
            ReplaySelection(graph, search, corridors, selection, false, overlap: overlap);
        if (!selection.Scale.DirectOnly)
        {
            foreach (float factor in new[] { 1.5f, 2f })
                ReplaySelection(graph, search, corridors, selection, false, transferFactor: factor);
        }
    }

    private static void ReplaySelection(RoadGraph graph, PathSearch search, CorridorMap corridors,
        ReplaySnapshot.Selection selection, bool compare, float? overlap = null, float transferFactor = 1f)
    {
        using var lines = new NativeList<PlannedLine>(selection.Lines.Length, Allocator.Temp);
        using var sites = new NativeList<RoadsideStop>(selection.Sites.Length, Allocator.Temp);
        foreach (PlannedLine line in selection.Lines) lines.Add(line);
        foreach (ReplaySnapshot.Site site in selection.Sites)
        {
            sites.Add(new RoadsideStop { Road = site.Road, TravelLink = site.Link, RoadFraction = site.Fraction,
                Position = site.Position, Outward = site.Outward });
        }
        var options = new PlannerOptions
        {
            RequestedLines = selection.Requested, CoverageTarget = selection.Target,
            MaxBackboneLines = selection.MaxBackbone, MaxFeederLines = selection.MaxFeeder,
            MaxExpressLines = selection.MaxExpress, MinStopsPerLine = selection.MinStops,
            MaxStopsPerLine = selection.MaxStops, FeederMinStops = selection.FeederMinStops,
            MaxDetourRatio = selection.Detour, MaxRouteOverlap = overlap ?? selection.Overlap, TimeOfDayFleet = selection.TimeOfDayFleet
        };
        NetworkScale scale = selection.Scale;
        scale.TransferWalk = Math.Min(scale.Reach, scale.TransferWalk * transferFactor);
        Console.WriteLine($"Trial: overlap {options.MaxRouteOverlap:P0}, transfer walk {scale.TransferWalk / graph.BlockLength:F2} blocks, requested {options.RequestedLines}.");
        var coverage = new JourneyCoverage();
        NetworkDesign.Select(graph, search, corridors.Trips, lines, sites, options,
            scale, selection.Interval, selection.Dwell, new HashSet<int>(selection.Hubs), coverage,
            corridors.ObservedTotal, corridors.UnroutedWeight);
        var result = coverage.Planned;
        int pairs = result.Total - result.Unserved;
        Console.WriteLine($"Selected {lines.Length} lines (captured {selection.ExpectedLines}), " +
            $"served {result.ObservedServed} recorded trips (captured {selection.ExpectedObserved}), " +
            $"covered {pairs} demand pairs (captured {selection.ExpectedPairs}), " +
            $"weighted coverage {result.Percent:F3}% (captured {selection.ExpectedWeighted:F3}%).");
        if (compare && (lines.Length != selection.ExpectedLines || result.ObservedServed != selection.ExpectedObserved ||
            pairs != selection.ExpectedPairs || Math.Abs(result.Percent - selection.ExpectedWeighted) > 0.01f))
            throw new InvalidOperationException("Initial route selection differs from the captured run. Inspect the counts above.");
    }

    public static void CheckRoundTrip()
    {
        var graph = new ReplaySnapshot
        {
            Block = 100, Reach = 400, ObservedShare = 0.8f, ObservedWeight = 4,
            Observed = 4, Recorded = 4, RoutablePairs = 1, RoutableObserved = 3, UnroutedWeight = 1f,
            Nodes = new[] {
                new ReplaySnapshot.Node { Position = new float3(0, 0, 0), Component = 0 },
                new ReplaySnapshot.Node { Position = new float3(100, 0, 0), Component = 0 },
                new ReplaySnapshot.Node { Position = new float3(200, 0, 0), Component = 1 }
            },
            Drives = new[] {
                new ReplaySnapshot.Drive { From = 0, To = 1, Length = 100, Open = true, Highway = true },
                new ReplaySnapshot.Drive { From = 1, To = 0, Length = 100, Open = false, Highway = true }
            },
            WalkNodes = 3,
            Walks = Array.Empty<ReplaySnapshot.Walk>(),
            AccessNodes = new[] { -1, 0, 1, 2 },
            AccessDetails = new[] { default, new StreetAccess(0, 22, AccessKind.Frontage, 1, 78),
                new StreetAccess(1, 14, AccessKind.Walk), new StreetAccess(2, 10, AccessKind.Nearby) },
            Pairs = new[] {
                new OdPair {
                    Origin = new JourneyEndpoint { Building = new Entity(1), Position = new float3(0, 0, 0) },
                    Destination = new JourneyEndpoint { Building = new Entity(2), Position = new float3(100, 0, 0) },
                    ObservedDay = 3, ObservedDayWeight = 3
                },
                new OdPair {
                    Origin = new JourneyEndpoint { Building = new Entity(2), Position = new float3(100, 0, 0) },
                    Destination = new JourneyEndpoint { Building = new Entity(1), Position = new float3(0, 0, 0) },
                    ObservedDay = 1, ObservedDayWeight = 1
                }
            }
        };
        using var file = new MemoryStream();
        graph.Write(file);
        file.Position = 0;
        var copy = ReplaySnapshot.Read(file, id => new Entity(id));
        if (copy.AccessDetails[1].OtherWalk != 78 || copy.AccessDetails[1].Other != 1 ||
            copy.AccessDetails[2].Walk != 14 || copy.AccessDetails[2].Kind != AccessKind.Walk)
            throw new Exception("Saved street access details were lost");
        ReplayAndCompare(copy);
        Console.WriteLine("PASS snapshot round-trip replays recorded demand and preserves a one-way highway restriction");
        CheckSelection();
    }

    private static void CheckSelection()
    {
        float3[] positions = Enumerable.Range(0, 8)
            .Select(i => new float3(125 * MathF.Cos(MathF.PI * i / 4), 0, 125 * MathF.Sin(MathF.PI * i / 4))).ToArray();
        var drives = new List<ReplaySnapshot.Drive>();
        for (int from = 0; from < positions.Length; from++)
        {
            int to = (from + 1) % positions.Length;
            drives.Add(new ReplaySnapshot.Drive { From = from, To = to, Length = 100, Duration = 5, Open = true });
            drives.Add(new ReplaySnapshot.Drive { From = to, To = from, Length = 100, Duration = 5, Open = true });
        }
        var snapshot = new ReplaySnapshot
        {
            Block = 100, Reach = 25, ObservedShare = 0.8f,
            Observed = 3, Recorded = 3, ObservedWeight = 3, RoutablePairs = 1, RoutableObserved = 3,
            Nodes = positions.Select(position => new ReplaySnapshot.Node { Position = position }).ToArray(),
            Drives = drives.ToArray(), WalkNodes = positions.Length, Walks = Array.Empty<ReplaySnapshot.Walk>(),
            AccessNodes = new[] { -1, 0, 4 },
            Pairs = new[] {
                new OdPair {
                    Origin = new JourneyEndpoint { Building = new Entity(1), Position = positions[0] },
                    Destination = new JourneyEndpoint { Building = new Entity(2), Position = positions[4] },
                    ObservedDay = 3, ObservedDayWeight = 3
                }
            },
            Candidates = new ReplaySnapshot.Selection
            {
                Scale = new NetworkScale { Reach = 25, StopSpacing = 100, ChainBudget = 1200 },
                Target = 50, MaxBackbone = 24, MaxFeeder = 24, MinStops = 5, MaxStops = 12, FeederMinStops = 6,
                Detour = 1.7f, Overlap = 0.65f, Interval = 150, Dwell = 5, TimeOfDayFleet = true,
                ExpectedLines = 1, ExpectedObserved = 3, ExpectedPairs = 1, ExpectedWeighted = 100,
                Lines = new[] { new PlannedLine { StopCount = 8, Flow = 500 }, new PlannedLine { StopCount = 8, Flow = 490 } },
                Sites = positions.Select((position, i) => new ReplaySnapshot.Site { Road = i * 2, Link = i * 2,
                    Position = position, Outward = new float3(0, 0, 1) }).ToArray(),
                Hubs = Array.Empty<int>()
            }
        };
        using var file = new MemoryStream();
        snapshot.Write(file);
        file.Position = 0;
        ReplayAndCompare(ReplaySnapshot.Read(file, id => new Entity(id)));
        Console.WriteLine("PASS candidate replay selects one nonduplicate route and reproduces observed and weighted coverage");
    }
}
