using DemandBusLines;
using DemandBusLines.Demand;
using DemandBusLines.Diagnostics;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using DemandBusLines.Writing;
using Unity.Collections;
using Unity.Mathematics;

static void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
    Console.WriteLine("PASS " + message);
}

static NativeList<RoadsideStop> SetStops(RoadGraph graph, params int[] nodes)
{
    var sites = new NativeList<RoadsideStop>(nodes.Length, Allocator.Temp);
    foreach (int node in nodes)
        sites.Add(graph.Station(node));
    return sites;
}

if ((args.Length == 3 || args.Length == 4) && args[1] == "--generate")
{
    CityGeneration.Run(args[0], args[2], args.Length == 4 ? args[3] : null);
    return;
}

if (args.Length > 0)
{
    string mode = args.Length == 2 ? args[1] : "";
    if (mode == "--access-profile")
    {
        BaselineFixture.Profile(args[0]);
        return;
    }
    if (mode == "--street-scale")
    {
        var links = System.Text.Json.JsonSerializer.Deserialize<RoadLink[]>(File.ReadAllText(args[0]),
            new System.Text.Json.JsonSerializerOptions { IncludeFields = true })!;
        var streets = new RoadGraph(links.Max(link => link.From) + 1, 0);
        streets.LoadStreetLinks(links);
        var walkable = new List<float>();
        for (int i = 0; i < links.Length; i += 2)
            if ((links[i].Open && links[i].Walkable) || (links[i + 1].Open && links[i + 1].Walkable))
                walkable.Add(links[i].Length);
        walkable.Sort();
        float previous = walkable[walkable.Count / 2];
        float revised = StreetScale.Measure(streets, walkable, out int sections);
        Console.WriteLine($"{walkable.Count} walkable segments; {sections} continuous sections; previous {previous:F2}; revised {revised:F2}.");
        return;
    }
    if (args.Length > 2 || (mode != "" && mode != "--experiment" && mode != "--sweep"))
        throw new ArgumentException("Usage: Checks <snapshot.dblreplay> [--experiment|--sweep]");
    ReplayFixture.Run(args[0], compare: mode != "--experiment", sweep: mode == "--sweep");
    return;
}

ReplayFixture.CheckRoundTrip();
using var search = new PathSearch(1);
using var path = new NativeList<int>(8, Allocator.Temp);
{
    var corridor = new RoadGraph(7,7);
    for(int i=0;i<4;i++)corridor.Add(i,i+1,100,false);
    corridor.Add(5,6,100,false);
    var prior= corridor.Station(0);
    var proposed=corridor.Station(2);
    var following=corridor.Station(3);
    float3 origin=new(195,0,0);
    bool Fit(RoadsideStop first,RoadsideStop middle,RoadsideStop last,int anchor)=>
        RepairSiting.Score(corridor,search,first,middle,last,origin,anchor,path,out _);
    Check(Fit(prior,proposed,following,2),"repair site connects both directed legs and the original pedestrian area");
    Check(!Fit(prior,proposed,following,1),"repair refuses a disconnected pedestrian approach");
    corridor.AddWalk(1,2,110);
    Check(Fit(prior,proposed,following,1),"repair accepts a connected sidewalk");
    var wrong=proposed;wrong.TravelLink++;
    Check(!Fit(prior,wrong,following,2),"repair refuses opposite direction of a one-way road");
    var isolated=corridor.Station(5);
    Check(!Fit(prior,proposed,isolated,2) && !Fit(isolated,proposed,following,2),"repair rejects either missing inbound or missing outbound path");
    var close=proposed;close.Position=new(8,0,0);
    Check(!Fit(prior,close,following,2),"repair avoids crowding an adjacent stop");
    Check(!RepairSiting.InRange(origin,new(195,12,0))&&!RepairSiting.InRange(origin,new(496,0,0))&&
        RepairSiting.InRange(origin,new(495,0,0)),"repair height and 300 m distance limits");
    var bypass=new RoadGraph(5,5);
    bypass.Add(0,1,100);bypass.Add(1,2,100,true,true);bypass.Add(2,3,100);bypass.Add(3,4,100);
    Check(!RepairSiting.Score(bypass,search,bypass.Station(0),bypass.Station(2),bypass.Station(3),origin,2,path,out _),
        "repair rejects highway bypasses even between ordinary streets");
    var loop=new RoadGraph(5,5);
    loop.Add(0,1,100);loop.Add(1,2,3000);loop.Add(2,3,100);loop.Add(3,4,100);
    Check(!RepairSiting.Score(loop,search,loop.Station(0),loop.Station(2),loop.Station(3),origin,2,path,out _),
        "repair rejects a drivable but excessive detour");
}
var graph = new RoadGraph(8, 9);
for (int i = 0; i < 7; i++) graph.Add(i, i + 1, 100);
graph.Add(7, 0, 100);
graph.AddWalk(0, 8, 4);
graph.AddWalk(8, 4, 4);
using var reached = new NativeList<int>(8, Allocator.Temp);
search.WalkFromStop(graph, new RoadsideStop { Road = 0 }, 9, reached);
Check(reached.Items.Contains(4) && !reached.Items.Contains(1), "walking uses a pedestrian-only connection and obeys path distance");
Check(search.Find(graph, 0, 4, path) && graph.PathLength(path) == 400, "bus routing ignores pedestrian-only connections");

using var sites = SetStops(graph, 0, 1, 2, 3, 4, 5, 6, 7);
using var lines = new NativeList<PlannedLine>(4, Allocator.Temp);
lines.Add(new PlannedLine { StopCount = 8, Flow = 500 });
lines.Add(new PlannedLine { StopCount = 8, Flow = 490 });
var trips = new NativeArray<RoutedTrip>(new[] { new RoutedTrip { From = 0, To = 4, DirectLength = 400, Day = 100, Night = 80 } });
var scale = new NetworkScale { Reach = 25, StopSpacing = 100, ChainBudget = 1200 };
const Game.Net.PedestrianLaneFlags localOnly = Game.Net.PedestrianLaneFlags.AllowMiddle | Game.Net.PedestrianLaneFlags.ForbidTransitTraffic;
Check(SidewalkAccess.Local(localOnly) && SidewalkAccess.Stop(localOnly),
    "sidewalk with ForbidTransitTraffic remains in walking and stop estimates");
Check(SidewalkAccess.Local(Game.Net.PedestrianLaneFlags.AllowMiddle) &&
    !SidewalkAccess.Stop(localOnly | Game.Net.PedestrianLaneFlags.Crosswalk) &&
    !SidewalkAccess.Stop(Game.Net.PedestrianLaneFlags.ForbidTransitTraffic) &&
    !SidewalkAccess.Stop(localOnly | Game.Net.PedestrianLaneFlags.OnWater) &&
    !SidewalkAccess.Local(localOnly | Game.Net.PedestrianLaneFlags.OnWater),
    "stop sites still require middle access and exclude water and crossings");

