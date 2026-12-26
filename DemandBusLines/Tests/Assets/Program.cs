using DemandBusLines.Writing;
using Unity.Entities;
using Game.Prefabs;
using Game.Net;
using Game.Objects;

var db = new PrefabSystem();
var em = new EntityManager();
var asset = new Entity(8);
void Expect(bool expected, string name)
{
    if (AssetAvailability.Usable(em,db,asset)!=expected) throw new Exception(name);
    Console.WriteLine("PASS asset eligibility: "+name);
}
Expect(true,"registered and available");
em.Present.Add(typeof(PlaceholderObjectData));
Expect(false,"placeholder prefab, even when loaded and unlocked");
em.Present.Remove(typeof(PlaceholderObjectData));
Expect(true,"concrete variant, including subscribed content");
em.Enabled=false;
Expect(false,"disabled prefab");
em.Enabled=true;
if (AssetAvailability.Key(asset) != "8:1" || AssetAvailability.Key(new Entity(8,2)) == AssetAvailability.Key(asset))
    throw new Exception("versioned identifier");
em.Present.Add(typeof(Locked));
Expect(true,"unlocked prefab still has disabled lock component");
em.Locked=true;
Expect(false,"active lock");
em.Locked=false;
db.Available=false;
Expect(false,"unavailable content");
db.Available=true;
db.Source.active=false;
Expect(false,"inactive asset");
db.Source.active=true;
db.Registered=new Entity(9);
Expect(false,"replaced registration");
db.Registered=asset;
em.Present.Add(typeof(Game.Common.Deleted));
Expect(false,"deleted");
em.Present.Clear();
em.Present.Add(typeof(Game.Tools.Temp));
Expect(false,"temporary");
em.Present.Clear();
db.Missing=true;
Expect(false,"missing");
db.Missing=false;
db.Throw=true;
Expect(false,"bad metadata");
var models=new Dictionary<string,Entity>{{"8:1",asset},{"9:1",new Entity(9)}};
if(AssetAvailability.Resolve(Array.Empty<string>(),models,out _) ||
   AssetAvailability.Resolve(null,models,out _) ||
   !AssetAvailability.Resolve(new[]{"8:1","9:1","8:1"},models,out var chosen) ||
   !chosen.SequenceEqual(new[]{asset,new Entity(9)}) ||
   AssetAvailability.Resolve(new[]{"8:1","9:2"},models,out var stale) || stale!=null ||
   AssetAvailability.Resolve(new[]{""},models,out _))throw new Exception("selection");
Console.WriteLine("PASS vehicle selection, duplicates, invalid IDs and stale versions");
if (AssetAvailability.SupportsDepotEnergy(2,1) || !AssetAvailability.SupportsDepotEnergy(2,3) ||
    !AssetAvailability.SupportsDepotEnergy(0,1))
    throw new Exception("Native dispatch energy matching.");
var original = new[]{new Entity(8),new Entity(9)};
var other = new[]{new Entity(9),new Entity(10)};
if (!AssetAvailability.SharedVehicleModels(original,other).SequenceEqual(new[]{new Entity(9)}) ||
    !AssetAvailability.SharedVehicleModels(original,null).SequenceEqual(original) ||
    AssetAvailability.SharedVehicleModels(null,null)!=null ||
    AssetAvailability.SharedVehicleModels(original,new[]{new Entity(9,2)}).Length!=0)
    throw new Exception("Trial inherits original models and incompatible merges are refused.");
Console.WriteLine("PASS mixed depot energy matching and inherited trial and merge models");
if (AssetAvailability.StopPlacementEvidence(1,1,false)!=1 ||
    AssetAvailability.StopPlacementEvidence(0,0,false)!=0 ||
    AssetAvailability.StopPlacementEvidence(4,0,true)!=2 ||
    AssetAvailability.StopPlacementEvidence(17,1,true)!=0)
    throw new Exception("Unsafe stop placement evidence");
