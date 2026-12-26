using System;
using System.Collections.Generic;
using Game;
using Game.Common;
using Game.Routes;
using Game.UI;
using Unity.Entities;

namespace DemandBusLines.Writing
{
    public sealed class RouteNamingSystem : GameSystemBase
    {
        private readonly Queue<(Entity Route, string Name)> _pending = new Queue<(Entity, string)>();
        private NameSystem _names;

        protected override void OnCreate()
        {
            base.OnCreate();
            _names = World.GetOrCreateSystemManaged<NameSystem>();
        }

        protected override void OnGamePreload(Colossal.Serialization.Entities.Purpose purpose, GameMode mode)
        {
            base.OnGamePreload(purpose, mode);
            _pending.Clear();
        }

        public void Enqueue(Entity route, string name) => _pending.Enqueue((route, name));

        internal string CustomName(Entity route) =>
            _names.TryGetCustomName(route, out string name) ? name : null;

        protected override void OnUpdate()
        {
            // This system runs after AllowBarrier<EndFrameBarrier> in MainLoop. The vanilla
            // naming API uses that buffer, so route creation never calls it from Modification1.
            while (_pending.Count != 0)
            {
                var item = _pending.Dequeue();
                if (EntityManager.HasComponent<Route>(item.Route) && !EntityManager.HasComponent<Deleted>(item.Route))
                {
                    // The player may have named the line since the creation request.
                    // Leave that name alone even when the initial assignment was delayed.
                    string existing = CustomName(item.Route);
                    if (existing != null)
                    {
                        ModEntry.Planner?.ObserveGeneratedName(item.Route, existing,
                            !string.Equals(existing, item.Name, StringComparison.Ordinal));
                        continue;
                    }
                    try
                    {
                        _names.SetCustomName(item.Route, item.Name);
                    }
                    catch (Exception error)
                    {
                        ModEntry.Log.Warn($"Could not finish naming generated route {item.Route.Index}: {error.Message}");
                    }
                    finally
                    {
                        // NameSystem updates its dictionary before it requests its command
                        // buffer. A failed call may therefore still have written the name.
                        string actual = CustomName(item.Route);
                        ModEntry.Planner?.ObserveGeneratedName(item.Route, actual,
                            actual != null && !string.Equals(actual, item.Name, StringComparison.Ordinal));
                    }
                }
            }
        }
    }
}