var defaults = new PlannerOptions();
NetworkDesign.Select(graph, search, trips, lines, sites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 1, "overlap cap rejects a duplicate line");
Check(lines[0].CycleMeters > 0 && lines[0].DayBuses == 1 && lines[0].NightBuses == 2, "short high-demand loop remains bounded day and night");
uint saved = ServiceProfile.Encode(lines[0]);
Check(ServiceProfile.Decode(saved | (1u << 31) | 8u, false) == lines[0].DayBuses &&
    ServiceProfile.Decode(saved | (1u << 31) | 8u, true) == lines[0].NightBuses && (saved & 15u) == 0, "fleet profiles round-trip without overwriting game route options");

lines.Clear();
lines.Add(new PlannedLine
{
    StopCount = 8, Flow = 500, DemandRoute = true,
    AnchorTrip = new RoutedTrip { From = 0, To = 4, OriginAccess = 500, DirectLength = 400 }
});
NetworkDesign.Select(graph, search, trips, lines, sites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 1, "a safe candidate can serve real journeys other than its initial anchor");

lines.Clear();
lines.Add(new PlannedLine { StopCount = 8, Flow = 500 });
defaults.MaxExpressLines = 1;
NetworkDesign.Select(graph, search, trips, lines, sites, defaults, scale, 150, 5, new HashSet<int> { 3 });
Check(lines.Items.Any(line => line.Express && line.StopCount < 8), "express service makes fewer stops than its local trunk");
PlannedLine express = lines.Items.First(line => line.Express);
Check(sites.Items.Skip(express.FirstStop).Take(express.StopCount).Any(stop => stop.Road == 3), "express retains its interchange stop");

using var detourSites = SetStops(graph, 0, 4, 1, 5, 2, 6, 3, 7);
lines.Clear();
lines.Add(new PlannedLine { StopCount = 8, Flow = 500 });
defaults.MaxExpressLines = 0;
NetworkDesign.Select(graph, search, trips, lines, detourSites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 0, "excessive loop detour is rejected before fleet assignment");

var repairGraph = new RoadGraph(8, 8);
for (int i = 0; i < 5; i++) repairGraph.Add(i, i + 1, 100);
repairGraph.Add(5, 0, 100);
repairGraph.Add(6, 7, 100);
using var repairSites = SetStops(repairGraph, 0, 1, 6, 2, 3, 4, 5);
var repairTrip = new RoutedTrip { From = 0, To = 3, DirectLength = 300, Observed = 10, Day = 10 };
var repairTrips = new NativeArray<RoutedTrip>(new[] { repairTrip });
lines.Clear();
lines.Add(new PlannedLine { StopCount = 7, Flow = 10, DemandRoute = true, AnchorTrip = repairTrip });
NetworkDesign.Select(repairGraph, search, repairTrips, lines, repairSites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 1 && lines[0].StopCount == 6 &&
    !repairSites.Items.Skip(lines[0].FirstStop).Take(lines[0].StopCount).Any(stop => stop.Road == 6),
    "planning saves a route by dropping an unreachable call while keeping its anchor journey");

var subdivided = new RoadGraph(7, 7);
for (int i = 0; i < 4; i++) subdivided.Add(i, i + 1, 28);
subdivided.Add(4, 5, 1800, highway: true);
subdivided.Add(2, 6, 1800, highway: true);
float subdivisionScale = StreetScale.Measure(subdivided, new List<float> { 28, 28, 28, 28 }, out int sectionCount);
Check(subdivisionScale == 112 && sectionCount == 1,
    "road subdivisions and highways cannot shrink one continuous walkable street into four blocks");
var junction = new RoadGraph(6, 6);
junction.Add(0, 1, 28);
junction.Add(1, 2, 28);
junction.Add(2, 3, 28);
junction.Add(3, 4, 28);
junction.Add(2, 5, 28);
float junctionScale = StreetScale.Measure(junction, new List<float> { 28, 28, 28, 28, 28 }, out sectionCount);
Check(junctionScale == 56 && sectionCount == 3,
    "a genuine local junction splits the measured street section");
var failures = new DemandBusLines.Evaluation.NativeLegHistory();
var fromStop = new Unity.Entities.Entity(130);
var toStop = new Unity.Entities.Entity(131);
failures.RecordFailure(fromStop, toStop);
Check(!failures.IsRepeatedFailure(fromStop, toStop), "one native failure leaves another trial available");
failures.RecordFailure(fromStop, toStop);
Check(failures.IsRepeatedFailure(fromStop, toStop) && !failures.IsRepeatedFailure(toStop, fromStop),
    "repeated native failure is scoped to the exact directed stop pair");
failures.RecordVerified(fromStop, toStop);
failures.RecordFailure(fromStop, toStop);
failures.RecordFailure(fromStop, toStop);
Check(!failures.IsRepeatedFailure(fromStop, toStop), "verified paths override speculative failures for shared stops");
failures.Clear();
failures.RecordFailure(fromStop, toStop);
failures.RecordFailure(fromStop, toStop);
Check(failures.IsRepeatedFailure(fromStop, toStop), "a manual rebuild starts a fresh native leg history");

var transferGraph = new RoadGraph(5, 5);
for (int i = 0; i < 4; i++) transferGraph.Add(i, i + 1, 100);
using var transferSites = SetStops(transferGraph, 0, 1, 2, 2, 3, 4);
lines.Clear();
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, Flow = 500 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, Flow = 400, Feeder = true });
NetworkDesign.Select(transferGraph, search, trips, lines, transferSites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 2 && DemandBusLines.ModEntry.Log.Last.Contains("1 with one transfer"), "two linked routes assign a trip that neither can serve directly");
lines.Clear();
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, Flow = 500 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, Flow = 400, Feeder = true });
var directScale = scale;
directScale.DirectOnly = true;
NetworkDesign.Select(transferGraph, search, trips, lines, transferSites, defaults, directScale, 150, 5, new HashSet<int>());
Check(lines.Length == 0, "direct-only planning cannot count a trip served only by a transfer");

var bundleDemand = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 0, To = 4, DirectLength = 400, Day = 10, Observed = 10 }
});
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, Flow = 500 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, Flow = 400, Feeder = true });
var bundleAlternatives = new List<PlannedLine> { lines[0], lines[1] };
var bundleAudit = new[] { (0, new[] { 100f, 100f, 200f }), (1, new[] { 100f, 100f, 200f }) };
var emptyAudit = Array.Empty<(int, float[])>();
var noPrimary = new HashSet<int>();
var independent = NetworkDesign.ShortlistReserves(transferGraph, search, bundleDemand, lines, transferSites,
    emptyAudit, noPrimary, bundleAlternatives, transferSites, scale, defaults, 2, allowPairs: false);