Console.WriteLine("PASS native stop recognition accepts small aligned position changes and prefers a nearby native seed");
if (!AssetAvailability.ShouldRetryStop(true,true,false,1) ||
    !AssetAvailability.ShouldRetryStop(true,true,false,2) ||
    AssetAvailability.ShouldRetryStop(true,true,false,3) ||
    AssetAvailability.ShouldRetryStop(true,true,true,1) ||
    AssetAvailability.ShouldRetryStop(true,false,false,1))
    throw new Exception("Stop retry limit or duplicate guard");
Console.WriteLine("PASS bounded stop retries and no retry for an unverified existing object or a lost road");
const PlacementFlags attachedRoadEdge = PlacementFlags.RoadEdge | PlacementFlags.Attached;
var roadConnection = new RouteConnectionData(RouteConnectionType.Pedestrian, RouteConnectionType.Road, RoadTypes.Car);
var passengerStop = new TransportStopData(TransportType.Bus, true);
if (!AssetAvailability.SupportsRoadsideBusPlacement(passengerStop, roadConnection, attachedRoadEdge) ||
    AssetAvailability.SupportsRoadsideBusPlacement(passengerStop with { m_PassengerTransport = false }, roadConnection, attachedRoadEdge) ||
    AssetAvailability.SupportsRoadsideBusPlacement(passengerStop with { m_TransportType = TransportType.Tram }, roadConnection, attachedRoadEdge) ||
    AssetAvailability.SupportsRoadsideBusPlacement(passengerStop, roadConnection, PlacementFlags.RoadEdge) ||
    AssetAvailability.SupportsRoadsideBusPlacement(passengerStop, roadConnection with { m_AccessConnectionType = RouteConnectionType.None }, attachedRoadEdge) ||
    AssetAvailability.SupportsRoadsideBusPlacement(passengerStop, roadConnection with { m_RouteRoadType = RoadTypes.None }, attachedRoadEdge))
    throw new Exception("Functional roadside bus stop eligibility.");
Console.WriteLine("PASS functional roadside bus stops without a category tag; rejects cargo, tram and incompatible attachment/access");

namespace Game.Net { public enum RoadTypes { None, Car } }
namespace Game.Objects { [Flags] public enum PlacementFlags { RoadEdge = 1, Attached = 2 } }
namespace Unity.Entities
{
    public record struct Entity(int Index, int Version=1);
    public class EntityManager
    {
        public HashSet<Type> Present=new();
        public bool Locked; public bool Enabled=true;
        public bool Exists(Entity e)=>e.Index!=0;
        public bool HasComponent<T>(Entity e)=>typeof(T)==typeof(PrefabData)||Present.Contains(typeof(T));
        public bool IsComponentEnabled<T>(Entity e)=>typeof(T)==typeof(PrefabData)?Enabled:Locked;
    }
}
namespace Game.Common { public struct Deleted{} }
namespace Game.Tools { public struct Temp{} }
namespace Game.Prefabs
{
    public enum TransportType { Bus, Tram }
    public enum RouteConnectionType { None, Road, Pedestrian }
    public record struct TransportStopData(TransportType m_TransportType, bool m_PassengerTransport);
    public record struct RouteConnectionData(RouteConnectionType m_AccessConnectionType,
        RouteConnectionType m_RouteConnectionType, RoadTypes m_RouteRoadType);
    public struct PrefabData{}
    public struct PlaceholderObjectData{}
    public struct Locked{}
    public class PrefabBase {public bool active=true;}
    public class PrefabSystem
    {
        public bool Available=true,Missing,Throw;
        public Entity Registered=new(8);
        public PrefabBase Source=new();
        public bool TryGetEntity(PrefabBase p,out Entity e){e=Registered;return true;}
        public bool TryGetPrefab<T>(Entity e,out T p) where T:PrefabBase {p=Source as T;return !Missing;}
        public bool IsAvailable(PrefabBase p)=>Throw ? throw new Exception() : Available;
    }
}
namespace DemandBusLines { static class ModEntry { internal static class Log { public static void Warn(string s){} } } }
