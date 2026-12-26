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
            public readonly HashSet<Entity> TriedModels = new HashSet<Entity>();
            public int Attempts;
            public string Failure;
        }

        private struct StopModel
        {
            public Entity Prefab;
            public string Name;
            public string Id => AssetAvailability.Key(Prefab);
            public float Footprint;
            public float3 Offset;
        }

        private readonly EntityManager _entities;
        private readonly EntityQuery _prefabs;
        private readonly EntityQuery _nativeStops;
        private readonly EntityQuery _placementCandidates;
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
        private readonly Queue<Request> _retryPlacements = new Queue<Request>();
        private int _confirmationFrames;
        private bool _retryFailedStops;
        private bool _repairPlacement;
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
            // This broader query is diagnostic. Only eligible standalone stops can serve a line.
            _placementCandidates = entities.CreateEntityQuery(ComponentType.ReadOnly<BusStop>(),
                ComponentType.ReadOnly<PrefabRef>(), ComponentType.ReadOnly<Transform>());
            _definition = entities.CreateArchetype(ComponentType.ReadWrite<CreationDefinition>(), ComponentType.ReadWrite<ObjectDefinition>(),
                ComponentType.ReadWrite<Updated>());
        }

        private ISet<Entity> _excludedStops;

        public bool Begin(NativeArray<PlannedLine> selected, NativeArray<RoadsideStop> sites, float transferSnap, float blockLength,
            string[] modelIds = null, bool retryFailedStops = false, ISet<Entity> excludedStops = null)
        {
            ResetBatch();
            _retryFailedStops = retryFailedStops;
            _excludedStops = excludedStops;
            _models.Clear();
            var selectedIds = modelIds == null ? null : new HashSet<string>(modelIds, System.StringComparer.Ordinal);
            float footprint = float.MaxValue;
            foreach (StopModel model in FindModels())
            {
                if (selectedIds != null && !selectedIds.Contains(model.Id)) continue;
                _models.Add(model);
                footprint = math.min(footprint, model.Footprint);
            }
            bool selectionChanged = selectedIds != null && _models.Count != selectedIds.Count;
            if (_models.Count == 0 || (selectionChanged && !retryFailedStops))
            {
                ModEntry.Log.Warn("No placeable native roadside bus stop prefab is available.");
                return false;
            }
            if (selectionChanged)
                ModEntry.Log.Warn("Some checked stop styles are unavailable. Using the remaining checked styles.");
            ModEntry.Log.Info($"Selected {_models.Count} roadside stop styles: {string.Join(", ", _models.ConvertAll(m => m.Id + " " + m.Name))}.");
            float reuse = math.max(footprint, math.min(transferSnap, blockLength * 0.25f));
            _reuseDistanceSquared = reuse * reuse;
            IndexNativeStops();
            RememberExistingPlacementCandidates();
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
            var prefabs = _entities.World.GetExistingSystemManaged<PrefabSystem>();
            var items = new List<object>();
            foreach (var model in FindModels())
            {
                UI.ModelArtwork.Resolve(prefabs, model.Prefab, out var thumbnail, out var icon);
                var source = UI.ModelArtwork.Source(prefabs, model.Prefab);
                items.Add(new { id=model.Id, name=model.Name, width=math.round(model.Footprint*10f)/10f, thumbnail, icon,
                    subscribed = source.Subscribed, package = source.Package });
            }
            return items.ToArray();
        }

        private List<StopModel> FindModels()
        {
            var models = new List<StopModel>();
            var prefabSystem = _entities.World.GetExistingSystemManaged<PrefabSystem>();
            using NativeArray<Entity> candidates = _prefabs.ToEntityArray(Allocator.Temp);
            foreach (Entity prefab in candidates)
            {
                TransportStopData stop = _entities.GetComponentData<TransportStopData>(prefab);
                RouteConnectionData connection = _entities.GetComponentData<RouteConnectionData>(prefab);
                PlaceableObjectData placement = _entities.GetComponentData<PlaceableObjectData>(prefab);
                if (!AssetAvailability.SupportsRoadsideBusPlacement(stop, connection, placement.m_Flags) ||
                    !_entities.GetComponentData<ObjectData>(prefab).m_Archetype.Valid)
                {
                    continue;
                }
                ObjectGeometryData geometry = _entities.GetComponentData<ObjectGeometryData>(prefab);
                float width = math.cmax(geometry.m_Bounds.max.xz - geometry.m_Bounds.min.xz);
                if (!(width > 0f) || !math.isfinite(width) || !AssetAvailability.Usable(_entities, prefabSystem, prefab)) continue;
                string name = prefabSystem.GetPrefabName(prefab);
                if (!string.IsNullOrWhiteSpace(name))
                    models.Add(new StopModel { Prefab = prefab, Name = name, Footprint = width, Offset = placement.m_PlacementOffset });
            }
            models.Sort((a,b) => {
                int order = StringComparer.Ordinal.Compare(a.Name,b.Name);
                return order != 0 ? order : a.Prefab.Index.CompareTo(b.Prefab.Index);
            });
            return models;
        }

        // GenerateObjects runs after this system. Allow native attachment and
        // initialization to settle before either confirming or retrying a stop.
        public bool Step()
        {
            ClearDefinitions();
            if (_pendingPlacements.Count > 0)
            {
                CollectPlacements(_placedForAudit, true);
                bool unresolved = _pendingPlacements.Exists(request => request.Stop == Entity.Null);
                if (unresolved && --_confirmationFrames > 0) return false;
                FinishPlacementAttempts();
            }

            if (_cursor < _requests.Count || _retryPlacements.Count > 0)
            {
                var prefabs = _entities.World.GetExistingSystemManaged<PrefabSystem>();
                var available = _models.FindAll(model => AssetAvailability.Usable(_entities, prefabs, model.Prefab));
                if (_cursor < _requests.Count)
                {
                    int end = math.min(_requests.Count, _cursor + 24);
                    for (; _cursor < end; _cursor++)
                    {
                        Request request = _requests[_cursor];
                        if (request.Stop != Entity.Null && !IsResolved(request)) request.Stop = Entity.Null;
                        if (request.Stop == Entity.Null) IssuePlacement(request, available);
                    }
                }
                else
                {
                    // Isolate retries from other creations in the same modification frame.
                    IssuePlacement(_retryPlacements.Dequeue(), available);
                }
                _confirmationFrames = _repairPlacement ? 8 : _retryFailedStops ? 5 : 1;
                return false;
            }

            int found = 0;
            foreach (Request request in _requests)
            {
                if (!IsResolved(request) && request.Stop != Entity.Null)
                {
                    Entity previous = request.Stop;
                    bool stillExists = _entities.Exists(previous) && !_entities.HasComponent<Deleted>(previous) &&
                        !_entities.HasComponent<Destroyed>(previous);
                    request.Failure = "stopLostAfterPlacement";
                    request.Stop = Entity.Null;
                    if (AssetAvailability.ShouldRetryStop(_retryFailedStops, RoadAvailable(request.Site.Road),
                        stillExists, request.Attempts))
                    {
                        ModEntry.Log.Warn($"Previously confirmed bus stop {previous} disappeared on road {request.Site.Road}. Retrying.");
                        _retryPlacements.Enqueue(request);
                    }
                }
                if (request.Stop != Entity.Null)
                {
                    found++;
                }
            }
            if (_retryPlacements.Count > 0) return false;
            ModEntry.Log.Info($"Native bus stops: {found}/{_requests.Count} confirmed on the map, {_reused} reused, {_placedForAudit.Count} placed.");
            foreach (StopModel model in _models)
            {
                int count = 0;
                foreach (Entity stop in _placedForAudit.Keys)
                    if (_entities.TryGetComponent(stop, out PrefabRef prefab) && prefab.m_Prefab == model.Prefab)
                        count++;
                if (count > 0)
                    ModEntry.Log.Info($"Placed stop model {model.Id} {model.Name}: {count}.");
            }
            return true;
        }

        public (Entity Stop, RoadsideStop Site) ResolvedAt(int line, int call)
        {
            Request request = _calls[line][call];
            return (IsResolved(request) ? request.Stop : Entity.Null, request.Site);
        }

        internal string FailureAt(int line, int call)
        {
            Request request = _calls[line][call];
            if (!RoadAvailable(request.Site.Road)) return "stopRoadUnavailable";
            return request.Failure ?? "stopLostAfterPlacement";
        }

        private bool RoadAvailable(Entity road) => _entities.HasComponent<Game.Net.Road>(road) &&
            !_entities.HasComponent<Deleted>(road) && !_entities.HasComponent<Destroyed>(road) &&
            !_entities.HasComponent<Temp>(road);

        private bool IsResolved(Request request) => request.Stop != Entity.Null &&
            !_entities.HasComponent<Deleted>(request.Stop) && !_entities.HasComponent<Destroyed>(request.Stop) &&
            !_entities.HasComponent<Temp>(request.Stop) && _entities.HasComponent<BusStop>(request.Stop) &&
            _entities.TryGetComponent(request.Stop, out Attached attachment) && attachment.m_Parent == request.Site.Road &&
            RoadAvailable(request.Site.Road);

        private void IssuePlacement(Request request, List<StopModel> available)
        {
            if (!RoadAvailable(request.Site.Road) || available.Count == 0)
            {
                request.Failure = available.Count == 0 ? "stopModelUnavailable" : "stopRoadUnavailable";
                return;
            }
            if (request.Attempts == 0)
                request.Model = available[_seeds.Next(available.Count)];
            else
            {
                // Prefer a narrower unchecked style. If the player checked just one,
                // retry the same style with a separate native creation request.
                request.Model = ChooseRetryModel(available, request);
                ModEntry.Log.Info($"Retrying bus stop on road {request.Site.Road}, attempt {request.Attempts + 1}: {request.Model.Name}.");
            }
            request.Attempts++;
            request.TriedModels.Add(request.Model.Prefab);
            request.Seed = (ushort)_seeds.Next(1, 65536);
            request.Failure = null;
            Queue(request.Site, request.Seed, request.Model);
            _pendingPlacements.Add(request);
        }

        private static StopModel ChooseRetryModel(List<StopModel> available, Request request)
        {
            StopModel best = available[0];
            foreach (StopModel model in available)
            {
                bool untried = !request.TriedModels.Contains(model.Prefab);
                bool bestUntried = !request.TriedModels.Contains(best.Prefab);
                if (untried != bestUntried ? untried : model.Footprint < best.Footprint)
                    best = model;
            }
            return best;
        }

        private void FinishPlacementAttempts()
        {
            foreach (Request request in _pendingPlacements)
            {
                if (request.Stop != Entity.Null) continue;
                bool roadAvailable = RoadAvailable(request.Site.Road);
                bool relatedObject = InspectUnconfirmedPlacement(request, out string diagnostic);
                request.Failure = !roadAvailable ? "stopRoadUnavailable" :
                    relatedObject ? "stopPlacementUnverified" : "stopPlacementMissing";
                ModEntry.Log.Warn($"Bus stop attempt {request.Attempts} could not be confirmed: {request.Model.Name}, " +
                    $"road {request.Site.Road}, position {request.Site.Position}, seed {request.Seed}: {diagnostic}. " +
                    $"Planned road available: {roadAvailable}.");
                // Do not duplicate a possible native placement that is still present
                // or attached elsewhere. Never claim an ambiguous object as ours.
                if (AssetAvailability.ShouldRetryStop(_retryFailedStops, roadAvailable, relatedObject, request.Attempts))
                    _retryPlacements.Enqueue(request);
            }
            ForgetPendingPlacements();
        }

        private bool InspectUnconfirmedPlacement(Request request, out string diagnostic)
        {
            int possible = 0;
            Entity last = Entity.Null, parent = Entity.Null;
            bool temporary = false, deleted = false;
            float3 expected = PlacementPosition(request.Site, request.Model.Offset);
            quaternion facing = ToolUtils.CalculateRotation((-request.Site.Outward).xz);
            using var objects = _placementCandidates.ToEntityArray(Allocator.Temp);
            foreach (Entity stop in objects)
            {
                if (_stopsAtBatchStart.Contains(stop) || _placedForAudit.ContainsKey(stop) ||
                    _entities.GetComponentData<PrefabRef>(stop).m_Prefab != request.Model.Prefab) continue;
                Transform transform = _entities.GetComponentData<Transform>(stop);
                float distance = math.distancesq(transform.m_Position.xz, expected.xz);
                if (distance > 16f) continue;
                bool seedMatches = _entities.TryGetComponent(stop, out PseudoRandomSeed seed) && seed.m_Seed == request.Seed;
                float rotationMatch = math.abs(math.dot(transform.m_Rotation.value, facing.value));
                if (AssetAvailability.StopPlacementEvidence(distance, rotationMatch, seedMatches) == 0) continue;
                last = stop;
                parent = _entities.TryGetComponent(stop, out Attached attachment) ? attachment.m_Parent : Entity.Null;
                temporary = _entities.HasComponent<Temp>(stop);
                deleted = _entities.HasComponent<Deleted>(stop) || _entities.HasComponent<Destroyed>(stop);
                if (!deleted) possible++;
            }
            diagnostic = last == Entity.Null ? "no new object with the expected model, pose or seed" :
                $"{possible} possible live matches; last object {last}, attachment {parent}, temporary {temporary}, deleted {deleted}";
            return possible != 0;
        }

        private void RememberExistingPlacementCandidates()
        {
            using var entities = _placementCandidates.ToEntityArray(Allocator.Temp);
            foreach (Entity stop in entities) _stopsAtBatchStart.Add(stop);
        }

        private void ForgetPendingPlacements()
        {
            RememberExistingPlacementCandidates();
            _pendingPlacements.Clear();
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
                if (_excludedStops?.Contains(stop) == true) continue;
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
                if (request.Stop != Entity.Null || !_stopsByRoad.TryGetValue(request.Site.Road, out List<Entity> candidates)) continue;
                float3 expected = PlacementPosition(request.Site, request.Model.Offset);
                quaternion rotation = ToolUtils.CalculateRotation((-request.Site.Outward).xz);
                Entity match = Entity.Null;
                int bestEvidence = 0;
                bool ambiguous = false;
                foreach (Entity stop in candidates)
                {
                    if (_stopsAtBatchStart.Contains(stop) || output.ContainsKey(stop) ||
                        !_entities.TryGetComponent(stop, out PrefabRef prefab) || prefab.m_Prefab != request.Model.Prefab)
                        continue;
                    Transform transform = _entities.GetComponentData<Transform>(stop);
                    float distance = math.distancesq(transform.m_Position.xz, expected.xz);
                    bool seedMatches = _entities.TryGetComponent(stop, out PseudoRandomSeed seed) && seed.m_Seed == request.Seed;
                    float rotationMatch = math.abs(math.dot(transform.m_Rotation.value, rotation.value));
                    int evidence = AssetAvailability.StopPlacementEvidence(distance, rotationMatch, seedMatches);
                    if (evidence == 0 || evidence < bestEvidence) continue;
                    bool competing = false;
                    foreach (Request other in _pendingPlacements)
                    {
                        if (other == request || other.Stop != Entity.Null ||
                            other.Site.Road != request.Site.Road || other.Model.Prefab != request.Model.Prefab) continue;
                        float3 otherPosition = PlacementPosition(other.Site, other.Model.Offset);
                        quaternion otherRotation = ToolUtils.CalculateRotation((-other.Site.Outward).xz);
                        float otherDistance = math.distancesq(transform.m_Position.xz, otherPosition.xz);
                        float otherAngle = math.abs(math.dot(transform.m_Rotation.value, otherRotation.value));
                        bool otherSeed = _entities.TryGetComponent(stop, out PseudoRandomSeed objectSeed) &&
                            objectSeed.m_Seed == other.Seed;
                        if (AssetAvailability.StopPlacementEvidence(otherDistance, otherAngle, otherSeed) < evidence) continue;
                        competing = true;
                        break;
                    }
                    if (competing) continue;
                    if (evidence == bestEvidence)
                    {
                        ambiguous = true;
                        continue;
                    }
                    bestEvidence = evidence;
                    ambiguous = false;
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
            ForgetPendingPlacements();
        }

        // Hand off proven placements for deferred cleanup after provisional routes
        // are retired. Never transfer a platform reused from before this repair.
        internal void FinishRepair(Dictionary<Entity,(Entity Road,float3 Position)> abandoned)
        {
            if(abandoned!=null)SnapshotPlacements(abandoned);
            ClearDefinitions();
            Reset();
        }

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
            if(!Begin(plan,sites,0f,1f,new[]{selected.Id}))return false;
            _repairPlacement = true;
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
            _excludedStops = null;
            // Also called after deserialization, when entity handles from the previous city are stale.
            _issuedDefinitions.Clear();
            _requests.Clear();
            _pendingPlacements.Clear();
            _requestsByRoad.Clear();
            _stopsByRoad.Clear();
            _stopsAtBatchStart.Clear();
            _calls = null;
            _retryPlacements.Clear();
            _confirmationFrames = 0;
            _repairPlacement = _retryFailedStops = false;
            _cursor = 0;
            _reused = 0;
        }

        public void Dispose()
        {
            _nativeStops.Dispose();
            _prefabs.Dispose();
            _placementCandidates.Dispose();
        }
    }
}