var bundled = NetworkDesign.ShortlistReserves(transferGraph, search, bundleDemand, lines, transferSites,
    emptyAudit, noPrimary, bundleAlternatives, transferSites, scale, defaults, 2);
Check(independent.Count == 0 && bundled.Count == 2, "grouped ranking adds two routes that have zero independent coverage");
var bundleCoverage = new JourneyCoverage();
var fullBundle = NetworkDesign.MeasureVerified(transferGraph, search, bundleDemand, lines, transferSites, bundleAudit,
    scale, defaults.MaxDetourRatio, bundleCoverage, 150f, 5f, false, 2, out var selectedBundle, firstReserve: 0);
Check(selectedBundle.Count == 2 && fullBundle.ObservedServed == 10 && bundleCoverage.VerifiedServed[0],
    "a verified transfer bundle covers the remaining observed journey");
var brokenBundle = NetworkDesign.MeasureVerified(transferGraph, search, bundleDemand, lines, transferSites,
    new[] { bundleAudit[0] }, scale, defaults.MaxDetourRatio, bundleCoverage, 150f, 5f, false, 2,
    out selectedBundle, firstReserve: 0);
Check(selectedBundle.Count == 0 && brokenBundle.ObservedServed == 0 && !bundleCoverage.VerifiedServed[0],
    "a transfer bundle loses its coverage when a partner fails native audit");
var limitedBundle = NetworkDesign.MeasureVerified(transferGraph, search, bundleDemand, lines, transferSites, bundleAudit,
    scale, defaults.MaxDetourRatio, bundleCoverage, 150f, 5f, false, 1, out selectedBundle, firstReserve: 0);
Check(selectedBundle.Count == 0 && limitedBundle.ObservedServed == 0, "a transfer bundle cannot exceed the route limit");

using var timedSites = SetStops(graph, 0, 1, 2, 5, 6, 7);
lines.Clear();
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, Flow = 500 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, Flow = 400 });
var timedTrips = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 0, To = 2, DirectLength = 200, Day = 150 },
    new RoutedTrip { From = 5, To = 7, DirectLength = 200, Night = 150 }
});
NetworkDesign.Select(graph, search, timedTrips, lines, timedSites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Items.Any(line => line.FirstStop == 0 && line.DayBuses > line.NightBuses) &&
    lines.Items.Any(line => line.FirstStop == 3 && line.NightBuses > line.DayBuses), "different travel periods move fleet toward the routes with demand");

var rankedTrips = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 0, To = 2, DirectLength = 200, Day = 10, Observed = 10 },
    new RoutedTrip { From = 5, To = 7, DirectLength = 200, Day = 150, Observed = 150 }
});
lines.Clear();
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, RunningDuration = 400 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, RunningDuration = 400 });
var verified = new[] { (0, new[] { 100f, 100f, 200f }), (1, new[] { 100f, 100f, 200f }) };
NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, verified, scale, defaults.MaxDetourRatio,
    new JourneyCoverage(), 150f, 5f, true, 1, out List<int> selectedRoutes);
Check(selectedRoutes.SequenceEqual(new[] { 1 }), "one requested line selects the strongest verified route regardless of candidate order");
NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, verified, scale, defaults.MaxDetourRatio,
    new JourneyCoverage(), 150f, 5f, true, 8, out selectedRoutes);
Check(selectedRoutes.SequenceEqual(new[] { 1, 0 }), "a larger requested count fills from the remaining verified routes only");
var previewCoverage = new JourneyCoverage();
int originalFleet = lines[1].DayBuses;
var hypothetical = NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, verified, scale,
    defaults.MaxDetourRatio, previewCoverage, 150f, 5f, true, 1, out var previewLines, preview: true);
Check(!hypothetical.Verified && previewLines.SequenceEqual(new[] { 1 }) &&
    previewCoverage.PlannedServed.SequenceEqual(new[] { false, true }) &&
    previewCoverage.VerifiedServed == null && lines[1].DayBuses == originalFleet,
    "a preview ranks hypothetical lines and calculates missing trips without marking them audited or assigning vehicles");

var distinctReserve = lines[1];
lines.Add(lines[0]);
var withDuplicateReserve = new[] { verified[0], verified[1], (2, new[] { 100f, 100f, 200f }) };
var filled = NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, withDuplicateReserve, scale,
    defaults.MaxDetourRatio, new JourneyCoverage(), 150f, 5f, true, 3, out selectedRoutes,
    firstReserve: 1, maxOverlap: 0.65f);
Check(selectedRoutes.SequenceEqual(new[] { 0, 1 }) && filled.ObservedServed == 160,
    "a reserve adds uncovered demand and a duplicate is excluded");
var capped = NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, withDuplicateReserve, scale,
    defaults.MaxDetourRatio, new JourneyCoverage(), 150f, 5f, true, 1, out selectedRoutes,
    firstReserve: 1, maxOverlap: 0.65f);
Check(selectedRoutes.SequenceEqual(new[] { 0 }) && capped.ObservedServed == 10,
    "a verified reserve respects a full manual line count");
var failedReserve = NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites,
    new[] { verified[0], withDuplicateReserve[2] }, scale, defaults.MaxDetourRatio, new JourneyCoverage(), 150f, 5f,
    true, 0, out selectedRoutes, firstReserve: 1, automaticLimit: 2, maxOverlap: 0.65f);
Check(selectedRoutes.SequenceEqual(new[] { 0 }) && failedReserve.ObservedServed == 10 && !failedReserve.MeetsTarget,
    "a reserve absent from native audit cannot count toward the automatic coverage target");
var automaticReserve = NetworkDesign.MeasureVerified(graph, search, rankedTrips, lines, timedSites, withDuplicateReserve,
    scale, defaults.MaxDetourRatio, new JourneyCoverage(), 150f, 5f, true, 0, out selectedRoutes,
    firstReserve: 1, automaticLimit: 2, maxOverlap: 0.65f);
Check(selectedRoutes.SequenceEqual(new[] { 0, 1 }) && automaticReserve.MeetsTarget,
    "an accepted reserve can recover the automatic coverage target");
var shortlist = NetworkDesign.ShortlistReserves(graph, search, rankedTrips, lines, timedSites,
    new[] { verified[0] }, new HashSet<int> { 0 }, new List<PlannedLine> { lines[0], distinctReserve },
    timedSites, scale, defaults, 2);
Check(shortlist.Count == 1 && shortlist[0].FirstStop == distinctReserve.FirstStop,
    "reserve shortlisting targets service missed by the approved network");

var requests = new[] {
    new FleetBudget.Request { Baseline = 2, Ceiling = 6, Pressure = 10, Actual=2, Seats=100,
        Used=100, QueueChecks=3, Waiting=100, Adjustable=true },
    new FleetBudget.Request { Baseline = 2, Ceiling = 2 },
    new FleetBudget.Request { Baseline = 1, Ceiling = 1 },
    default
};
FleetBudget.Assign(requests);
Check(requests[0].Target > 2 && requests[1].Target == 2 && requests[2].Target == 1 && requests[3].Target == 0,
    "waiting pressure raises the busy line target without cutting baseline service elsewhere");

