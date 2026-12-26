using Unity.Entities;
using Unity.Mathematics;
using Colossal.Serialization.Entities;
using DemandBusLines.Demand;
using DemandBusLines.Planning;
using DemandBusLines.Writing;
using DemandBusLines;
namespace Game.Serialization { }
namespace Game.Buildings { class Building{} }
namespace Game.Objects { record struct Transform(float3 m_Position); }
namespace Game.Routes {
 public record struct Route(uint m_OptionMask);
 public record struct RouteWaypoint(Entity m_Waypoint);
 public record struct Position(float3 m_Position);
 public record struct Connected(Entity m_Connected);
}
namespace Colossal.Entities {}
namespace Game.Common { class Deleted{} }
namespace UnityEngine.Scripting{class PreserveAttribute:Attribute{}}
namespace Unity.Entities{
 public record struct Entity(int Id){public static Entity Null=>new(0);public int Index=>Id;public int Version=>1;}
 public class DynamicBuffer<T>:List<T>{public int Length=>Count;}
 public class EntityManager{
  public DynamicBuffer<Game.Routes.RouteWaypoint> Points=new();
  internal DynamicBuffer<Game.Routes.ConnectedRoute> Uses=new();
  public Entity Parent=new(7);
  private readonly Dictionary<Entity, Game.Routes.Route> native=new();
  private readonly HashSet<Entity> deleted=new(){new Entity(103)};
  public bool Exists(Entity e)=>e.Id>0;
  public bool TryGetBuffer<T>(Entity e,bool ro,out DynamicBuffer<T> points){
   points=Points as DynamicBuffer<T> ?? Uses as DynamicBuffer<T>;return points!=null;
  }
  public bool TryGetComponent<T>(Entity e,out T value){
   value=typeof(T)==typeof(Game.Objects.Attached)?(T)(object)new Game.Objects.Attached(Parent):typeof(T)==typeof(Game.Routes.Connected)?(T)(object)new Game.Routes.Connected(e):GetComponentData<T>(e);
   return Exists(e);
  }
  public void SetComponentData(Entity route,Game.Routes.Route data)=>native[route]=data;
  public void AddComponent<T>(Entity route){if(typeof(T)==typeof(Game.Common.Deleted))deleted.Add(route);}
  public bool HasComponent<T>(Entity e)=>typeof(T)==typeof(Game.Common.Deleted)?deleted.Contains(e):e.Id>0;
  public T GetComponentData<T>(Entity e)=>typeof(T)==typeof(Game.Objects.Transform)?(T)(object)new Game.Objects.Transform(new(e.Id,0,2)):
   typeof(T)==typeof(Game.Routes.Route)?(T)(object)native.GetValueOrDefault(e):default;
 }
}
namespace Unity.Mathematics{
 public record struct float3(float x,float y,float z);
 #pragma warning disable CS8981
  partial class math{public static float max(float a,float b)=>Math.Max(a,b);public static int clamp(int x,int l,int r)=>Math.Clamp(x,l,r);}
}
namespace Colossal.Serialization.Entities{
 public interface IDefaultSerializable{}
 public class Context{}
 public interface IReader{void Read<T>(out T value);}
 public interface IWriter{void Write<T>(T value);}
}
class Buffer:IReader,IWriter{
 Queue<object> q=new();
 public void Write<T>(T value)=>q.Enqueue(value);
 public void Read<T>(out T value){
  object item=q.Dequeue();
  if(item is Entity e) item=e.Id==4||e.Id==0?Entity.Null:new Entity(e.Id+100);
  value=(T)item;
 }
 public void Done(){if(q.Count!=0)throw new Exception("Unread data");}
 public void LegacyFour(){
    var entries=q.ToArray();
    if((int)entries[0]!=7||(int)entries[^3]!=0)throw new Exception("legacy test needs no operations entries");
    q=new Queue<object>(entries.Take(entries.Length-11));q.Dequeue();
    q=new Queue<object>(new object[]{4}.Concat(q));
 }
}
namespace DemandBusLines.Writing{class LineWriter{public const uint OwnedMarker=1u<<31,PendingMarker=1u<<28,AuditedMarker=1u<<29;}}
namespace DemandBusLines {
 class ModEntry{public static ModEntry Log=new();public void Info(string s){}public void Warn(string s){}
    public static PlannerOptions Options=new();public static PlannerSystem Planner;}
}
namespace DemandBusLines.Demand{
 public partial class DemandSampler{
  internal JourneyHistory _journeys=new();
  internal DemandSampler _simulation=>this;
  internal uint frameIndex;
 }
}
namespace DemandBusLines.Planning{
 record struct PlannedLine(int DayBuses,int NightBuses);
  class Bag:List<Entity>{
    public bool IsCreated=>true;public int Length=>Count;
    public Bag AsArray()=>this;
    public void RemoveAtSwapBack(int index){this[index]=this[Count-1];RemoveAt(Count-1);}
  }
 public partial class PlannerSystem{
  Bag _emitted=new(); bool _needsReclaim;
  List<KeyValuePair<Entity,int>> _pendingRoutes=new();
  EntityManager EntityManager=new();
   bool IsBusy=>false;
   void RestoreActiveFleetTarget(){}
  public static void Check(){
    var p=new PlannerSystem();
    var profile=ServiceProfile.Encode(new PlannedLine(13,4));
    p._emitted.Add(new(1));p._servicePlans.Add(new(1),profile);p._pendingRoutes.Add(new(new(7),2));
    p.SetCapacityHold(new(1),true);
    if(!p.IsCapacityHeld(new(1)) || ServiceProfile.Decode(p._servicePlans[new(1)],true)!=4)
        throw new Exception("hold lost the schedule");
    var heldSave=new Buffer();p.Serialize(heldSave);
    var heldCity=new PlannerSystem();heldCity.Deserialize(heldSave);heldSave.Done();
    if(!heldCity.IsCapacityHeld(new(101)))throw new Exception("missing hold after reload");
    heldCity.EntityManager.SetComponentData(new(101),new Game.Routes.Route(InactiveBit));
    heldCity.SetCapacityHold(new(101),false);
    if(heldCity.IsCapacityHeld(new(101))||heldCity.EntityManager.GetComponentData<Game.Routes.Route>(new(101)).m_OptionMask!=0)
        throw new Exception("resume failed");
    p.SetCapacityHold(new(1),false);
    p.EntityManager.SetComponentData(new(1),new Game.Routes.Route(InactiveBit));
    p.SetCapacityHold(new(1),true);p.SetCapacityHold(new(1),false);
    if(p.IsCapacityHeld(new(1))||p.EntityManager.GetComponentData<Game.Routes.Route>(new(1)).m_OptionMask!=InactiveBit)
        throw new Exception("manual closure overwritten");
    p.EntityManager.SetComponentData(new(1),new Game.Routes.Route(0));
    Console.WriteLine("PASS depot hold persists, resumes after reload and respects manual closures");
    var v4=new Buffer();p.Serialize(v4);v4.LegacyFour();
    var prior=new PlannerSystem();prior.Deserialize(v4);v4.Done();
    if(prior._ops.Balance || prior._ops.Withdraw || prior._ops.Review!=0 || prior.PlanFor(new(101),0)!=profile)
        throw new Exception("unsafe v4 defaults");
    Console.WriteLine("PASS v4 migration preserves service and starts new automatic features disabled");
    var v5Ops=new Buffer();
    v5Ops.Write(17);v5Ops.Write(2);v5Ops.Write(24);v5Ops.Write(12);v5Ops.Write(10);v5Ops.Write(1);
    v5Ops.Write(true);v5Ops.Write(false);v5Ops.Write(1);
    v5Ops.Write(new Entity(1));v5Ops.Write(2);v5Ops.Write(1);v5Ops.Write(false);v5Ops.Write(true);
    v5Ops.Write(12);v5Ops.Write(false);v5Ops.Write(1);v5Ops.Write(1);v5Ops.Write(3);
    var currentOps=new CityOperations{PeakLimit=67,QueueLimit=85};
    var reviewData=new Buffer();
    currentOps.Save(reviewData,e=>true);
    var savedOps=new CityOperations();savedOps.Load(reviewData,true,true);reviewData.Done();
    if(savedOps.PeakLimit!=67||savedOps.QueueLimit!=85)throw new Exception("review setting round trip");
    var priorOps=new CityOperations();priorOps.Load(v5Ops,false);v5Ops.Done();
    if(priorOps.Price!=17 || !priorOps.Balance || priorOps.For(new(101)).FleetLimit!=0 ||
        !priorOps.For(new(101)).OwnPrice || priorOps.For(new(101)).Readings.Single()!=3)
        throw new Exception("v5 fleet upgrade");
    Console.WriteLine("PASS v5 operations retain previous settings with no player fleet cap");
    p._ops.Price=15;p._ops.Review=3;p._ops.Withdraw=true;p._ops.Balance=true;
    var usage=p._ops.For(new(1));usage.OwnPrice=true;usage.Mode=1;usage.Priority=3;
    usage.FleetLimit=85;usage.RememberLoad(112,7,240);usage.RememberLoad(113,7,12);
    for(uint i=1;i<=127;i++)usage.Observe(i*2048,24,12,10,4,100,0,true,false);
    if(usage.Low||usage.Ready)throw new Exception("short review");
    usage.Observe(128*2048,24,12,10,4,100,0,true,false);
    if(!usage.Low || usage.Mean!=4)throw new Exception("long low ridership");
    usage.Observe(129*2048,24,12,10,50,100,0,true,false);
    if(usage.Low)throw new Exception("peak");
    usage.Observe(130*2048,24,12,10,0,0,0,false,false);
    if(usage.Ready||usage.Low)throw new Exception("missing capacity");
    var same=new LineUsage{Grace=12};
    for(uint i=1;i<=11;i++)if(same.ReviewAlternative(new(7),2048*i))throw new Exception("too early");
    if(!same.ReviewAlternative(new(7),2048*12)||same.ReviewAlternative(new(8),2048*13))throw new Exception("replacement continuity");
    same.ReviewAlternative(new(8),2048*13);
    if(same.CoveredReadings!=1)throw new Exception("same frame counted twice");
    var queue=new LineUsage();
    for(uint i=1;i<=32;i++)queue.Observe(i*2048,6,0,10,1,90,4,true,true);
    if(queue.Low)throw new Exception("stranded passengers");
    Console.WriteLine("PASS replacement must remain identical for twelve distinct checks, queues protect service");
    var calls=new Entity[]{new(1),new(2),new(3)};
    queue.Recheck(6,0,10,0,100);
    if(!queue.Low || queue.QueuePercent!=100)throw new Exception("player-defined queue allowance");
    queue.Recheck(6,0,10,0,99);
    if(queue.Low)throw new Exception("queue threshold");
    Console.WriteLine("PASS player-defined peak and queue limits and save round trip");
    if(!CityOperations.Covers(calls,new Entity[]{new(3),new(1),new(4),new(2)})||
        CityOperations.Covers(calls,new Entity[]{new(3),new(2),new(1)})||
        CityOperations.Covers(calls,new Entity[]{new(1),new(4),new(3)}))throw new Exception("unsafe retirement");
    Console.WriteLine("PASS valid operating time, low nonzero demand, peak and missing-data safety, directional alternatives");
    var b=new Buffer();p.Serialize(b);
    var r=new PlannerSystem();r.Deserialize(b);b.Done();
    if(r._ops.Price!=15||!r._ops.Balance||!r._ops.Withdraw||r._ops.Review!=3||
        r._ops.For(new(101)).FleetLimit!=85 || !r._ops.For(new(101)).ReadYesterday(113,7,out int yesterday) || yesterday!=240 ||
        r._ops.For(new(101)).ReadYesterday(115,7,out _) || !r._ops.For(new(101)).OwnPrice||r._ops.For(new(101)).Mode!=1||r._ops.For(new(101)).Priority!=3||r._ops.For(new(101)).Readings.Count!=129)
        throw new Exception("ops save");
    Console.WriteLine("PASS operations options, price exceptions, history and remapped per-line choices");
    if(!r.IsOwned(new(101),0)||r.IsOwned(new(88),0)||r.IsOwned(new(88),LineWriter.OwnedMarker)||
       !r.IsOwned(new(80),LineWriter.AuditedMarker|LineWriter.OwnedMarker|profile)||
       !r._savedDrafts.SetEquals(new[]{new Entity(107)})||r.PlanFor(new(101),0)!=profile)throw new Exception("lost fleet or bad ownership");
    r._needsReclaim=true;r.Serialize(b);
    var c=new PlannerSystem();c.Deserialize(b);b.Done();
    if(c.PlanFor(new(201),0)!=profile||!c._savedDrafts.Contains(new(207)))throw new Exception("resave");
    r.SetDefaults(new()); if(r.IsOwned(new(101),0)||r.IsOwned(new(107),0))throw new Exception("stale city");
    Console.WriteLine("PASS owner and fleet after policy reset, conservative legacy markers, separate drafts, immediate resave and city switch");
     CheckOperations(profile);
     CheckSwap(profile);
     CheckEvolution(profile);
     CheckStopRecovery(profile);
     CheckPreferences();
     CheckNames(profile);
  }

