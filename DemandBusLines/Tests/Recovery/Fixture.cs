using DemandBusLines;
using DemandBusLines.Writing;
using Game;
using Game.Common;
using Game.Routes;
using Game.UI;
using Unity.Entities;

var world = new World();
var entities = new EntityManager();
Entity Build(int routeId, params int[] stops)
{
    Entity route = new(routeId);
    entities.Add(route, new Route());
    var waypoints = new List<RouteWaypoint>();
    foreach (int stop in stops)
    {
        Entity waypoint = new(routeId * 100 + waypoints.Count);
        if (stop >= 0) entities.Add(waypoint, new Connected(new Entity(stop)));
        waypoints.Add(new RouteWaypoint(waypoint));
    }
    entities.Add(route, new DynamicBuffer<RouteWaypoint>(waypoints));
    return route;
}

Entity original = Build(1, 20, 21, 22);
Entity duplicate = Build(2, 20, 21, 22);
Entity differentOrder = Build(3, 20, 22, 21);
Entity differentStop = Build(4, 20, 21, 23);
Entity guidedDuplicate = Build(5, 20, -1, 21, -1, 22);
var saved = new SavedRouteIndex(entities);
if (!saved.TryAdd(original) || saved.TryAdd(duplicate) || saved.TryAdd(guidedDuplicate) ||
    !saved.TryAdd(differentOrder) || !saved.TryAdd(differentStop))
    throw new Exception("Recovery must only exclude identical ordered stop sequences.");
Console.WriteLine("PASS identical saved route is flagged; distinct routes remain");

var naming = new RouteNamingSystem();
naming.Start(world, entities);
var names = world.GetOrCreateSystemManaged<NameSystem>();
naming.Enqueue(original, "Express 1");
if (names.Calls != 0) throw new Exception("Queueing should never use the naming buffer.");
names.BufferAllowed = true;
naming.Tick();
if (names.Calls != 1 || names.Last != "Express 1") throw new Exception("Queued name did not run in the allowed phase.");
entities.Add(duplicate, new Deleted());
naming.Enqueue(duplicate, "Expired duplicate");
naming.Tick();
if (names.Calls != 1) throw new Exception("A deleted route was renamed.");
naming.Enqueue(differentStop, "Old map");
naming.Preload();
naming.Tick();
if (names.Calls != 1) throw new Exception("A previous map leaked queued names.");
names.BufferAllowed = false;
naming.Enqueue(differentOrder, "Denied");
naming.Tick();
if (ModEntry.Log.Warnings != 1) throw new Exception("Denied names must leave route creation unaffected.");
naming.Tick();
if (ModEntry.Log.Warnings != 1) throw new Exception("A rejected name was retried.");
Console.WriteLine("PASS naming queue waits, ignores deleted routes, clears on load, and handles naming failure once");

namespace DemandBusLines
{
    public static class ModEntry { public static readonly TestLog Log = new(); public static NameObserver Planner { get; } = new(); }
    public class NameObserver
    {
        public void ObserveGeneratedName(Entity route, string name, bool playerEdit) { }
    }
    public class TestLog { public int Warnings; public void Warn(string message) => Warnings++; public void Info(string message) {} }
}
namespace Colossal.Serialization.Entities { public enum Purpose { LoadGame } }
namespace Unity.Entities
{
    public record struct Entity(int Index);
    public sealed class World
    {
        private readonly Dictionary<Type, object> systems = new();
        public T GetOrCreateSystemManaged<T>() where T : new()
        {
            if (!systems.TryGetValue(typeof(T), out object system)) systems[typeof(T)] = system = new T();
            return (T)system;
        }
    }
    public sealed class EntityManager
    {
        private readonly Dictionary<(Entity, Type), object> data = new();
        public void Add<T>(Entity e, T component) => data[(e, typeof(T))] = component;
        public bool HasComponent<T>(Entity e) => data.ContainsKey((e, typeof(T)));
        public T GetComponentData<T>(Entity e) => (T)data[(e, typeof(T))];
        public DynamicBuffer<T> GetBuffer<T>(Entity e, bool readOnly) => GetComponentData<DynamicBuffer<T>>(e);
    }
    public record DynamicBuffer<T>(List<T> Items)
    {
        public int Length => Items.Count;
        public T this[int index] => Items[index];
    }
}
namespace Game
{
    public enum GameMode { Game }
    public class GameSystemBase
    {
        protected World World;
        protected EntityManager EntityManager;
        protected virtual void OnCreate() { }
        protected virtual void OnUpdate() { }
        protected virtual void OnGamePreload(Colossal.Serialization.Entities.Purpose purpose, GameMode mode) { }
        public void Start(World world, EntityManager entities) { World = world; EntityManager = entities; OnCreate(); }
        public void Tick() => OnUpdate();
        public void Preload() => OnGamePreload(Colossal.Serialization.Entities.Purpose.LoadGame, GameMode.Game);
    }
}
namespace Game.Common { public struct Deleted { } }
namespace Game.Routes
{
    public struct Route { }
    public record struct RouteWaypoint(Entity m_Waypoint);
    public record struct Connected(Entity m_Connected);
}
namespace Game.UI
{
    public sealed class NameSystem
    {
        private readonly Dictionary<Entity,string> names = new();
        public bool TryGetCustomName(Entity route, out string name) => names.TryGetValue(route, out name);
        public int Calls;
        public string Last;
        public bool BufferAllowed;
        public void SetCustomName(Entity entity, string name)
        {
            if (!BufferAllowed) throw new Exception("Fake vanilla buffer denial");
            Calls++;
            names[entity] = name;
            Last = name;
        }
    }
}
