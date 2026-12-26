using Game.Common;
using Game.Routes;
using Unity.Entities;
using Unity.Mathematics;

namespace Game.Common { class Updated {} }
namespace Game.Objects { record struct Attached(Entity m_Parent); }
namespace Game.Routes
{
    class BusStop {}
    record struct ConnectedRoute(Entity m_Waypoint);
    enum RouteOption { Inactive }
    static class RouteUtils
    {
        public static bool CheckOption(Route route, RouteOption option) =>
            (route.m_OptionMask & (1u << (int)option)) != 0;
    }
}

namespace Unity.Mathematics
{
    #pragma warning disable CS8981
    partial class math
    {
        public static float distancesq(float3 a, float3 b) =>
            (a.x-b.x)*(a.x-b.x)+(a.y-b.y)*(a.y-b.y)+(a.z-b.z)*(a.z-b.z);
    }
}

namespace DemandBusLines.Planning
{
    enum PlannerStatus { ExistingNetwork }

    public partial class PlannerSystem
    {
        private sealed class FakeWriter
        {
            private readonly EntityManager _manager;
            internal FakeWriter(EntityManager manager) => _manager = manager;
            internal void RefreshPassengerPaths(Entity route) {}
            internal bool HasBoardingStops(Entity route) => true;
            internal void Retire(Entity route) => _manager.AddComponent<Deleted>(route);
        }
        private sealed class FakeStopWriter
        {
            internal readonly Dictionary<Entity,(Entity Road, float3 Position)> ConfirmedStops = new();
            internal void SnapshotPlacements(Dictionary<Entity,(Entity Road, float3 Position)> output)
            {
                foreach (var entry in ConfirmedStops) output[entry.Key] = entry.Value;
            }
            internal void RemoveUnusedAuditStops(HashSet<Entity> kept) {}
        }
        private readonly FakeStopWriter _stopWriter = new();
        private readonly FakeStopWriter _repairWriter = new();
        private FakeWriter _writer => new(EntityManager);
        private bool _applyPreview => false;
        private PlannerStatus Status { get; set; }
        private string _swapNotice;
        private Entity _failedRoute, _routingRoute;
        private void Notify(string zh, string en, params object[] values) {}
        private void NotifyAction(string key) => _swapNotice = key;
        private void ResetPreview() {}
        private int Fault(Entity route, out int leg, out bool routing)
        {
            leg = 0;
            routing = route == _routingRoute;
            return route == _failedRoute ? 1 : 0;
        }

        private static void CheckStopRecovery(uint profile)
        {
            foreach(string mode in new[]{"keep","undo","claimed","moved","reattached","aborted"})
            {
                var city=new PlannerSystem();
                var old=new Entity(1);var next=new Entity(5);var station=new Entity(6);var other=new Entity(8);
                city.EntityManager.Points.Add(new(new(10)));city.EntityManager.Points.Add(new(new(20)));
                city._emitted.Add(old);city._servicePlans[old]=profile;city.TrackGeneratedRoute(old);
                city._stopWriter.ConfirmedStops[other]=(new Entity(7),new float3(8,0,2));
                city._repairWriter.ConfirmedStops[station]=(new Entity(7),new float3(106,0,2));
                if(mode!="aborted")
                {
                    city._servicePlans[next]=profile;
                    city.InstallBatch(city._emitted.ToArray(),new(){next},true,new(){station,other},new(){old},true);
                    city._trialKind=EvolutionRules.Repair;city._trialOldCount=1;city._trialNewCount=1;
                    city._repairWriter.ConfirmedStops.Clear();
                }
                var bytes=new Buffer();city.Serialize(bytes);
                var r=new PlannerSystem();r.Deserialize(bytes);bytes.Done();
                var savedStation=new Entity(106);
                if(mode=="aborted")
                {
                    if(r.PendingSwap || !r._orphanCheck.ContainsKey(savedStation))throw new Exception("lost provisional platform on save");
                }
                else
                {
                    if(r._swapStops.Count!=1 || !r._swapStops.ContainsKey(savedStation))throw new Exception("platform ownership crossed batches");
                    r.EntityManager.SetComponentData(new(101),new(InactiveBit));
                    r.EntityManager.Points.Add(new(new(110)));r.EntityManager.Points.Add(new(new(120)));
                    r._emitted.Add(new(105));r.RestoreRouteOwnership();r.ResolveSwap(mode=="keep");
                }
                if(mode=="claimed")r.EntityManager.Uses.Add(new(new(999)));
                if(mode=="moved")r._orphanCheck[savedStation]=(new(107),new(0,0,0));
                r.EntityManager.Parent=new(mode=="reattached"?108:107);
                r.CleanAbandonedStops();
                if(r.EntityManager.HasComponent<Deleted>(savedStation)!=(mode=="undo"||mode=="aborted") ||
                    r.EntityManager.HasComponent<Deleted>(new(108)))throw new Exception("unsafe cleanup "+mode);
            }
            Console.WriteLine("PASS repair platform ownership, cancel-save-reload, rollback, keep, moved, reattached and shared platforms");
        }