FleetBudget.Request Adaptive(int pressure,int used,int quiet=0) => new FleetBudget.Request {
    Baseline=10, Ceiling=25, Actual=10, Seats=500, Used=used, Floor=3, Pressure=pressure,
    Adjustable=true, Coordinated=true, Quiet=quiet };
var sharing = new[] {Adaptive(9,480),Adaptive(0,5,8),new FleetBudget.Request{Baseline=7,Ceiling=7}};
FleetBudget.Assign(sharing,23,1);
Check(sharing.Sum(x=>x.Target)==23 && sharing[0].Target>sharing[1].Target && sharing[1].Target>=3 &&
    sharing[2].Target==7 && sharing.Sum(x=>x.Desired)>23,"fleet reserves fixed service, prioritizes crowded routes, preserves minimums and reports shortfall");
FleetBudget.Assign(sharing,1,1);
Check(sharing[0].Target==0&&sharing[1].Target==0&&sharing[2].Target==7,"fixed commitments survive; automatic lines wait");
foreach(bool coordinated in new[]{false,true}){
    var city=Enumerable.Range(0,47).Select(i=>new FleetBudget.Request{
        Baseline=i<31?4:3,Ceiling=6,Floor=3,Adjustable=true,Coordinated=coordinated}).ToArray();
    foreach(int slots in new[]{0,1,25,46,47,48,150,172,300,0,25,172}){
        FleetBudget.Assign(city,slots,1);
        Check(city.Sum(r=>r.Desired)==172 && city.Sum(r=>r.Target)==Math.Min(172,slots) &&
            city.Count(r=>r.Target>0)==Math.Min(47,slots) && city.All(r=>r.Target>=0&&r.Target<=r.Desired),
            $"47 routes, {slots} slots, sharing={coordinated}, holds and restoration");
    }
    city[46].Actual=1;city[46].Used=18;
    FleetBudget.Assign(city,1,1);
    Check(city[46].Target==1,"keep a bus carrying passengers before an empty line");
}
var underused=new[]{Adaptive(0,10)};underused[0].Trim=true;
FleetBudget.Assign(underused,100,1);
Check(underused[0].Target==9,"low but nonzero occupancy trims gradually");
var passenger=new[]{Adaptive(0,400)};var economy=new[]{Adaptive(0,400)};
FleetBudget.Assign(passenger,100,2);FleetBudget.Assign(economy,100,0);
Check(passenger[0].Target>economy[0].Target,"priority changes actual allocation based on vehicle capacity");
var customized=new[]{Adaptive(0,400),Adaptive(0,400)};
customized[1].LocalPriority=3;
FleetBudget.Assign(customized,100,0);
Check(customized[1].Target>customized[0].Target,"line settings override the city occupancy goal");
var peak = Adaptive(20, 874);
peak.Actual=39; peak.Seats=39*60; peak.Waiting=910; peak.Baseline=14;
peak.QueueChecks=3;
peak.Ceiling=FleetBudget.Maximum(578,0,12000);
var capCheck = new[]{peak};
FleetBudget.Assign(capCheck,128,1);
Check(capCheck[0].Target==16,"12 km congested route respects distance limit despite spare fleet");
foreach (var meters in new float[]{ 1, 1500, 3000, 12000, 19500, 24000, 90000, float.NaN, float.PositiveInfinity })
{
    int limit = FleetBudget.DefaultLimit(meters);
    var plan = new PlannedLine { CycleMeters=meters, RunningDuration=4000, StopCount=18 };
    Check(FleetBudget.EstimateVehicles(plan,45,1) == limit,"initial estimate bounded");
    var stress = peak;
    stress.Actual=stress.Previous=stress.Baseline=80;
    for(int tick=0;tick<100;tick++)
    {
        stress.Ceiling=FleetBudget.Maximum(800+tick*20,0,meters);
        stress.Seats=stress.Used=stress.Actual*60;
        var batch=new[]{stress};
        FleetBudget.Assign(batch,1000,2);
        if(batch[0].Target>limit || batch[0].Target<1)throw new Exception("runaway fleet");
        stress.Actual=stress.Previous=batch[0].Target;
    }
}
Check(FleetBudget.Maximum(578,8,12000)==8 && FleetBudget.Maximum(578,0,240000)==32,"explicit lower cap and very long routes");
Check(FleetBudget.Maximum(3,20,12000)==3,"native limit still applies");
peak.Ceiling=FleetBudget.Maximum(578,32,12000);
capCheck[0]=peak;
FleetBudget.Assign(capCheck,128,1);
Check(capCheck[0].Target==23,"one crowded bus does not imply a packed line");
capCheck[0].Used=1600;
FleetBudget.Assign(capCheck,128,1);
Check(capCheck[0].Target==32,"player cap applies even below the baseline or demand");
var incident = Adaptive(20, 315);
incident.Baseline=24;incident.Ceiling=100;incident.Waiting=759;incident.Actual=10;incident.Seats=600;
var oneStation = new[]{incident};
FleetBudget.Assign(oneStation,275,1);
Check(oneStation[0].Target==24,"one large queue with a fleet still below baseline does not triple the target");
incident.Actual=24;incident.Seats=1440;incident.Used=900;incident.QueueChecks=3;
oneStation[0]=incident;
FleetBudget.Assign(oneStation,275,1);
Check(oneStation[0].Target==27,"arrived and crowded fleet receives a small additional batch");
var periodsSource=new long[]{90,1,2,3,4,5,6,7,8};
Check(DemandBusLines.Evaluation.BoardingPeriods.Sum(periodsSource,4,3).SequenceEqual(new[]{10L,26L}) &&
    DemandBusLines.Evaluation.BoardingPeriods.Sum(periodsSource,8,2).SequenceEqual(new[]{36L}) &&
    DemandBusLines.Evaluation.BoardingPeriods.Sum(periodsSource,1,2).SequenceEqual(new[]{7L,8L}),
    "only complete 45 minute, 3 hour and 6 hour intervals");
{
    int last=0,older=0,proven=0,previous=16;
    int Tick(int actual,int aboard,int cap=0,int supply=150,bool adjacent=true)
    {
        var r = new FleetBudget.Request{Baseline=16, Previous=previous, Actual=actual, Seats=actual*80,
            Used=aboard, Adjustable=true, Floor=1, Waiting=2000, QueueChecks=6, Pressure=20,
            HasYesterday=true, YesterdayPassengers=8000,
            Ceiling=FleetBudget.AdaptiveLimit(6000,cap,12000,aboard,actual*80,actual,1,previous,adjacent,
                ref last,ref older,ref proven)};
        var batch=new[]{r};
        FleetBudget.Assign(batch,supply,1);
        return previous=batch[0].Target;
    }
    for(int t=0;t<100;t++) if(Tick(16,80)!=16)throw new Exception("queue drove growth");
    Check(Tick(16,1280)==16&&Tick(16,1280)==16&&Tick(16,1280,adjacent:false)==16&&
        Tick(16,1280)==16&&Tick(16,1280)==18,"three adjacent samples needed");
    for(int t=0;t<60;t++)Tick(previous,Math.Min(4160,previous*80));
    Check(previous==80,"12 km route: 4160 aboard supports 80 buses at 65% target");
    Check(Tick(80,0)==72,"surplus tapers");
    for(int t=0;t<50;t++)Tick(previous,0);
    Check(previous==16,"returns to launch budget when demand drops");
    Check(Tick(80,4160)==16&&Tick(80,4160)==16&&Tick(80,4160,24)==24&&Tick(80,4160,0,13)==13,
        "respect manual limits and depot capacity");
    var line9=new[]{new FleetBudget.Request{Baseline=5,Ceiling=32,Previous=32,Actual=32,Used=259,
        Seats=2656,Waiting=233,QueueChecks=8,Adjustable=true,Pressure=18,HasYesterday=true,YesterdayPassengers=8000}};
    FleetBudget.Assign(line9,400,1);
    Check(line9[0].Target==29,"route 9 underuse reduces target to 29");
    for(int t=0;t<40;t++){
        line9[0].Actual=line9[0].Previous=line9[0].Target;
        line9[0].Seats=line9[0].Actual*83;
        FleetBudget.Assign(line9,400,1);
    }
    Check(line9[0].Target==6,"route 9 at steady 259 passengers settles at 6 buses");
}
var afterDark=Adaptive(0, 0, 8);
afterDark.HasYesterday=true; afterDark.YesterdayPassengers=0;
var daytime=Adaptive(0, 0);
daytime.HasYesterday=true; daytime.YesterdayPassengers=1300;
var periods=new[]{afterDark,daytime};
FleetBudget.Assign(periods,100,1);
Check(periods[0].Target==9 && periods[1].Target>periods[0].Target,"verified quiet falls gradually while yesterday's corresponding peak adds service");
RoadsideStop entry = graph.Station(0);
entry.RoadFraction = 0.25f;
RoadsideStop later = entry;
later.RoadFraction = 0.75f;
Check(search.DriveBetweenStops(graph, entry, later, path, out float forwardDistance, out _) && forwardDistance == 50f,
    "same-direction stops on a segment use the distance between the actual curb positions");
