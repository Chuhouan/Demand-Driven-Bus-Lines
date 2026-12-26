using DemandBusLines.Writing;
using Unity.Entities;

namespace Colossal.Serialization.Entities { public enum Purpose { Load } }

namespace Game
{
    public enum GameMode { Game }
    public class GameSystemBase
    {
        public class TestWorld
        {
            public readonly UI.NameSystem Names = new();
            public T GetOrCreateSystemManaged<T>() => (T)(object)Names;
        }
        public readonly TestWorld World = new();
        public readonly EntityManager EntityManager = new();
        protected virtual void OnCreate() {}
        protected virtual void OnGamePreload(Colossal.Serialization.Entities.Purpose purpose, GameMode mode) {}
        protected virtual void OnUpdate() {}
        public void Initialize() => OnCreate();
        public void Update() => OnUpdate();
        public void Preload() => OnGamePreload(Colossal.Serialization.Entities.Purpose.Load, GameMode.Game);
    }
}

namespace Game.UI
{
    public sealed class NameSystem
    {
        private readonly Dictionary<Entity, string> _names = new();
        public bool FailAfterWrite;
        public bool TryGetCustomName(Entity route, out string value) => _names.TryGetValue(route, out value);
        public void SetCustomName(Entity route, string value)
        {
            if (string.IsNullOrWhiteSpace(value)) _names.Remove(route);
            else _names[route] = value;
            if (FailAfterWrite) throw new InvalidOperationException("simulated delayed barrier failure");
        }
    }
}

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private readonly RouteNamingSystem _names = new();
        public PlannerSystem() { _names.Initialize(); ModEntry.Planner = this; }

        private static void CheckNames(uint profile)
        {
            var route = new Entity(1);
            var city = new PlannerSystem();
            city.EntityManager.Points.Add(new(new(10)));
            city.EntityManager.Points.Add(new(new(20)));
            city._emitted.Add(route);
            city._servicePlans[route] = profile;
            city._names.Enqueue(route, "Express 1");
            city.TrackGeneratedRoute(route);
            if (city.IsProtectedRoute(route)) throw new Exception("unassigned name triggered edit protection");
            city._names.Update();
            if (city.IsProtectedRoute(route)) throw new Exception("automatic name counted as player edit");
            var native = city._names.World.Names;
            native.SetCustomName(route, "Custom line");
            if (!city.IsProtectedRoute(route) || city.FleetModeFor(route, false) != ManualFleet)
                throw new Exception("custom name did not protect the route");
            if (!city.SetRouteControl(1, 1, "acceptEdits", 1) || city.IsProtectedRoute(route))
                throw new Exception("name approval failed");
            native.SetCustomName(route, "");
            if (!city.IsProtectedRoute(route)) throw new Exception("clearing custom name was ignored");
            city.SetRouteControl(1, 1, "acceptEdits", 1);
            native.FailAfterWrite = true;
            city._names.Enqueue(route, "Branch 2");
            city._names.Update();
            if (city.IsProtectedRoute(route)) throw new Exception("native partial write was misclassified");
            native.FailAfterWrite = false;
            native.SetCustomName(route, "Changed before dispatch");
            city._names.Enqueue(route, "Replacement");
            city._names.Update();
            if (!city.IsProtectedRoute(route) || city._names.CustomName(route) != "Changed before dispatch")
                throw new Exception("queued name overwrote a player's rename");
            city.SetRouteControl(1, 1, "acceptEdits", 1);
            var bytes = new Buffer();
            city.Serialize(bytes);
            var restored = new PlannerSystem();
            var line = new Entity(101);
            restored.Deserialize(bytes);
            bytes.Done();
            restored._emitted.Add(line);
            restored.EntityManager.Points.Add(new(new(110)));
            restored.EntityManager.Points.Add(new(new(120)));
            restored._names.World.Names.SetCustomName(line, "Changed before dispatch");
            restored.RestoreRouteOwnership();
            if (restored.IsProtectedRoute(line)) throw new Exception("remap changed the saved name baseline");
            restored._names.World.Names.SetCustomName(line, "Edited again");
            if (!restored.IsProtectedRoute(line)) throw new Exception("rename ignored after load");

            // A v2 record has a remapped stop list and no name fingerprint.
            bytes.Write(2); bytes.Write(1); bytes.Write(route); bytes.Write(profile); bytes.Write(0);
            bytes.Write(AdaptiveFleet); bytes.Write(false); bytes.Write(false); bytes.Write(false);
            bytes.Write(1); bytes.Write(route); bytes.Write(-1); bytes.Write(false); bytes.Write(false);
            bytes.Write(2); bytes.Write(new Entity(10)); bytes.Write(new Entity(20)); bytes.Write(0);
            for (int i = 0; i < 5; ++i) bytes.Write(0);
            restored.Deserialize(bytes);
            bytes.Done();
            restored.RestoreRouteOwnership();
            if (restored.IsProtectedRoute(line)) throw new Exception("v2 adoption counted old names as edits");
            restored._names.World.Names.SetCustomName(line, "Future change");
            if (!restored.IsProtectedRoute(line)) throw new Exception("rename ignored after v2 migration");
            Console.WriteLine("PASS generated names, native edits, reset, delayed naming, failed barrier, v2 migration and v3 remap");
        }
    }
}