        private static void CheckSwap(uint profile)
        {
            foreach (bool keep in new[] {false, true})
            {
                var city = new PlannerSystem();
                var old = new Entity(1);
                var locked = new Entity(2);
                var fresh = new Entity(5);
                var station = new Entity(6);
                city.EntityManager.Points.Add(new(new(10)));
                city.EntityManager.Points.Add(new(new(20)));
                city._emitted.AddRange(new[] {old, locked});
                foreach (var route in city._emitted)
                {
                    city._servicePlans[route] = profile;
                    city.TrackGeneratedRoute(route);
                }
                city.SetRouteControl(2, 1, "locked", 1);
                city._servicePlans[fresh] = profile;
                city._stopWriter.ConfirmedStops[station] = (new Entity(7), new float3(40, 50, 60));
                city.InstallBatch(city._emitted.ToArray(), new() {fresh}, true, new() {station});
                if (!city.IsSwapBackup(old) || city.IsSwapBackup(locked) || city.SwapNewCount != 1 ||
                    city._emitted.Contains(old) || !city._emitted.Contains(locked) ||
                    !RouteUtils.CheckOption(city.EntityManager.GetComponentData<Route>(old), RouteOption.Inactive))
                    throw new Exception("replacement did not isolate the locked and off-duty routes");

                var bytes = new Buffer();
                city.Serialize(bytes);
                var restored = new PlannerSystem();
                restored.Deserialize(bytes);
                bytes.Done();
                var backup = new Entity(101);
                var next = new Entity(105);
                restored.EntityManager.SetComponentData(backup, new(InactiveBit));
                restored.EntityManager.Points.Add(new(new(110)));
                restored.EntityManager.Points.Add(new(new(120)));
                restored._emitted.AddRange(new[] {new Entity(102), next});
                restored.RestoreRouteOwnership();
                if (restored.SwapOldCount != 1 || !restored.IsSwapBackup(backup) ||
                    !restored._swapNew.Contains(next) || restored._swapStops[new Entity(106)].Road.Id != 107 ||
                    restored.IsProtectedRoute(backup) || !restored.IsProtectedRoute(new Entity(102)))
                    throw new Exception("invalid replacement state after load");
                restored.ResolveSwap(keep);
                Entity retained = keep ? next : backup;
                Entity retired = keep ? backup : next;
                if (restored.PendingSwap || restored._emitted.Count != 2 ||
                    !restored._emitted.Contains(retained) || !restored._emitted.Contains(new(102)) ||
                    !restored.Live(retained) || restored.Live(retired) || restored._controls.ContainsKey(retired) ||
                    restored._servicePlans.ContainsKey(retired) || !restored._servicePlans.ContainsKey(retained) ||
                    restored._orphanCheck.Count != (keep ? 0 : 1) ||
                    RouteUtils.CheckOption(restored.EntityManager.GetComponentData<Route>(retained), RouteOption.Inactive))
                    throw new Exception("replacement outcome or restored service incorrect");
            }
            foreach (string fault in new[] { "broken", "routing", "inactive", "deleted", "missing" })
            {
                var city = new PlannerSystem();
                var old = new Entity(1);
                var first = new Entity(5);
                var second = new Entity(6);
                city.EntityManager.Points.Add(new(new(10)));
                city.EntityManager.Points.Add(new(new(20)));
                city._emitted.Add(old);
                city._servicePlans[old] = city._servicePlans[first] = city._servicePlans[second] = profile;
                city.TrackGeneratedRoute(old);
                city.InstallBatch(city._emitted.ToArray(), new() { first, second }, true, new());
                city._trialKind = EvolutionRules.Split;
                city._trialOldCount = 1;
                city._trialNewCount = 2;
                city.RequestSwapDecision(true);
                if (city._resolveSwap != true) throw new Exception("Could not queue a healthy keep action.");
                switch (fault)
                {
                    case "broken": city._failedRoute = second; break;
                    case "routing": city._routingRoute = second; break;
                    case "inactive": city.EntityManager.SetComponentData(second, new(InactiveBit)); break;
                    case "deleted": city.EntityManager.AddComponent<Deleted>(second); break;
                    case "missing": city._swapNew.Remove(second); break;
                }
                int revision = city.SwapRevision;
                city.ResolveSwap(true);
                string expected = fault == "routing" ? "swapKeepRouting" : "swapKeepBroken";
                if (!city.PendingSwap || !city.Live(old) || !city.IsSwapBackup(old) ||
                    city.SwapRevision != revision || city._resolveSwap.HasValue || city._swapNotice != expected)
                    throw new Exception("Unsafe retention after " + fault);
                if (fault == "routing")
                {
                    city._routingRoute = Entity.Null;
                    city.ResolveSwap(true);
                    if (city.PendingSwap || city.Live(old)) throw new Exception("Recovered replacement could not be kept.");
                }
                else
                {
                    city.ResolveSwap(false);
                    if (city.PendingSwap || !city.Live(old) || !city._emitted.Contains(old))
                        throw new Exception("Previous service could not be restored after " + fault);
                }
            }
            Console.WriteLine("PASS keep rechecks faults, routing, inactive and missing replacement lines before retirement");
            Console.WriteLine("PASS pending replacement save/load, protected line, keep/undo and orphan stop tracking");
        }
    }
}