var oneWay = new RoadGraph(8, 8);
for (int i = 0; i < 8; i++) oneWay.Add(i, (i + 1) % 8, 100, twoWay: false);
Check(search.DriveBetweenStops(oneWay, later, entry, path, out float backwardDistance, out _) && backwardDistance == 750f,
    "a stop behind the current position requires the vehicle to loop around");

lines.Clear();
lines.Add(new PlannedLine { StopCount = 8, Flow = 500 });
defaults.MaxExpressLines = 1;
var inaccessibleTrips = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 0, To = 4, DirectLength = 400, Day = 100, OriginAccess = 26 }
});
NetworkDesign.Select(graph, search, inaccessibleTrips, lines, sites, defaults, scale, 150, 5, new HashSet<int>());
Check(lines.Length == 0 && DemandBusLines.ModEntry.Log.Last.Contains("0/1 modeled OD pairs direct"),
    "a short destination walk cannot compensate for an origin beyond walking range or justify dispatching a bus");

var stopGraph = new RoadGraph(4, 4, nodeSpacing: 120);
stopGraph.Add(0, 1, 120);
stopGraph.Add(1, 2, 30);
stopGraph.Add(2, 3, 160);
using var stopDemand = JourneyDemandFixture.OnRoads(stopGraph, search, (0, 2, 4), (1, 3, 1), (2, 3, 6));
using var chain = new NativeList<int>(4, Allocator.Temp);
foreach (int node in new[] { 0, 1, 2, 3 }) chain.Add(node);
using var chosenSites = new NativeList<RoadsideStop>(4, Allocator.Temp);
StopPlacement.Append(chain, stopGraph, search, defaults, scale, new StopRegistry(), chosenSites, 0, new HashSet<int>(), stopDemand);
Check(chosenSites.Items.Select(stop => stop.Road).SequenceEqual(new[] { 0, 2, 3 }),
    "a stronger nearby boarding location replaces the first eligible curb while endpoints remain");

var spurGraph = new RoadGraph(5, 5);
spurGraph.Add(0, 1, 100);
spurGraph.Add(1, 2, 100);
spurGraph.Add(1, 3, 100);
spurGraph.Add(2, 4, 100);
spurGraph.AddWalk(0, 1, 100);
spurGraph.AddWalk(1, 2, 100);
spurGraph.AddWalk(1, 3, 100);
spurGraph.AddWalk(2, 4, 100);
using var spurChain = new NativeList<int>(6, Allocator.Temp);
foreach (int node in new[] { 0, 1, 3, 1, 2, 4 }) spurChain.Add(node);
using var spurDemand = JourneyDemandFixture.OnRoads(spurGraph, search, (0, 4, 8), (1, 3, 8), (2, 4, 8));
using var spurStops = new NativeList<RoadsideStop>(6, Allocator.Temp);
var localScale = new NetworkScale { Reach = 150, StopSpacing = 95, ChainBudget = 1200 };
StopPlacement.Append(spurChain, spurGraph, search, defaults, localScale, new StopRegistry(), spurStops, 0, new HashSet<int>(), spurDemand);
Check(spurStops.Items.Any(stop => stop.Road == 0) && spurStops.Items.Any(stop => stop.Road == 4) &&
    spurStops.Items.All(stop => stop.Road != 3),
    "a stop on a dead-end branch is omitted when adjacent calls already reach its demand");

var coverage = new JourneyCoverage();
lines.Clear();
lines.Add(new PlannedLine { FirstStop = 0, StopCount = 3, Flow = 20000 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 3, Flow = 10 });
defaults.MaxExpressLines = 0;
var remoteDemand = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 5, To = 7, DirectLength = 200, Day = 120, Observed = 12 }
});
NetworkDesign.Select(graph, search, remoteDemand, lines, timedSites, defaults, scale, 150, 5, new HashSet<int>(), coverage);
Check(lines.Length == 1 && lines[0].FirstStop == 3 && coverage.Planned.Complete && coverage.Planned.Percent == 100f,
    "a route that serves the observed journey wins over an unconnected route with higher corridor activity");
