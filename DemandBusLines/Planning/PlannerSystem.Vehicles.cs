using System;
using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Writing;
using Game.City;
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

        // Match SelectVehiclesSection: installed upgrades determine usable energy types.
        private EnergyTypes BusEnergy()
        {
            var depots = GetComponentLookup<TransportDepotData>(true);
            var prefabs = GetComponentLookup<PrefabRef>(true);
            var upgrades = GetBufferLookup<Game.Buildings.InstalledUpgrade>(true);
            using var list = _depotQuery.ToEntityArray(Allocator.Temp);
            EnergyTypes energy = 0;
            foreach (Entity depot in list)
            {
                if (!depots.TryGetComponent(prefabs[depot].m_Prefab, out var data)) continue;
                if (upgrades.TryGetBuffer(depot, out var installed))
                    UpgradeUtils.CombineStats(ref data, installed, ref prefabs, ref depots);
                if (data.m_TransportType == TransportType.Bus) energy |= data.m_EnergyTypes;
            }
            return energy;
        }

        private SortedDictionary<string, Entity> AvailableBuses()
        {
            var result = new SortedDictionary<string, Entity>(StringComparer.Ordinal);
            var city = World.GetExistingSystemManaged<CityConfigurationSystem>();
            var prefabs = World.GetExistingSystemManaged<PrefabSystem>();
            if (city == null || prefabs == null || !_writer.TryResolve()) return result;
            var energy = BusEnergy();
            if (energy == 0) return result;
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
                    if (AssetAvailability.Usable(EntityManager, prefabs, model))
                        result[model.Index + ":" + model.Version] = model;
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
                foreach (var pair in AvailableBuses())
                    items.Add(new { id = pair.Key, name = prefabs.GetPrefabName(pair.Value) });
            }
            catch (Exception error) { ModEntry.Log.Warn($"Cannot list bus models: {error}"); }
            return items.ToArray();
        }

        private bool ResolveVehicleSelection()
        {
            _chosenVehicles = null;
            if (!_applyPreview || _vehicleModels == null || _vehicleModels.Length == 0) return true;
            var available = AvailableBuses();
            return AssetAvailability.Resolve(_vehicleModels, available, out _chosenVehicles);
        }
    }
}
