using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using DemandBusLines.Writing;
using Game.City;
using Game.Routes;
using Game.UI;
using Game.Prefabs;
using Game.Vehicles;
using Unity.Collections;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private TransportVehicleSelectData _vehicleSelection;
        private EntityQuery _vehicleQuery;
        private string[] _vehicleModels;
        private Entity[] _chosenVehicles;
        internal object[] VehicleConflicts { get; private set; }

        // Match SelectVehiclesSection: installed upgrades determine usable energy types.
        private bool BusDepots(out EnergyTypes energy, Dictionary<EnergyTypes, List<Entity>> operating)
        {
            var depots = GetComponentLookup<TransportDepotData>(true);
            var prefabs = GetComponentLookup<PrefabRef>(true);
            var upgrades = GetBufferLookup<Game.Buildings.InstalledUpgrade>(true);
            var efficiencies = GetBufferLookup<Game.Buildings.Efficiency>(true);
            using var list = _depotQuery.ToEntityArray(Allocator.Temp);
            bool found = false;
            energy = 0;
            foreach (Entity depot in list)
            {
                if (!depots.TryGetComponent(prefabs[depot].m_Prefab, out var data)) continue;
                if (upgrades.TryGetBuffer(depot, out var installed))
                    UpgradeUtils.CombineStats(ref data, installed, ref prefabs, ref depots);
                if (data.m_TransportType != TransportType.Bus || data.m_SizeClass != _writer.LineData.m_SizeClass) continue;
                found = true;
                energy |= data.m_EnergyTypes;
                // A closed or inoperative depot cannot dispatch a fallback model.
                if (EffectiveDepotCapacity(depot, data, efficiencies) <= 0) continue;
                if (!operating.TryGetValue(data.m_EnergyTypes, out var group))
                    operating[data.m_EnergyTypes] = group = new List<Entity>();
                group.Add(depot);
            }
            return found;
        }

        private SortedDictionary<string, Entity> AvailableBuses(out Dictionary<EnergyTypes, List<Entity>> operatingDepots)
        {
            var result = new SortedDictionary<string, Entity>(StringComparer.Ordinal);
            var city = World.GetExistingSystemManaged<CityConfigurationSystem>();
            var prefabs = World.GetExistingSystemManaged<PrefabSystem>();
            operatingDepots = new Dictionary<EnergyTypes, List<Entity>>();
            if (city == null || prefabs == null || !_writer.TryResolve() || !BusDepots(out EnergyTypes energy, operatingDepots))
                return result;
            using var primary = new NativeList<Entity>(16, Allocator.Temp);
            using var secondary = new NativeList<Entity>(16, Allocator.Temp);
            _vehicleSelection.PreUpdate(this, city, _vehicleQuery, Allocator.TempJob, out var ready);
            try
            {
                ready.Complete();
                _vehicleSelection.ListVehicles(TransportType.Bus, energy, _writer.LineData.m_SizeClass,
                    PublicTransportPurpose.TransportLine, Game.Economy.Resource.NoResource, primary, secondary,
                    ignoreTheme: true);
                foreach (var model in primary)
                    if (AssetAvailability.Usable(EntityManager, prefabs, model) &&
                        EntityManager.GetComponentData<ObjectData>(model).m_Archetype.Valid &&
                        !string.IsNullOrWhiteSpace(prefabs.GetPrefabName(model)))
                        result[AssetAvailability.Key(model)] = model;
            }
            finally { _vehicleSelection.PostUpdate(ready); }
            return result;
        }

        internal object[] VehicleCatalogue()
        {
            var items = new List<object>();
            var prefabs = World.GetExistingSystemManaged<PrefabSystem>();
            try
            {
                foreach (var pair in AvailableBuses(out _))
                {
                    UI.ModelArtwork.Resolve(prefabs, pair.Value, out var thumbnail, out var icon);
                    var source = UI.ModelArtwork.Source(prefabs, pair.Value);
                    items.Add(new { id = pair.Key, name = prefabs.GetPrefabName(pair.Value), thumbnail, icon,
                        cover = UI.ModelArtwork.VehicleCover(prefabs, pair.Value), subscribed = source.Subscribed, package = source.Package });
                }
            }
            catch (Exception error) { ModEntry.Log.Warn($"Cannot list bus models: {error}"); }
            return items.ToArray();
        }

        private Entity[] GetRouteVehicleModels(Entity route)
        {
            if (!EntityManager.TryGetBuffer(route, true, out DynamicBuffer<VehicleModel> buffer) || buffer.Length == 0)
                return null;
            var models = new List<Entity>(buffer.Length);
            foreach (VehicleModel model in buffer)
                if (model.m_PrimaryPrefab != Entity.Null && !models.Contains(model.m_PrimaryPrefab))
                    models.Add(model.m_PrimaryPrefab);
            return models.ToArray();
        }

        private Entity[] GetSharedRouteVehicleModels(Entity[] routes)
        {
            Entity[] selected = null;
            foreach (Entity route in routes)
                selected = AssetAvailability.SharedVehicleModels(selected, GetRouteVehicleModels(route));
            return selected;
        }

        private bool TrialVehicleModelsAvailable(Entity[] models)
        {
            if (models == null) return true;
            if (models.Length == 0) return false;
            var available = AvailableBuses(out var operating);
            var cars = GetComponentLookup<CarData>(true);
            return models.All(model => available.ContainsKey(AssetAvailability.Key(model))) &&
                operating.Keys.All(energy => models.Any(model =>
                    AssetAvailability.SupportsDepotEnergy((int)cars[model].m_EnergyType, (int)energy)));
        }

        private bool ResolveVehicleSelection(out PlannerStatus failure)
        {
            _chosenVehicles = null;
            VehicleConflicts = null;
            failure = PlannerStatus.PreviewStale;
            if (_vehicleModels == null) return true;
            var available = AvailableBuses(out var operatingDepots);
            if (!AssetAvailability.Resolve(_vehicleModels, available, out var chosen)) return false;

            // The game treats VehicleModel as a preference. A depot without any
            // eligible selection can otherwise dispatch an unselected model.
            var cars = GetComponentLookup<CarData>(true);
            var names = World.GetExistingSystemManaged<NameSystem>();
            var prefabs = World.GetExistingSystemManaged<PrefabSystem>();
            var conflicts = new List<object>();
            foreach (var group in operatingDepots.OrderBy(entry => (int)entry.Key))
            {
                int energy = (int)group.Key;
                if (chosen.Any(model => AssetAvailability.SupportsDepotEnergy((int)cars[model].m_EnergyType, energy))) continue;
                conflicts.Add(new
                {
                    energy = group.Key.ToString().Split(new[] { ", " }, StringSplitOptions.RemoveEmptyEntries),
                    depots = group.Value.Select(depot => names?.GetRenderedLabelName(depot) ??
                        prefabs.GetPrefabName(EntityManager.GetComponentData<PrefabRef>(depot).m_Prefab)).ToArray(),
                    models = available.Where(pair => AssetAvailability.SupportsDepotEnergy((int)cars[pair.Value].m_EnergyType, energy))
                        .Select(pair => pair.Key).ToArray()
                });
            }
            if (conflicts.Count != 0)
            {
                VehicleConflicts = conflicts.ToArray();
                failure = PlannerStatus.VehicleSelectionIncompatible;
                ModEntry.Log.Warn($"The selected bus models leave {conflicts.Count} operating depot groups without a compatible model.");
                return false;
            }
            _chosenVehicles = chosen;
            ModEntry.Log.Info($"Selected {_chosenVehicles.Length}/{available.Count} compatible buses: {string.Join(", ", Array.ConvertAll(_chosenVehicles, e => AssetAvailability.Key(e) + " " + prefabs.GetPrefabName(e)))}.");
            return true;
        }
    }
}