Check(NetworkDesign.MeasureVerified(graph, search, remoteDemand, lines, timedSites,
        new[] { (0, new[] { 100f, 100f, 200f }) }, scale, defaults.MaxDetourRatio, coverage, 150f, 5f, true, 0, out _).Complete &&
    !NetworkDesign.MeasureVerified(graph, search, remoteDemand, lines, timedSites,
        new[] { (0, new[] { 180f, 180f, 200f }) }, scale, defaults.MaxDetourRatio, coverage, 150f, 5f, true, 0, out _).Complete,
    "measured station-to-station distances can invalidate coverage even when a route passed the path audit");
PlannedLine measuredLine = lines[0];
measuredLine.RunningDuration = 1200f;
lines.Clear();
lines.Add(measuredLine);
Check(NetworkDesign.MeasureVerified(graph, search, remoteDemand, lines, timedSites,
        new[] { (0, new[] { 100f, 100f, 200f }) }, scale, defaults.MaxDetourRatio, coverage, 150f, 5f, true, 0,
        out _).Complete && lines[0].DayBuses == 2 && lines[0].CycleMeters == 400f,
    "verified 400 m route remains eligible but a 1200-unit cycle cannot inflate service above two buses");

var town = new RoadGraph(18, 18);
for (int i = 0; i < 17; i++) town.Add(i, i + 1, 100);
using var townSites = SetStops(town, 0, 1, 2, 0, 3, 6, 9);
foreach (int node in new[] { 12, 9, 6, 3 })
{
    RoadsideStop stop = town.Station(node);
    stop.TravelLink = town.FindLink(node, node - 1);
    stop.RoadFraction = 1f;
    townSites.Add(stop);
}
var centerTrip = new RoutedTrip { From = 0, To = 12, DirectLength = 1200, Day = 1500, Observed = 90 };
lines.Clear();
lines.Add(new PlannedLine { StopCount = 3, Flow = 1500 });
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 8, Connector = true, DemandRoute = true, AnchorTrip = centerTrip });
var townTrips = new NativeArray<RoutedTrip>(new[] {
    new RoutedTrip { From = 0, To = 2, DirectLength = 200, Day = 30 },
    centerTrip
});
NetworkDesign.Select(town, search, townTrips, lines, townSites, defaults, scale, 150, 5, new HashSet<int>(), coverage);
Check(lines.Length > 0 && lines[0].Connector && coverage.Planned.Percent > 95,
    "the long connection with the strongest demand is ranked first");

lines.Clear();
centerTrip.To = 16;
centerTrip.DirectLength = 1600;
lines.Add(new PlannedLine { FirstStop = 3, StopCount = 8, Connector = true, DemandRoute = true, AnchorTrip = centerTrip });
var unreachableTownTrips = new NativeArray<RoutedTrip>(new[] { centerTrip });
NetworkDesign.Select(town, search, unreachableTownTrips, lines, townSites, defaults, scale, 150, 5, new HashSet<int>(), coverage);
Check(lines.Length == 0, "a line is not selected when none of its stops serve the recorded destination");

JourneyDemandFixture.Run(); FullSimulation.Run();

Check(RouteQuality.LegLimit(35, 100) < 300 &&
    RouteQuality.NativeLegLimit(180, 180, 100) < 400,
    "an adjacent stop cannot send the bus on a long diversion");
Check(!RouteQuality.AllowsCycle(360, 100, 0, scale, 100) &&
    !RouteQuality.AllowsCycle(850, 300, 150, scale, 100) &&
    RouteQuality.AllowsCycle(800, 350, 0, scale, 100),
    "small circuits and repeated forward driving fail while ordinary round trips pass");
Check(RouteQuality.IsStopDiversion(200, 325, 100) && !RouteQuality.IsStopDiversion(200, 240, 100),
    "the stop filter distinguishes an isolated diversion from an ordinary curb approach");
var candidateSites = new NativeArray<RoadsideStop>(new[] {
    new RoadsideStop { Road = 900, Position = new float3(6400, 0, 0) },
    new RoadsideStop { Road = 901, Position = new float3(6500, 0, 0) },
    new RoadsideStop { Road = 902, Position = new float3(6600, 0, 0) },
    new RoadsideStop { Road = 10, Position = new float3(0, 0, 100) },
    new RoadsideStop { Road = 11, Position = new float3(100, 0, 100) },
    new RoadsideStop { Road = 12, Position = new float3(200, 0, 100) },
    new RoadsideStop { Road = 40, Position = new float3(1200, 0, 1100) },
    new RoadsideStop { Road = 41, Position = new float3(1300, 0, 1100) }
});
var selectedForPlacement = new NativeArray<PlannedLine>(new[] {
    new PlannedLine { FirstStop = 6, StopCount = 2 },
    new PlannedLine { FirstStop = 3, StopCount = 3 }
});
var placedCalls = StopCallIndex.Bind(selectedForPlacement, candidateSites, site => (Site: site, StopId: site.Road + 1000));
Check(placedCalls[0].Select(call => call.Site.Road).SequenceEqual(new[] { 40, 41 }) &&
    placedCalls[1].Select(call => call.StopId).SequenceEqual(new[] { 1010, 1011, 1012 }) &&
    math.distance(placedCalls[1][0].Site.Position, placedCalls[1][1].Site.Position) == 100f &&
    selectedForPlacement[0].FirstStop == 6 && selectedForPlacement[1].FirstStop == 3,
    "reordering and dropping route candidates preserves each physical stop's identity and local geometry");
NativeAuditFixture.Run();
BaselineFixture.Run();