   static void CheckOperations(uint profile){
     var p=new PlannerSystem();
     var a=new Entity(1);var backup=new Entity(2);
     p._emitted.Add(a);p._swapOld[backup]=false;
     p._servicePlans[a]=profile;p._servicePlans[backup]=profile;
     p.EntityManager.Points.Add(new(new(10)));p.EntityManager.Points.Add(new(new(20)));
     p.TrackGeneratedRoute(a);p.TrackGeneratedRoute(backup);
     if(p.AutoRepair||p.AutoExpand||p.AutoSuggest||p.DeepDiagnostics||p.FleetModeFor(a,false)!=AdaptiveFleet)
       throw new Exception("unsafe defaults");
     if(p.SetAutomation("fleetMode",3)||p.SetAutomation("autoRepair",2)||p.SetRouteControl(1,2,"release",1))
       throw new Exception("invalid automation input accepted");
     p.SetAutomation("fleetMode",0);p.SetAutomation("autoRepair",1);
     p.SetAutomation("autoSuggest",1);p.SetAutomation("autoExpand",1);p.SetAutomation("deepDiagnostics",1);
     if(p.FleetModeFor(a,false)!=ManualFleet)throw new Exception("manual city override");
     p.SetRouteControl(1,1,"fleetMode",1);
     if(p.FleetModeFor(a,false)!=BaselineFleet||p.FleetModeFor(a,true)!=ManualFleet)throw new Exception("policy priority");
     p.SetRouteControl(1,1,"locked",1);
     if(p.SetRouteControl(1,1,"fleetMode",2))throw new Exception("locked service mode changed");
     if(p.FleetModeFor(a,false)!=ManualFleet)throw new Exception("lock must freeze fleet");
     for(int i=0;i<13;i++)p.RecordOperation(a,new OperationSample{
       Aboard=i==0?500:i,Waiting=i,Running=true,Vehicles=3,Target=4,Crowded=i>=10,Wait=2.2f});
     var buffer=new Buffer();p.Serialize(buffer);
     var r=new PlannerSystem();r.Deserialize(buffer);buffer.Done();
     var line=new Entity(101);
     r._emitted.Add(line);
     r.EntityManager.Points.Add(new(new(110)));r.EntityManager.Points.Add(new(new(120)));
     r.RestoreRouteOwnership();
     var history=r._controls[line].History;
     if(r.DeepDiagnostics||!r.AutoSuggest||!r.AutoRepair||!r.AutoExpand||r._cityFleetMode!=0||
       !r._servicePlans.ContainsKey(new(102))||!r._controls.ContainsKey(new(102))||r.ProtectedLineCount()!=1||
       history.Recent.Count!=12||history.PeakAboard!=12||history.PeakWaiting!=12||history.BusySamples!=3||
       history.Latest.Target!=4||history.Snapshot().Length!=12)
       throw new Exception("city settings, lock, rolling samples or backup lost");
     r.SetRouteControl(101,1,"locked",0);
     if(r.IsProtectedRoute(line)||r.FleetModeFor(line,false)!=BaselineFleet)throw new Exception("remap false positive");
     r.EntityManager.Points.Reverse();
     if(!r.IsProtectedRoute(line)||r.FleetModeFor(line,false)!=ManualFleet)throw new Exception("edit unprotected");
     r.SetRouteControl(101,1,"acceptEdits",1);
     if(r.IsProtectedRoute(line))throw new Exception("approval not remembered");
     for(int i=0;i<4;i++)r.RecordOperation(line,new OperationSample{Running=true,Vehicles=1});
     if(history.ZeroSamples!=4||history.BusySamples!=0)throw new Exception("zero samples");
     r.RecordOperation(line,new OperationSample{Running=false,Vehicles=1});
     if(history.ZeroSamples!=0)throw new Exception("off duty counted as empty");
     var priceRequest=new ServiceRequest("price",0,uint.MaxValue-32);
     if(priceRequest.Check(4,false,4,0,8)!="servicePending"||priceRequest.Check(4,false,4,0,0)!="fareApplied"||
        priceRequest.Check(2049,false,4,0,8)!="serviceUnconfirmed")throw new Exception("fare acknowledgement");
     var countRequest=new ServiceRequest("count",10,0);
     if(countRequest.Check(1,false,10,0,0)!="servicePending"||countRequest.Check(1,true,10,0,0)!="fleetApplied"||
        new ServiceRequest("releaseCount",0,0).Check(3,false,10,0,0)!="fleetReleased")throw new Exception("fleet acknowledgement");
     Console.WriteLine("PASS native setting confirmation: separate policy, charged fare, timeout and wraparound");
     uint tick=0;
     int CheckQuiet(bool quiet=true,int fleet=12,bool night=false,int floor=4)=>
        history.DemandFloor(12,night,tick+=2048,quiet,fleet,floor);
     for(int i=1;i<8;i++)if(CheckQuiet()!=12)throw new Exception("early cut");
     if(CheckQuiet()!=9||CheckQuiet(true,9)!=9||CheckQuiet(true,9,true)!=12)throw new Exception("cut or period change");
     for(int i=0;i<8;i++)if(CheckQuiet(true,3)!=12)throw new Exception("under-supplied line cut");
     for(int i=0;i<8;i++)CheckQuiet();
     if(CheckQuiet(true,12,false,11)!=11||CheckQuiet(false)!=12)throw new Exception("frequency floor or demand restoration");
     for(int i=0;i<7;i++)CheckQuiet();
     tick+=2048;
     if(CheckQuiet()!=12)throw new Exception("gap ignored");
     Console.WriteLine("PASS adaptive fleet: eight healthy readings, floor, shortfall, restoration, time gap and period change");
     if(r.SetRouteControl(101,1,"release",1))throw new Exception("handoff allowed during replacement");
     r.ResetSwap();
     r.EntityManager.SetComponentData(line,new(LineWriter.OwnedMarker|LineWriter.AuditedMarker|profile|5u));
     if(!r.SetRouteControl(101,1,"release",1)||!r.IsProtectedRoute(line))throw new Exception("handoff guard");
     var queuedSave=new Buffer();
     r.Serialize(queuedSave);
     var queuedLoad=new PlannerSystem();
     queuedLoad.Deserialize(queuedSave);
     queuedSave.Done();
     if(queuedLoad._handoffs.Count!=1||!queuedLoad._servicePlans.ContainsKey(queuedLoad._handoffs.First()))
        throw new Exception("pending handoff lost on immediate save");
     Console.WriteLine("PASS pending player handoff survives an immediate save and remapping");
     r.FlushOwnershipChanges();
     uint nativeMask=r.EntityManager.GetComponentData<Game.Routes.Route>(line).m_OptionMask;
     if(r._emitted.Count!=0||r._controls.ContainsKey(line)||r.IsOwned(line,nativeMask)||
       nativeMask!=5u)throw new Exception("native handoff");
     buffer.Write(1);buffer.Write(1);buffer.Write(a);buffer.Write(profile);buffer.Write(0);
     r.Deserialize(buffer);buffer.Done();
     if(!r.IsOwned(line,0)||r.AutoSuggest||r.AutoRepair||r.AutoExpand||r._controls.Count!=0||r.PendingSwap)
       throw new Exception("legacy migration or city reset");
     r.SetDefaults(new());
     if(r._cityFleetMode!=AdaptiveFleet||r._servicePlans.Count!=0)throw new Exception("new city leak");
     Console.WriteLine("PASS mode precedence, stale handles, remapped stop edits, city flags, bounded history, backup, handoff and v1 migration");
   }
 }
}
class Program{
 static JourneyEndpoint End(int id)=>new(){Building=new(id)};
 static void Main(){
  var sampler=new DemandSampler {frameIndex=400000};
  var h=sampler._journeys;
  h.Begin(120000);h.Observe(new(6),End(2),End(1),8,false);h.End();
  h.Begin(399500);h.Observe(new(5),End(1),End(2),8,true);h.End();
  h.Begin(399800);h.Observe(new(11),End(1),End(3),3,false);h.Observe(new(12),End(1),End(4),5,true);h.End();
  if(h.Count!=3)throw new Exception("precondition");
  var b=new Buffer();sampler.Serialize(b);
  var r=new DemandSampler();r.Deserialize(b);b.Done();var x=r._journeys;
  x.AfterLoad(new(),50);
  var m=new OdMatrix();x.AddTo(m,50,p=>p);
  if(x.Count!=1||x.ScanCount!=2||x.ObservedMinutes<1.6f||m.ObservedWeight!=8||m.Pairs.Single().ObservedNight!=1||
     m.Pairs.Single().Origin.Position.x!=101||m.Pairs.Single().Destination.Building.Id!=102)throw new Exception("trip restore");
  if(x.Begin(60)||!x.Begin(110))throw new Exception("scan times");
  x.Observe(new(105),End(101),End(102),8,true);x.End();
  if(x.Count!=1)throw new Exception("duplicate journey");
  x.Begin(50+GameUnits.TicksPerDay-501);x.End();
  if(x.Count!=1)throw new Exception("early expiry");
  x.Begin(50+GameUnits.TicksPerDay);x.End();
  if(x.Count!=0)throw new Exception("late expiry");
  sampler.Serialize(b);r.Deserialize(b);r.SetDefaults(new());x.AfterLoad(new(),2);
  if(x.Count!=0||x.ScanCount!=0)throw new Exception("history crossed cities");
  Console.WriteLine("PASS remapped buildings, changed frame base, demolished/missing endpoints, purpose, night, deduplication, one day expiry and clean city");
  PlannerSystem.Check();
 }
}
