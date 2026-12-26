using DemandBusLines.Writing;
using Unity.Entities;
using Game.Prefabs;

var db = new PrefabSystem();
var em = new EntityManager();
var asset = new Entity(8);
void Expect(bool expected, string name)
{
    if (AssetAvailability.Usable(em,db,asset)!=expected) throw new Exception(name);
    Console.WriteLine("PASS asset eligibility: "+name);
}
Expect(true,"registered and available");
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
if(!AssetAvailability.Resolve(new[]{"8:1","9:1","8:1"},models,out var chosen) ||
   !chosen.SequenceEqual(new[]{asset,new Entity(9)}) ||
   AssetAvailability.Resolve(new[]{"8:1","9:2"},models,out var stale) || stale!=null ||
   AssetAvailability.Resolve(new[]{""},models,out _))throw new Exception("selection");
Console.WriteLine("PASS vehicle selection, duplicates, invalid IDs and stale versions");
namespace Unity.Entities
{
    public record struct Entity(int Index);
    public class EntityManager
    {
        public HashSet<Type> Present=new();
        public bool Locked;
        public bool Exists(Entity e)=>e.Index!=0;
        public bool HasComponent<T>(Entity e)=>Present.Contains(typeof(T));
        public bool IsComponentEnabled<T>(Entity e)=>Locked;
    }
}
namespace Game.Common { public struct Deleted{} }
namespace Game.Tools { public struct Temp{} }
namespace Game.Prefabs
{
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