namespace Unity.Collections
{
    public enum Allocator { Temp, Persistent }
    public struct NativeArray<T> : IDisposable
    {
        private readonly T[] _items;
        public NativeArray(T[] items) => _items = items;
        public NativeArray(int size, Allocator allocator) => _items = new T[size];
        public int Length => _items.Length;
        public T this[int index] { get => _items[index]; set => _items[index] = value; }
        public void Dispose() { }
    }
    public struct NativeList<T> : IDisposable
    {
        public readonly List<T> Items;
        public NativeList(int capacity, Allocator allocator) => Items = new List<T>(capacity);
        public int Length => Items.Count;
        public T this[int index] { get => Items[index]; set => Items[index] = value; }
        public void Clear() => Items.Clear();
        public void Add(T item) => Items.Add(item);
        public void RemoveAt(int i) => Items.RemoveAt(i);
        public void RemoveAtSwapBack(int i) { Items[i] = Items[^1]; Items.RemoveAt(Items.Count - 1); }
        public void ResizeUninitialized(int size) { if (size < Items.Count) Items.RemoveRange(size, Items.Count - size); }
        public NativeArray<T> AsArray() => new(Items.ToArray());
        public void Sort(IComparer<T> comparer) => Items.Sort(comparer);
        public void Dispose() { }
    }
}
namespace Unity.Mathematics
{
    public record struct float3(float X, float Y, float Z)
    {
        public float x => X;
        public float y => Y;
        public float z => Z;
        public static float3 operator +(float3 a, float3 b) => new(a.X+b.X, a.Y+b.Y, a.Z+b.Z);
        public static float3 operator -(float3 a, float3 b) => new(a.X-b.X, a.Y-b.Y, a.Z-b.Z);
        public static float3 operator *(float3 point, float value) => new(point.X*value, point.Y*value, point.Z*value);
        public static float3 operator /(float3 point, float value) => point * (1f / value);
    }
    public record struct float4(float3 xyz, float w)
    {
        public static float4 operator +(float4 a, float4 b) => new(a.xyz + b.xyz, a.w + b.w);
    }
    public static class math
    {
        public static float distance(float3 a, float3 b) => MathF.Sqrt(distancesq(a, b));
        public static float distancesq(float3 a, float3 b) => (a.X-b.X)*(a.X-b.X)+(a.Y-b.Y)*(a.Y-b.Y)+(a.Z-b.Z)*(a.Z-b.Z);
        public static float dot(float3 a, float3 b) => a.X*b.X+a.Y*b.Y+a.Z*b.Z;
        public static float max(float a, float b) => MathF.Max(a,b);
        public static float min(float a, float b) => MathF.Min(a,b);
        public static int max(int a, int b) => Math.Max(a,b);
        public static int min(int a, int b) => Math.Min(a,b);
        public static int clamp(int value, int min, int max) => Math.Clamp(value,min,max);
        public static float clamp(float value, float min, float max) => Math.Clamp(value,min,max);
        public static float3 normalizesafe(float3 point)
        {
            float length = distance(default, point);
            return length > 0f ? point / length : default;
        }
        public static float saturate(float value) => Math.Clamp(value, 0, 1);
        public static float ceil(float value) => MathF.Ceiling(value);
        public static float abs(float value) => MathF.Abs(value);
        public static float sign(float value) => MathF.Sign(value);
        public static float sqrt(float value) => MathF.Sqrt(value);
        public static float round(float value) => MathF.Round(value);
    }
}
namespace DemandBusLines.Network
{
    public struct RoadLink { public int To, From, Twin; public float Length, Duration; public bool Open, Highway, Walkable; }
    public struct WalkLink { public int To; public float Length; }
    public struct RoadsideStop { public int Road, TravelLink; public float3 Position, Outward; public float RoadFraction; }
    public sealed class RoadGraph
    {
        private readonly List<RoadLink> links = new();
        private readonly List<int>[] outgoing;
        private readonly List<WalkLink>[] walk;
        private readonly float _nodeSpacing;
        private readonly float3 _shift;
        private readonly Dictionary<int, float3> _positions = new();
        private int[] replayComponents, replayAccess;
        internal StreetAccess[] AccessDetails;
        public bool IsPassengerStreet(int node) => node >= 0 && node < NodeCount;
        internal StreetAccess ResolveStreetAccess(Unity.Entities.Entity building, float3 position, float maxDistance)
        {
            if (AccessDetails?.Length > 0) return AccessDetails[building.Index];
            int node = ResolveBuildingAccess(building, position, maxDistance);
            return node < 0 ? new StreetAccess(-1, 0, AccessKind.NoStreet)
                : new StreetAccess(node, math.distance(position, NodePosition(node)), AccessKind.Frontage);
        }
        public RoadGraph(int roads, int walking, float nodeSpacing = 100, float3 shift = default) { NodeCount = roads; _nodeSpacing = nodeSpacing; _shift = shift; outgoing = Enumerable.Range(0,roads).Select(_=>new List<int>()).ToArray(); walk = Enumerable.Range(0,walking).Select(_=>new List<WalkLink>()).ToArray(); }
        public void Add(int a, int b, float d, bool twoWay = true, bool highway = false)
        {
            int link = links.Count;
            outgoing[a].Add(link);
            outgoing[b].Add(link+1);
            links.Add(new RoadLink { From=a, To=b, Length=d, Open=true, Twin=link+1, Highway=highway, Walkable=!highway });
            links.Add(new RoadLink { From=b, To=a, Length=d, Open=twoWay, Twin=link, Highway=highway, Walkable=!highway });
        }
        public void AddWalk(int a, int b, float d) { walk[a].Add(new WalkLink { To=b, Length=d }); walk[b].Add(new WalkLink { To=a, Length=d }); }
        internal void LoadStreetLinks(RoadLink[] network)
        {
            foreach (RoadLink link in network)
            {
                outgoing[link.From].Add(links.Count);
                links.Add(link);
            }
        }

