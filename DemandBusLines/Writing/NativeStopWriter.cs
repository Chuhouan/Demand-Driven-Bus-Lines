using System;
using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Game.Common;
using Game.Objects;
using Game.Prefabs;
using Game.Routes;
using Game.Tools;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Writing
{
    public sealed class NativeStopWriter : IDisposable
    {
        private sealed class Request
        {
            public RoadsideStop Site;
            public Entity Stop;
            public ushort Seed;
            public StopModel Model;
        }

        private struct StopModel
        {
            public Entity Prefab;
            public string Name;
            public float Footprint;
            public float3 Offset;
        }

        private readonly EntityManager _entities;
        private readonly EntityQuery _prefabs;
        private readonly EntityQuery _nativeStops;
        private readonly EntityArchetype _definition;
        private readonly List<Request> _requests = new List<Request>();
        private readonly Dictionary<Entity, List<int>> _requestsByRoad = new Dictionary<Entity, List<int>>();
        private readonly Dictionary<Entity, List<Entity>> _stopsByRoad = new Dictionary<Entity, List<Entity>>();
        private readonly List<Entity> _issuedDefinitions = new List<Entity>();
        private readonly HashSet<Entity> _stopsAtBatchStart = new HashSet<Entity>();
        private readonly Dictionary<Entity, (Entity Road, float3 Position)> _placedForAudit =
            new Dictionary<Entity, (Entity Road, float3 Position)>();
        internal IReadOnlyDictionary<Entity, (Entity Road, float3 Position)> ConfirmedStops => _placedForAudit;
        private readonly List<Request> _pendingPlacements = new List<Request>();
        private readonly System.Random _seeds = new System.Random();
        private Request[][] _calls;
        private readonly List<StopModel> _models = new List<StopModel>();
        private float _reuseDistanceSquared;
        private int _cursor;
        private int _reused;

        public NativeStopWriter(EntityManager entities)
        {
            _entities = entities;
            _prefabs = entities.CreateEntityQuery(ComponentType.ReadOnly<PrefabData>(), ComponentType.ReadOnly<NetObjectData>(),
                ComponentType.ReadOnly<ObjectData>(), ComponentType.ReadOnly<ObjectGeometryData>(), ComponentType.ReadOnly<PlaceableObjectData>(),
                ComponentType.ReadOnly<TransportStopData>(), ComponentType.ReadOnly<RouteConnectionData>());
            _nativeStops = entities.CreateEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<BusStop>(), ComponentType.ReadOnly<Game.Objects.Object>(),
                    ComponentType.ReadOnly<Attached>(), ComponentType.ReadOnly<Transform>(), ComponentType.ReadOnly<BoardingVehicle>(),
                    ComponentType.ReadOnly<ConnectedRoute>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Destroyed>(), ComponentType.ReadOnly<Temp>(), ComponentType.ReadOnly<Owner>() }
            });
            _definition = entities.CreateArchetype(ComponentType.ReadWrite<CreationDefinition>(), ComponentType.ReadWrite<ObjectDefinition>(),
                ComponentType.ReadWrite<Updated>());
        }

        public bool Begin(NativeArray<PlannedLine> selected, NativeArray<RoadsideStop> sites, float transferSnap, float blockLength,
            string[] modelNames = null)
        {
            ResetBatch();
            _models.Clear();
            var selectedNames = modelNames == null ? null : new HashSet<string>(modelNames, System.StringComparer.Ordinal);
            float footprint = float.MaxValue;
            foreach (StopModel model in FindModels())
            {
                if (selectedNames != null && !selectedNames.Contains(model.Name)) continue;
                if (selectedNames == null && _models.Count > 0) break;
                _models.Add(model);
                footprint = math.min(footprint, model.Footprint);
            }
            if (_models.Count == 0 || (selectedNames != null && _models.Count != selectedNames.Count))
            {
                ModEntry.Log.Warn("No placeable native roadside bus stop prefab is available.");
                return false;
            }
            ModEntry.Log.Info($"Native roadside stop styles available for this plan: {_models.Count}.");
            float reuse = math.max(footprint, math.min(transferSnap, blockLength * 0.25f));
            _reuseDistanceSquared = reuse * reuse;
            IndexNativeStops();
            foreach (List<Entity> stops in _stopsByRoad.Values) _stopsAtBatchStart.UnionWith(stops);
            _calls = StopCallIndex.Bind(selected, sites, QueueSite);
            return true;
        }

        private Request QueueSite(RoadsideStop site)
        {
            if (!_requestsByRoad.TryGetValue(site.Road, out List<int> indices))
            {
                indices = new List<int>();
                _requestsByRoad.Add(site.Road, indices);
            }
            int index = FindRequest(indices, site);
            if (index >= 0) return _requests[index];
            Entity existing = FindNativeStop(site);
            if (existing != Entity.Null) _reused++;
            var request = new Request { Site = site, Stop = existing };
            indices.Add(_requests.Count);
            _requests.Add(request);
            return request;
        }

        internal object[] Catalogue()
        {
            var images = _entities.World.GetExistingSystemManaged<Game.UI.ImageSystem>();
            var items = new List<object>();
            foreach (var model in FindModels())
            {
                string icon = null;
                try { icon = images?.GetThumbnail(model.Prefab) ?? images?.GetIconOrGroupIcon(model.Prefab); }
                catch (System.Exception) { /* Some imported prefabs have no UI metadata. */ }
                items.Add(new { name=model.Name, width=math.round(model.Footprint*10f)/10f, icon });
            }
            return items.ToArray();
        }

        internal string[] AvailableModels()
        {
            var names = new SortedSet<string>(System.StringComparer.Ordinal);
            foreach (StopModel model in FindModels()) names.Add(model.Name);
            var result = new string[names.Count];
            names.CopyTo(result);
            return result;
        }

        private static bool IsSign(string name) =>
            name == "Bus Stop Sign" || name == "BusStopSign" || name == "StopSign";

        private List<StopModel> FindModels()
        {
            var models = new List<StopModel>();
            var prefabSystem = _entities.World.GetExistingSystemManaged<PrefabSystem>();
            using NativeArray<Entity> candidates = _prefabs.ToEntityArray(Allocator.Temp);
            foreach (Entity prefab in candidates)
            {
                NetObjectData net = _entities.GetComponentData<NetObjectData>(prefab);
                TransportStopData stop = _entities.GetComponentData<TransportStopData>(prefab);
                RouteConnectionData connection = _entities.GetComponentData<RouteConnectionData>(prefab);
                PlaceableObjectData placement = _entities.GetComponentData<PlaceableObjectData>(prefab);
                if ((net.m_Categories & NetObjectCategories.BusStop) == 0 || stop.m_TransportType != TransportType.Bus || !stop.m_PassengerTransport ||
                    (placement.m_Flags & (PlacementFlags.RoadEdge | PlacementFlags.Attached)) != (PlacementFlags.RoadEdge | PlacementFlags.Attached) ||
                    connection.m_AccessConnectionType != RouteConnectionType.Pedestrian || connection.m_RouteConnectionType != RouteConnectionType.Road ||
                    (connection.m_RouteRoadType & Game.Net.RoadTypes.Car) == 0 || !_entities.GetComponentData<ObjectData>(prefab).m_Archetype.Valid)
                {
                    continue;
                }
                ObjectGeometryData geometry = _entities.GetComponentData<ObjectGeometryData>(prefab);
                float width = math.cmax(geometry.m_Bounds.max.xz - geometry.m_Bounds.min.xz);
                string name = prefabSystem.GetPrefabName(prefab);
                if (width > 0f && math.isfinite(width) && !string.IsNullOrEmpty(name) &&
                    AssetAvailability.Usable(_entities, prefabSystem, prefab))
                    models.Add(new StopModel { Prefab = prefab, Name = name, Footprint = width, Offset = placement.m_PlacementOffset });
            }
            // A name shared by multiple prefabs cannot be resolved unambiguously on commit.
            var seen = new HashSet<string>(StringComparer.Ordinal);
            var duplicates = new HashSet<string>(StringComparer.Ordinal);
            foreach (var item in models) if (!seen.Add(item.Name)) duplicates.Add(item.Name);
            models.RemoveAll(item => duplicates.Contains(item.Name));
            models.Sort((a,b) => {
                int sign = IsSign(b.Name).CompareTo(IsSign(a.Name));
                if (sign != 0) return sign;
                int size = a.Footprint.CompareTo(b.Footprint);
                return size != 0 ? size : StringComparer.Ordinal.Compare(a.Name,b.Name);
            });
            return models;
        }

        // The planner runs just before GenerateObjectsSystem. Each Updated definition is consumed
        // by the game's own permanent object creation path during the same modification frame.
        public bool Step()
        {
            ClearDefinitions();
            if (_pendingPlacements.Count > 0 && _repairGrace>0)
            {
                CollectPlacements(_placedForAudit,true);
                if (_pendingPlacements[0].Stop==Entity.Null && --_repairGrace>0)return false;
                _pendingPlacements.Clear();
            }
            if (_pendingPlacements.Count > 0) ConfirmAuditPlacements();
            if (_cursor < _requests.Count)
            {
                const int batchSize = 24;
                var prefabs = _entities.World.GetExistingSystemManaged<PrefabSystem>();
                foreach (var style in _models)
                    if (!AssetAvailability.Usable(_entities, prefabs, style.Prefab))
                        {
                            ModEntry.Log.Warn("Selected bus stop became unavailable. Skipping unplaced stops.");
                            _cursor = _requests.Count;
                            return false;
                        }
                int end = math.min(_requests.Count, _cursor + batchSize);
                for (; _cursor < end; _cursor++)
                {
                    Request request = _requests[_cursor];
                    Entity road = request.Site.Road;
                    if (request.Stop == Entity.Null && _entities.HasComponent<Game.Net.Road>(road) && !_entities.HasComponent<Deleted>(road))
                    {
                        request.Seed = (ushort)_seeds.Next(1, 65536);
                        request.Model = _models[_seeds.Next(_models.Count)];
                        Queue(request.Site, request.Seed, request.Model);
                        _pendingPlacements.Add(request);
                    }
                }
                return false;
            }

            IndexNativeStops();
            int found = 0;
            foreach (Request request in _requests)
            {
                if (request.Stop == Entity.Null || !_entities.Exists(request.Stop) || _entities.HasComponent<Deleted>(request.Stop))
                {
                    request.Stop = FindNativeStop(request.Site);
                }
                if (request.Stop != Entity.Null)
                {
                    found++;
                }
            }
            ModEntry.Log.Info($"Native bus stops: {found}/{_requests.Count} confirmed on the map, {_reused} reused, {math.max(0, found - _reused)} placed.");
            return true;
        }

        public (Entity Stop, RoadsideStop Site) ResolvedAt(int line, int call)
        {
            Request request = _calls[line][call];
            Entity stop = request.Stop;
            if (stop != Entity.Null && (!_entities.Exists(stop) || _entities.HasComponent<Deleted>(stop) ||
                !_entities.TryGetComponent(stop, out Attached attachment) || attachment.m_Parent != request.Site.Road))
                stop = Entity.Null;
            return (stop, request.Site);
        }

        private void Queue(RoadsideStop site, ushort seed, StopModel model)
        {
            Entity definition = _entities.CreateEntity(_definition);
            _issuedDefinitions.Add(definition);
            float3 facing = -site.Outward;
            _entities.SetComponentData(definition, new CreationDefinition
            {
                m_Prefab = model.Prefab,
                m_Attached = site.Road,
                m_Flags = CreationFlags.Permanent | CreationFlags.Attach,
                m_RandomSeed = seed
            });
            _entities.SetComponentData(definition, new ObjectDefinition
            {
                m_Position = PlacementPosition(site, model.Offset),
                m_Rotation = ToolUtils.CalculateRotation(facing.xz),
                m_LocalRotation = quaternion.identity,
                m_Scale = 1f,
                m_ParentMesh = -1,
                m_PrefabSubIndex = -1
            });
        }

        private static float3 PlacementPosition(RoadsideStop site, float3 offset) =>
            site.Position - site.Outward * offset.z + math.up() * offset.y;

        private void IndexNativeStops()
        {
            _stopsByRoad.Clear();
            using NativeArray<Entity> stops = _nativeStops.ToEntityArray(Allocator.Temp);
            foreach (Entity stop in stops)
            {
                Entity road = _entities.GetComponentData<Attached>(stop).m_Parent;
                if (!_stopsByRoad.TryGetValue(road, out List<Entity> list))
                {
                    list = new List<Entity>();
                    _stopsByRoad.Add(road, list);
                }
                list.Add(stop);
            }
        }

        internal Entity FindNativeStop(RoadsideStop site)
        {
            if (!_stopsByRoad.TryGetValue(site.Road, out List<Entity> candidates))
            {
                return Entity.Null;
            }
            Entity best = Entity.Null;
            float nearest = _reuseDistanceSquared;
            foreach (Entity stop in candidates)
            {
                float3 position = _entities.GetComponentData<Transform>(stop).m_Position;
                float3 offset = _entities.TryGetComponent(stop, out PrefabRef prefab) &&
                    _entities.TryGetComponent(prefab.m_Prefab, out PlaceableObjectData placement)
                    ? placement.m_PlacementOffset : default;
                float3 expected = PlacementPosition(site, offset);
                float distance = math.min(math.distancesq(position, site.Position), math.distancesq(position, expected));
                if (distance <= nearest && math.dot(position - site.RoadCenter, site.Outward) > 0f)
                {
                    best = stop;
                    nearest = distance;
                }
            }
            return best;
        }

        // A save can be requested between native placement and the next planning
        // update. Include only unique, already-existing matches without advancing the batch.
        internal void SnapshotPlacements(Dictionary<Entity,(Entity Road, float3 Position)> output)
        {
            foreach (var item in _placedForAudit) output[item.Key] = item.Value;
            if (_pendingPlacements.Count > 0) CollectPlacements(output, false);
        }

        private void CollectPlacements(Dictionary<Entity,(Entity Road, float3 Position)> output, bool resolve)
        {
            IndexNativeStops();
            foreach (Request request in _pendingPlacements)
            {
                if (!_stopsByRoad.TryGetValue(request.Site.Road, out List<Entity> candidates)) continue;
                float3 expected = PlacementPosition(request.Site, request.Model.Offset);
                quaternion rotation = ToolUtils.CalculateRotation((-request.Site.Outward).xz);
                Entity match = Entity.Null;
                bool ambiguous = false;
                foreach (Entity stop in candidates)
                {
                    if (_stopsAtBatchStart.Contains(stop) || output.ContainsKey(stop) ||
                        !_entities.TryGetComponent(stop, out PrefabRef prefab) || prefab.m_Prefab != request.Model.Prefab)
                        continue;
                    Transform transform = _entities.GetComponentData<Transform>(stop);
                    float distance = math.distancesq(transform.m_Position.xz, expected.xz);
                    bool seedMatches = _entities.TryGetComponent(stop, out PseudoRandomSeed seed) && seed.m_Seed == request.Seed;
                    // The game can adjust a road attachment and its random seed during initialization.
                    // Use the recorded seed nearby, or the exact position and rotation of a new placement.
                    bool exactPose = distance <= 0.01f &&
                        math.abs(math.dot(transform.m_Rotation.value, rotation.value)) >= 0.9999f;
                    if (!(seedMatches && distance <= 16f) && !exactPose) continue;
                    if (match != Entity.Null)
                    {
                        ambiguous = true;
                        break;
                    }
                    match = stop;
                }
                if (ambiguous || match == Entity.Null) continue;
                if (resolve) request.Stop = match;
                output.Add(match, (request.Site.Road, _entities.GetComponentData<Transform>(match).m_Position));
            }
        }

        private void ConfirmAuditPlacements()
        {
            CollectPlacements(_placedForAudit, true);
            foreach (List<Entity> stops in _stopsByRoad.Values) _stopsAtBatchStart.UnionWith(stops);
            _pendingPlacements.Clear();
        }

        // Hand off proven placements for deferred cleanup after provisional routes
        // are retired. Never transfer a platform reused from before this repair.
        internal void FinishRepair(Dictionary<Entity,(Entity Road,float3 Position)> abandoned)
        {
            if(abandoned!=null)SnapshotPlacements(abandoned);
            ClearDefinitions();
            Reset();
        }

        private int _repairGrace;
        internal bool BeginRepair(RoadsideStop site,Entity neighbor)
        {
            using var plan=new NativeArray<PlannedLine>(new[]{new PlannedLine{StopCount=1}},Allocator.Temp);
            using var sites=new NativeArray<RoadsideStop>(new[]{site},Allocator.Temp);
            var choices=FindModels();
            if(choices.Count==0)return false;
            choices.Sort((a,b)=>a.Footprint.CompareTo(b.Footprint));
            var selected=choices[0];
            if(_entities.TryGetComponent(neighbor,out PrefabRef neighborRef))
                foreach(var model in choices)
                    if(model.Prefab==neighborRef.m_Prefab){selected=model;break;}
            if(!Begin(plan,sites,0f,1f,new[]{selected.Name}))return false;
            _repairGrace=8;
            return true;
        }

        internal void CancelBatch()
        {
            ClearDefinitions();
            if (_pendingPlacements.Count > 0) ConfirmAuditPlacements();
            RemoveUnusedAuditStops(null);
        }

        internal void RemoveUnusedAuditStops(HashSet<Entity> kept)
        {
            int removed = 0;
            foreach (var placed in _placedForAudit)
            {
                Entity stop = placed.Key;
                if (kept?.Contains(stop) == true || !_entities.Exists(stop) || _entities.HasComponent<Deleted>(stop) ||
                    !_entities.TryGetComponent(stop, out Attached attachment) || attachment.m_Parent != placed.Value.Road ||
                    !_entities.TryGetComponent(stop, out Transform transform) ||
                    math.distancesq(transform.m_Position.xz, placed.Value.Position.xz) > 0.01f ||
                    !_entities.TryGetBuffer(stop, true, out DynamicBuffer<ConnectedRoute> connections))
                    continue;
                bool inUse = false;
                foreach (ConnectedRoute connection in connections)
                {
                    Entity waypoint = connection.m_Waypoint;
                    if (!_entities.Exists(waypoint) || _entities.HasComponent<Deleted>(waypoint)) continue;
                    inUse = true;
                    break;
                }
                if (inUse) continue;
                _entities.AddComponent<Deleted>(stop);
                removed++;
            }
            if (_requests.Count > 0 || _placedForAudit.Count > 0)
                ModEntry.Log.Info($"Audit stops: removed {removed} unused stops out of {_placedForAudit.Count} confirmed placements.");
            Reset();
        }

        private int FindRequest(List<int> indices, RoadsideStop site)
        {
            foreach (int index in indices)
            {
                RoadsideStop other = _requests[index].Site;
                if (math.dot(site.Outward, other.Outward) > 0.7f && math.distancesq(site.Position, other.Position) <= _reuseDistanceSquared)
                {
                    return index;
                }
            }
            return -1;
        }

        private void ClearDefinitions()
        {
            foreach (Entity definition in _issuedDefinitions)
            {
                if (_entities.HasComponent<CreationDefinition>(definition))
                {
                    _entities.DestroyEntity(definition);
                }
            }
            _issuedDefinitions.Clear();
        }

        public void Reset()
        {
            _placedForAudit.Clear();
            ResetBatch();
        }

        private void ResetBatch()
        {
            // Also called after deserialization, when entity handles from the previous city are stale.
            _issuedDefinitions.Clear();
            _requests.Clear();
            _pendingPlacements.Clear();
            _requestsByRoad.Clear();
            _stopsByRoad.Clear();
            _stopsAtBatchStart.Clear();
            _calls = null;
            _repairGrace=0;
            _cursor = 0;
            _reused = 0;
        }

        public void Dispose()
        {
            _nativeStops.Dispose();
            _prefabs.Dispose();
        }
    }
}
