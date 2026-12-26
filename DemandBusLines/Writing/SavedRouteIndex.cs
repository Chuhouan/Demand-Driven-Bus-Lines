using System.Collections.Generic;
using Game.Routes;
using Unity.Entities;

namespace DemandBusLines.Writing
{
    // The build failure repeated exactly the same ordered calls. Index only routes already
    // verified by the caller as mod-owned, with valid native stops.
    internal sealed class SavedRouteIndex
    {
        private readonly EntityManager _entities;
        private readonly Dictionary<Entity, List<List<Entity>>> _byFirstStop = new Dictionary<Entity, List<List<Entity>>>();

        public SavedRouteIndex(EntityManager entities) => _entities = entities;

        public bool TryAdd(Entity route)
        {
            DynamicBuffer<RouteWaypoint> stops = _entities.GetBuffer<RouteWaypoint>(route, true);
            var calls = new List<Entity>(stops.Length);
            for (int i = 0; i < stops.Length; i++)
            {
                Entity waypoint = stops[i].m_Waypoint;
                if (_entities.HasComponent<Connected>(waypoint))
                    calls.Add(_entities.GetComponentData<Connected>(waypoint).m_Connected);
            }
            if (calls.Count == 0) return true;
            Entity firstStop = calls[0];
            if (!_byFirstStop.TryGetValue(firstStop, out List<List<Entity>> candidates))
            {
                candidates = new List<List<Entity>>();
                _byFirstStop.Add(firstStop, candidates);
            }
            foreach (List<Entity> previous in candidates)
            {
                if (previous.Count != calls.Count) continue;
                int i = 1;
                for (; i < calls.Count; i++)
                {
                    if (calls[i] != previous[i]) break;
                }
                if (i == calls.Count) return false;
            }
            candidates.Add(calls);
            return true;
        }
    }
}