        internal void LoadReplay(ReplaySnapshot snapshot)
        {
            replayComponents = snapshot.Nodes.Select(node => node.Component).ToArray();
            replayAccess = snapshot.AccessNodes;
            AccessDetails = snapshot.AccessDetails;
            BlockLength = snapshot.Block;
            for (int i = 0; i < snapshot.Nodes.Length; i++)
                SetNodePosition(i, snapshot.Nodes[i].Position);
            for (int i = 0; i < snapshot.Drives.Length; i++)
            {
                ReplaySnapshot.Drive drive = snapshot.Drives[i];
                outgoing[drive.From].Add(i);
                links.Add(new RoadLink { From = drive.From, To = drive.To, Length = drive.Length, Duration = drive.Duration,
                    Open = drive.Open, Highway = drive.Highway, Twin = i ^ 1 });
            }
            foreach (ReplaySnapshot.Walk edge in snapshot.Walks)
                walk[edge.From].Add(new WalkLink { To = edge.To, Length = edge.Length });
        }
        public int NodeCount { get; }
        public int LinkCount => links.Count;
        public int WalkNodeCount => walk.Length;
        public int Degree(int node) => outgoing[node].Count;
        public int LinkAt(int node, int i) => outgoing[node][i];
        public int FindLink(int from, int to) => outgoing[from].FirstOrDefault(i => links[i].To == to && links[i].Open, -1);
        public bool TryStopSite(int node, int prev, int next, float3 demandPosition, out RoadsideStop stop)
        {
            if (SynthesizeReplayStops)
            {
                stop = default;
                if (Degree(node) <= 1) return false;
                RoadsideStop incoming = default, outgoingStop = default;
                bool arrival = prev >= 0 && TryReplayStop(FindLink(prev, node), false, out incoming);
                bool departure = next >= 0 && TryReplayStop(FindLink(node, next), true, out outgoingStop);
                if (departure && (!arrival || math.distancesq(outgoingStop.Position, demandPosition) <=
                    math.distancesq(incoming.Position, demandPosition)))
                {
                    stop = outgoingStop;
                    return true;
                }
                stop = incoming;
                return arrival;
            }
            stop = Station(node);
            if (!DirectionAware) return true;
            int link = next >= 0 ? FindLink(node, next) : FindLink(prev, node);
            if (link < 0) return false;
            RoadLink road = links[link];
            stop.TravelLink = link;
            float fraction = next >= 0 ? 0.08f : 0.92f;
            stop.RoadFraction = (link & 1) == 0 ? fraction : 1f - fraction;
            stop.Position = NodePosition(road.From) + (NodePosition(road.To) - NodePosition(road.From)) * fraction
                + new float3(0, 0, (link & 1) == 0 ? 8 : -8);
            return true;
        }
        public bool SynthesizeReplayStops { get; set; }
        private bool TryReplayStop(int link, bool start, out RoadsideStop site)
        {
            site = default;
            if (link < 0) return false;
            RoadLink road = links[link];
            if (road.Highway || !walk[road.From].Any(edge => edge.To == road.To)) return false;
            float3 from = NodePosition(road.From);
            float3 direction = NodePosition(road.To) - from;
            float horizontal = MathF.Sqrt(direction.X * direction.X + direction.Z * direction.Z);
            if (horizontal < 0.01f) return false;
            float offset = Math.Clamp(10f / road.Length, 0.08f, 0.33f);
            float fraction = start ? offset : 1 - offset;
            var outward = new float3(direction.Z / horizontal, 0, -direction.X / horizontal);
            site = new RoadsideStop
            {
                Road = link & ~1, TravelLink = link,
                RoadFraction = (link & 1) == 0 ? fraction : 1 - fraction,
                Position = from + direction * fraction + outward * 4f, Outward = outward
            };
            return true;
        }
        public bool DirectionAware { get; set; }
        public RoadLink Link(int index) => links[index];
        public void SetNodePosition(int node, float3 position) => _positions[node] = position;
        public float3 NodePosition(int node) => _positions.TryGetValue(node, out float3 position) ? position : _shift + (NodeCount == 8
            ? new(145 * MathF.Cos(MathF.PI * node / 4), 0, 145 * MathF.Sin(MathF.PI * node / 4))
            : new float3(node * _nodeSpacing, 0, 0));
        public int NearestNode(float3 position, float maxDistance, bool requireSidewalk = false) =>
            Enumerable.Range(0, NodeCount).OrderBy(node => math.distancesq(position, NodePosition(node))).FirstOrDefault(-1);
        public float PathLength(NativeList<int> path) => path.Items.Sum(i => links[i].Length);
        public float LinkDuration(int i) => replayComponents == null ? links[i].Length : links[i].Duration;
        public float ChainDuration(NativeList<int> chain)
        {
            float total = 0f;
            for (int i = 1; i < chain.Length; i++) total += LinkDuration(FindLink(chain[i - 1], chain[i]));
            return total;
        }
        public void BuildChain(int start, NativeList<int> path, NativeList<int> chain)
        {
            chain.Clear();
            chain.Add(start);
            foreach (int link in path.Items) chain.Add(links[link].To);
        }
        public int ResolveBuildingAccess(Unity.Entities.Entity building, float3 position, float maxDistance) =>
            replayAccess == null
                ? Enumerable.Range(0, NodeCount).Where(node => math.distance(position, NodePosition(node)) <= maxDistance)
                    .OrderBy(node => math.distancesq(position, NodePosition(node))).FirstOrDefault(-1)
                : replayAccess[building.Index];
        public bool ShareComponent(int from, int to)
        {
            if (replayComponents != null) return replayComponents[from] == replayComponents[to];
            var visited = new HashSet<int> { from };
            var pending = new Queue<int>();
            pending.Enqueue(from);
            while (pending.Count > 0)
            {
                int node = pending.Dequeue();
                if (node == to) return true;
                foreach (int link in outgoing[node])
                    if (visited.Add(links[link].To)) pending.Enqueue(links[link].To);
            }
            return false;
        }
        public int ComponentOf(int node)
        {
            if (replayComponents != null) return replayComponents[node];
            for (int first = 0; first < node; first++)
                if (ShareComponent(first, node)) return first;
            return node;
        }
        public float BlockLength { get; private set; } = 100;
        public float MedianSpeed => 1;
        public bool TryStopRoad(RoadsideStop stop, out int a, out int b, out float length)
        {
            RoadLink link = links[stop.TravelLink & ~1];
            a = link.From;
            b = link.To;
            length = link.Length;
            return true;
        }
        public IEnumerable<WalkLink> WalkFrom(int node) => walk[node];
        public int StopNode(RoadsideStop stop)
        {
            if (replayComponents == null) return stop.Road;
            RoadLink road = links[stop.TravelLink & ~1];
            return stop.RoadFraction < 0.5f ? road.From : road.To;
        }
        public float StopTravelFraction(RoadsideStop stop) => (stop.TravelLink & 1) == 0 ? stop.RoadFraction : 1f - stop.RoadFraction;
        public RoadsideStop Station(int node)
        {
            int next = (node + 1) % NodeCount;
            int link = outgoing[node].FirstOrDefault(i => links[i].To == next, -1);
            float fraction = 0;
            if (link < 0)
            {
                link = links[outgoing[node][0]].Twin;
                fraction = 1;
            }
            return new RoadsideStop { Road = node, Position = NodePosition(node), Outward = new float3(0, 0, 1),
                TravelLink = link, RoadFraction = fraction };
        }
    }
}
namespace DemandBusLines
{
    public class PlannerOptions
    {
        public int MaxExpressLines, MaxBackboneLines = 24, MaxFeederLines = 24, RequestedLines, CoverageTarget = 50;
        public float MaxDetourRatio = 1.7f, MaxRouteOverlap = 0.65f, BackboneFlowShare = 0.02f;
        public bool TimeOfDayFleet = true, BuildFeederLines = true, AdaptiveReplaySpacing;
        public int MaxStopsPerLine = 12, MinStopsPerLine = 5, FeederMinStops = 6;
        public float DeadSpanThreshold = 0.02f, FeederCollectShare = 0.4f, FeederDemandThreshold = 0.01f;
        public float SpacingFactor(float weight) => AdaptiveReplaySpacing ? 2.5f + (0.6f - 2.5f) * math.saturate(weight) : 1f;
    }
    public static class ModEntry { public static readonly LogCapture Log = new(); }
    public class LogCapture { public string Last; public void Info(string message) { Last = message; Console.WriteLine(message); } }
}
namespace DemandBusLines.Planning
{
    public struct NetworkScale { public float Reach, StopSpacing, TransferSnap, ChainBudget, TransferWalk; public bool DirectOnly; }
    public sealed class StopRegistry
    {
        public int Count { get; private set; }
        public RoadsideStop Snap(RoadsideStop stop, float radius) => stop;
        public void Add(RoadsideStop stop) => Count++;
        public void Rollback(int count) => Count = count;
    }
}

namespace Game.Net
{
    [Flags] public enum PedestrianLaneFlags { Crosswalk = 2, AllowMiddle = 4, ForbidTransitTraffic = 32, OnWater = 64 }
}
