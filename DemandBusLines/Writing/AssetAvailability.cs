using System.Collections.Generic;
using Game.Prefabs;
using Unity.Entities;

namespace DemandBusLines.Writing
{
    internal static class AssetAvailability
    {
        internal static bool Resolve(string[] ids, IDictionary<string, Entity> available, out Entity[] selected)
        {
            selected = null;
            var chosen = new List<Entity>();
            foreach (var id in ids)
            {
                if (string.IsNullOrEmpty(id) || !available.TryGetValue(id, out var model)) return false;
                if (!chosen.Contains(model)) chosen.Add(model);
            }
            selected = chosen.ToArray();
            return true;
        }

        internal static bool Usable(EntityManager entities, PrefabSystem prefabs, Entity e)
        {
            if (prefabs == null || !entities.Exists(e) || (entities.HasComponent<Locked>(e) && entities.IsComponentEnabled<Locked>(e)) ||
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
