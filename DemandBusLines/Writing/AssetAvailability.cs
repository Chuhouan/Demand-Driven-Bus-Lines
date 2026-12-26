using System.Collections.Generic;
using RoadTypes = Game.Net.RoadTypes;
using Game.Objects;
using Game.Prefabs;
using Unity.Entities;

namespace DemandBusLines.Writing
{
    internal static class AssetAvailability
    {
        // Only meaningful within this city session. Prefab names need not be unique.
        internal static string Key(Entity entity) => entity.Index + ":" + entity.Version;

        internal static bool Resolve(string[] ids, IDictionary<string, Entity> available, out Entity[] selected)
        {
            selected = null;
            if (ids == null || ids.Length == 0) return false;
            var seen = new HashSet<Entity>();
            var chosen = new List<Entity>();
            foreach (var id in ids)
            {
                if (string.IsNullOrEmpty(id) || !available.TryGetValue(id, out var model)) return false;
                if (seen.Add(model)) chosen.Add(model);
            }
            selected = chosen.ToArray();
            return true;
        }

        // Native attachment can shift a newly built object a little. A seed match
        // is stronger than pose evidence and still needs a nearby position.
        internal static int StopPlacementEvidence(float squaredDistance, float rotationMatch, bool seedMatches)
        {
            if (seedMatches && squaredDistance <= 16f) return 2;
            if (squaredDistance <= 2.25f && rotationMatch >= 0.992f) return 1;
            return 0;
        }

        internal static bool ShouldRetryStop(bool retryEnabled, bool roadAvailable, bool possiblePlacement, int attempts) =>
            retryEnabled && roadAvailable && !possiblePlacement && attempts < 3;

        internal static bool SupportsDepotEnergy(int modelEnergy, int depotEnergy) =>
            modelEnergy == 0 || (modelEnergy & depotEnergy) != 0;

        // Null represents the game's unrestricted model list.
        internal static Entity[] SharedVehicleModels(Entity[] left, Entity[] right)
        {
            if (left == null) return right;
            if (right == null) return left;
            var allowed = new HashSet<Entity>(right);
            var shared = new List<Entity>(left.Length);
            foreach (Entity model in left)
                if (allowed.Remove(model)) shared.Add(model);
            return shared.ToArray();
        }

        // Some functional custom stops omit the NetObject category. TransportStop supplies
        // the game's boarding components. The connection and placement data cover roadside use.
        internal static bool SupportsRoadsideBusPlacement(TransportStopData stop, RouteConnectionData connection, PlacementFlags placement)
        {
            const PlacementFlags roadside = PlacementFlags.RoadEdge | PlacementFlags.Attached;
            return stop.m_TransportType == TransportType.Bus && stop.m_PassengerTransport &&
                (placement & roadside) == roadside &&
                connection.m_AccessConnectionType == RouteConnectionType.Pedestrian &&
                connection.m_RouteConnectionType == RouteConnectionType.Road &&
                (connection.m_RouteRoadType & RoadTypes.Car) != 0;
        }

        internal static bool Usable(EntityManager entities, PrefabSystem prefabs, Entity e)
        {
            if (prefabs == null || !entities.Exists(e) ||
                !entities.HasComponent<PrefabData>(e) || !entities.IsComponentEnabled<PrefabData>(e) ||
                entities.HasComponent<PlaceholderObjectData>(e) ||
                (entities.HasComponent<Locked>(e) && entities.IsComponentEnabled<Locked>(e)) ||
                entities.HasComponent<Game.Common.Deleted>(e) || entities.HasComponent<Game.Tools.Temp>(e)) return false;
            try
            {
                return prefabs.TryGetPrefab<PrefabBase>(e, out var asset) && asset != null && asset.active &&
                    prefabs.TryGetEntity(asset, out var registered) && registered == e && prefabs.IsAvailable(asset);
            }
            catch (System.Exception ex)
            {
                ModEntry.Log.Warn($"Ignoring unavailable asset {e}: {ex.Message}");
                return false;
            }
        }
    }
}
