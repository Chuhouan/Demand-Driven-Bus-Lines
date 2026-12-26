using System;
using Game.Common;
using Game.Prefabs;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using UnityEngine;
using Colossal.Collections;
using Colossal.Entities;
using DemandBusLines.Planning;

namespace DemandBusLines.Writing
{
    internal struct RouteGuide
    {
        public float3 Position;
        public Entity Lane;
        public float LanePosition;
    }

    // Emits bus lines as ordinary game entities. The component sets come from the bus prefab's
    // own prebuilt archetypes, so the game's route systems recognise the result without any
    // involvement from the interactive route tool.
    public sealed class LineWriter : IDisposable
    {
        private readonly EntityManager _entities;
        private readonly EntityQuery _prefabQuery;
        private readonly EntityQuery _boardingQuery;

        private Entity _prefab;
        private RouteData _routeData;
        private TransportLineData _lineData;
        private bool _searched;

        // Legacy fallback for saves without our separate, remapped service index.
        // The game can rewrite this mask when the player edits route policies.
        public const uint OwnedMarker = 1u << 31;
        public const uint PendingMarker = 1u << 28;
        public const uint AuditedMarker = 1u << 29;

        public LineWriter(EntityManager entities)
        {
            _entities = entities;
            _prefabQuery = entities.CreateEntityQuery(
                ComponentType.ReadOnly<PrefabData>(),
                ComponentType.ReadOnly<RouteData>(),
                ComponentType.ReadOnly<TransportLineData>());
            _boardingQuery = entities.CreateEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Game.Routes.TransportStop>(), ComponentType.ReadOnly<BoardingVehicle>(),
                    ComponentType.ReadOnly<ConnectedRoute>(), ComponentType.ReadOnly<PrefabRef>(), ComponentType.ReadOnly<Owner>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Game.Objects.Object>(),
                    ComponentType.ReadOnly<Waypoint>(), ComponentType.ReadOnly<Game.Tools.Temp>() }
            });
        }

        public Entity Prefab => _prefab;

        public TransportLineData LineData => _lineData;

        public bool TryResolve()
        {
            if (_prefab != Entity.Null && _entities.Exists(_prefab))
            {
                return true;
            }

            _prefab = Entity.Null;
            if (_searched && _prefabQuery.IsEmptyIgnoreFilter)
            {
                return false;
            }
            _searched = true;

            using (NativeArray<Entity> candidates = _prefabQuery.ToEntityArray(Allocator.Temp))
            {
                for (int i = 0; i < candidates.Length; i++)
                {
                    TransportLineData line = _entities.GetComponentData<TransportLineData>(candidates[i]);
                    if (line.m_TransportType != TransportType.Bus || !line.m_PassengerTransport)
                    {
                        continue;
                    }

                    RouteData route = _entities.GetComponentData<RouteData>(candidates[i]);
                    if (!route.m_RouteArchetype.Valid || !route.m_ConnectedArchetype.Valid || !route.m_SegmentArchetype.Valid)
                    {
                        continue;
                    }

                    // Without road connection data the game never snaps our stops to a lane, and
                    // an unsnapped stop silently kills every leg that touches it.
                    if (!_entities.HasComponent<RouteConnectionData>(candidates[i]))
                    {
                        continue;
                    }
                    RouteConnectionData connection = _entities.GetComponentData<RouteConnectionData>(candidates[i]);
                    if (connection.m_RouteConnectionType != RouteConnectionType.Road ||
                        (connection.m_RouteRoadType & Game.Net.RoadTypes.Car) == 0)
                    {
                        continue;
                    }

                    _prefab = candidates[i];
                    _routeData = route;
                    _lineData = line;
                    ModEntry.Log.Info($"Bus line prefab resolved: entity {candidates[i].Index}, {candidates.Length} candidates scanned, road type {connection.m_RouteRoadType}, size {connection.m_RouteSizeClass}; headway {GameUnits.ToMinutes(line.m_DefaultVehicleInterval):F2} game min, dwell {GameUnits.ToMinutes(line.m_StopDuration):F2} game min, unbunching {line.m_DefaultUnbunchingFactor:F2}.");
                    return true;
                }
            }

            ModEntry.Log.Warn("No usable bus line prefab found; line emission is disabled.");
            return false;
        }

        // A closed loop needs at least three distinct stops. Stops are given in visiting order;
        // the segment between the last and the first stop is implied by RouteFlags.Complete.
        internal Entity Emit(NativeArray<Entity> stops, Color32 color, ushort ticketPrice, PlannedLine plan, bool night,
            RouteGuide[][] guidance = null, bool repairingShuttle = false, Entity[] vehicleModels = null)
        {
            int minimumStops = plan.FixedHub == Entity.Null && !repairingShuttle ? 3 : 2;
            if (stops.Length < minimumStops || !TryResolve() || (guidance != null && !_routeData.m_WaypointArchetype.Valid))
            {
                return Entity.Null;
            }
            for (int i = 0; i < stops.Length; i++)
            {
                if (!IsNativeBusStop(stops[i]))
                {
                    return Entity.Null;
                }
            }

            int count = stops.Length;
            if (guidance != null)
                for (int i = 0; i < guidance.Length; i++) count += guidance[i].Length;
            Entity line = _entities.CreateEntity(_routeData.m_RouteArchetype);

            NativeArray<Entity> stopEntities = default, legEntities = default;
            try
            {
                if (vehicleModels != null && vehicleModels.Length > 0)
                {
                    var prefabs = _entities.World.GetExistingSystemManaged<PrefabSystem>();
                    var vehicles = _entities.GetBuffer<VehicleModel>(line);
                    vehicles.Clear();
                    foreach (Entity model in vehicleModels)
                    {
                        if (!AssetAvailability.Usable(_entities, prefabs, model))
                            throw new InvalidOperationException("Selected bus became unavailable.");
                        vehicles.Add(new VehicleModel { m_PrimaryPrefab = model, m_SecondaryPrefab = Entity.Null });
                    }
                }
                // Owner must be stamped here, not left to Game.Routes.ReferencesSystem: that system
                // runs in Modification2B, and Burst jobs before it (RoutePathReadySystem among them)
                // index a BufferLookup with owner.m_Owner without checking it for Entity.Null.
                stopEntities = new NativeArray<Entity>(count, Allocator.Temp);
                legEntities = new NativeArray<Entity>(count, Allocator.Temp);
                int nextWaypoint = 0;
                for (int i = 0; i < stops.Length; i++)
                {
                    float3 position = _entities.GetComponentData<Game.Objects.Transform>(stops[i]).m_Position;
                    Entity stop = CreateWaypoint(line, nextWaypoint, position, _routeData.m_ConnectedArchetype);
                    stopEntities[nextWaypoint++] = stop;
                    _entities.SetComponentData(stop, new Connected(stops[i]));
                    if (guidance == null) continue;
                    foreach (RouteGuide guide in guidance[i])
                    {
                        Entity waypoint = CreateWaypoint(line, nextWaypoint, guide.Position, _routeData.m_WaypointArchetype);
                        stopEntities[nextWaypoint++] = waypoint;
                        _entities.SetComponentData(waypoint, new RouteLane(guide.Lane, guide.Lane, guide.LanePosition, guide.LanePosition));
                    }
                }

                for (int i = 0; i < count; i++)
                {
                    Entity leg = _entities.CreateEntity(_routeData.m_SegmentArchetype);
                    legEntities[i] = leg;
                    _entities.SetComponentData(leg, new Segment(i));
                    _entities.SetComponentData(leg, new PrefabRef(_prefab));
                    _entities.SetComponentData(leg, new Owner(line));
                }

                DynamicBuffer<RouteWaypoint> waypoints = _entities.GetBuffer<RouteWaypoint>(line);
                DynamicBuffer<RouteSegment> segments = _entities.GetBuffer<RouteSegment>(line);
                CollectionUtils.ResizeInitialized(waypoints, count);
                CollectionUtils.ResizeInitialized(segments, count);
                for (int i = 0; i < count; i++)
                {
                    waypoints[i] = new RouteWaypoint(stopEntities[i]);
                    segments[i] = new RouteSegment(legEntities[i]);
                }

                // TransportLineSystem recomputes interval and fare from the prefab every tick, so the
                // only durable way to set a fare is the modifier buffer plus the PaidTicket option.
                DynamicBuffer<RouteModifier> modifiers = _entities.GetBuffer<RouteModifier>(line);
                CollectionUtils.ResizeInitialized(modifiers, 2);
                modifiers[(int)RouteModifierType.TicketPrice] = new RouteModifier { m_Delta = new float2(ticketPrice, 0f) };
                float cycle = FleetBudget.CycleDuration(plan, _lineData.m_StopDuration);
                float intervalFactor = ServiceProfile.IntervalFactor(cycle, _lineData.m_DefaultVehicleInterval, night ? plan.NightBuses : plan.DayBuses);
                modifiers[(int)RouteModifierType.VehicleInterval] = new RouteModifier { m_Delta = new float2(0f, intervalFactor - 1f) };

                uint options = OwnedMarker | PendingMarker | (1u << (int)RouteOption.Inactive) | ServiceProfile.Encode(plan);
                if (ticketPrice > 0)
                {
                    options |= 1u << (int)RouteOption.PaidTicket;
                }

                _entities.SetComponentData(line, new PrefabRef(_prefab));
                _entities.SetComponentData(line, new Route { m_Flags = RouteFlags.Complete, m_OptionMask = options });
                _entities.SetComponentData(line, new Game.Routes.Color(color));
                // RoutesModifiedSystem only registers passenger edges on creation if their owner
                // has TransportLine. The Inactive option above prevents dispatch during the audit.
                // The segment archetype initially has zero distance and duration, so it cannot carry
                // passenger traffic before TransportLineSystem publishes the audited service.
                if (_entities.HasComponent<TransportLine>(line))
                    _entities.SetComponentData(line, new TransportLine(_lineData));
                else
                    _entities.AddComponentData(line, new TransportLine(_lineData));
                _entities.AddComponent<HiddenRoute>(line);

                // Deliberately no Applied tag. RouteBufferSystem only hands out a render buffer slot
                // when a route is Created and NOT Applied; tagging it here leaves m_Index at 0, and
                // every line then force-marks slot 0 dirty each frame. UpdateBufferJob dereferences
                // that slot's entity without an existence check, so once slot 0's own route is
                // destroyed the game reads a freed entity and crashes natively.
                return line;
            }
            catch
            {
                // Route buffers may not have been filled yet. Only these newly
                // allocated children belong to this failed creation.
                if (stopEntities.IsCreated) foreach (Entity child in stopEntities) MarkDeleted(child);
                if (legEntities.IsCreated) foreach (Entity leg in legEntities) MarkDeleted(leg);
                MarkDeleted(line);
                throw;
            }
            finally
            {
                if (stopEntities.IsCreated) stopEntities.Dispose();
                if (legEntities.IsCreated) legEntities.Dispose();
            }
        }

        private Entity CreateWaypoint(Entity route, int index, float3 position, EntityArchetype archetype)
        {
            Entity waypoint = _entities.CreateEntity(archetype);
            try
            {
                _entities.SetComponentData(waypoint, new Waypoint(index));
                _entities.SetComponentData(waypoint, new Position(position));
                _entities.SetComponentData(waypoint, new PrefabRef(_prefab));
                _entities.SetComponentData(waypoint, new Owner(route));
                return waypoint;
            }
            catch
            {
                MarkDeleted(waypoint);
                throw;
            }
        }

        public void Activate(Entity line, PlannedLine plan, bool night)
        {
            Route route = _entities.GetComponentData<Route>(line);
            route.m_OptionMask &= ~((1u << (int)RouteOption.Inactive) | ServiceProfile.ProfileMask);
            route.m_OptionMask |= OwnedMarker | PendingMarker | ServiceProfile.Encode(plan);
            _entities.SetComponentData(line, route);
            float cycle = FleetBudget.CycleDuration(plan, _lineData.m_StopDuration);
            float interval = ServiceProfile.IntervalFactor(cycle, _lineData.m_DefaultVehicleInterval,
                night ? plan.NightBuses : plan.DayBuses);
            DynamicBuffer<RouteModifier> modifiers = _entities.GetBuffer<RouteModifier>(line);
            modifiers[(int)RouteModifierType.VehicleInterval] =
                new RouteModifier { m_Delta = new float2(0f, interval - 1f) };
            if (!_entities.HasComponent<TransportLine>(line))
                _entities.AddComponentData(line, new TransportLine(_lineData));
            if (!_entities.HasComponent<Updated>(line)) _entities.AddComponent<Updated>(line);
            RefreshPassengerPaths(line);
        }

        internal void Publish(Entity line, PlannedLine plan)
        {
            Route route = _entities.GetComponentData<Route>(line);
            route.m_OptionMask &= ~(PendingMarker | ServiceProfile.ProfileMask);
            route.m_OptionMask |= OwnedMarker | AuditedMarker | ServiceProfile.Encode(plan);
            _entities.SetComponentData(line, route);
            _entities.RemoveComponent<HiddenRoute>(line);
        }

        internal void RefreshPassengerPaths(Entity line)
        {
            if (!_entities.HasComponent<TransportLine>(line) ||
                !_entities.HasBuffer<RouteWaypoint>(line) || !_entities.HasBuffer<RouteSegment>(line)) return;
            // Native pathfinding updates the individual stop and ride edges.
            using var waypoints = _entities.GetBuffer<RouteWaypoint>(line, true).ToNativeArray(Allocator.Temp);
            using var segments = _entities.GetBuffer<RouteSegment>(line, true).ToNativeArray(Allocator.Temp);
            foreach (RouteWaypoint waypoint in waypoints) MarkPassengerPathDirty(waypoint.m_Waypoint);
            foreach (RouteSegment segment in segments) MarkPassengerPathDirty(segment.m_Segment);
        }

        private void MarkPassengerPathDirty(Entity entity)
        {
            if (_entities.Exists(entity) && !_entities.HasComponent<Deleted>(entity) &&
                !_entities.HasComponent<PathfindUpdated>(entity))
                _entities.AddComponent<PathfindUpdated>(entity);
        }

        internal bool IsNativeBusStop(Entity stop)
        {
            return _entities.HasComponent<BusStop>(stop) && _entities.HasComponent<Game.Objects.Object>(stop) &&
                _entities.HasComponent<Game.Objects.Transform>(stop) && _entities.HasComponent<BoardingVehicle>(stop) &&
                _entities.HasBuffer<ConnectedRoute>(stop) && !_entities.HasComponent<Deleted>(stop) && !_entities.HasComponent<Game.Tools.Temp>(stop);
        }

        public bool HasBoardingStops(Entity line)
        {
            if (!_entities.HasBuffer<RouteWaypoint>(line) || !_entities.HasBuffer<RouteSegment>(line))
            {
                return false;
            }
            DynamicBuffer<RouteWaypoint> stops = _entities.GetBuffer<RouteWaypoint>(line, true);
            if (stops.Length < 2 || _entities.GetBuffer<RouteSegment>(line, true).Length != stops.Length)
            {
                return false;
            }
            int boarding = 0;
            for (int i = 0; i < stops.Length; i++)
            {
                Entity waypoint = stops[i].m_Waypoint;
                if (!_entities.Exists(waypoint)) return false;
                if (!_entities.TryGetComponent(waypoint, out Connected connected)) continue;
                if (!IsNativeBusStop(connected.m_Connected))
                {
                    return false;
                }
                boarding++;
            }
            return boarding >= 2;
        }

        public void RemoveDetachedBoardingEndpoints()
        {
            if (_prefab == Entity.Null)
            {
                return;
            }
            // A route edited with the native tool may replace a waypoint without calling Retire.
            using NativeArray<Entity> endpoints = _boardingQuery.ToEntityArray(Allocator.Temp);
            foreach (Entity endpoint in endpoints)
            {
                if (_entities.GetComponentData<PrefabRef>(endpoint).m_Prefab != _prefab)
                {
                    continue;
                }
                Entity waypoint = _entities.GetComponentData<Owner>(endpoint).m_Owner;
                if (!_entities.TryGetComponent(waypoint, out Connected connected) ||
                    connected.m_Connected != endpoint || _entities.HasComponent<Deleted>(waypoint))
                {
                    MarkDeleted(endpoint);
                }
            }
        }

        public void Retire(Entity line)
        {
            if (line == Entity.Null || !_entities.Exists(line))
            {
                return;
            }

            // Deleting the route alone would orphan its stops and legs; the game only cascades
            // from the buffers, so mark every element first. Snapshot before marking: adding
            // Deleted is a structural change and must not run against a live buffer walk.
            NativeList<Entity> doomed = new NativeList<Entity>(16, Allocator.Temp);
            if (_entities.HasBuffer<RouteWaypoint>(line))
            {
                DynamicBuffer<RouteWaypoint> waypoints = _entities.GetBuffer<RouteWaypoint>(line);
                for (int i = 0; i < waypoints.Length; i++)
                {
                    Entity waypoint = waypoints[i].m_Waypoint;
                    doomed.Add(waypoint);
                    if (_entities.TryGetComponent(waypoint, out Connected connected) &&
                        _entities.TryGetComponent(connected.m_Connected, out Owner owner) && owner.m_Owner == waypoint &&
                        _entities.TryGetComponent(connected.m_Connected, out PrefabRef prefab) && prefab.m_Prefab == _prefab)
                    {
                        doomed.Add(connected.m_Connected);
                    }
                }
            }
            if (_entities.HasBuffer<RouteSegment>(line))
            {
                DynamicBuffer<RouteSegment> segments = _entities.GetBuffer<RouteSegment>(line);
                for (int i = 0; i < segments.Length; i++)
                {
                    doomed.Add(segments[i].m_Segment);
                }
            }
            for (int i = 0; i < doomed.Length; i++)
            {
                MarkDeleted(doomed[i]);
            }
            doomed.Dispose();
            MarkDeleted(line);
        }

        private void MarkDeleted(Entity entity)
        {
            if (entity != Entity.Null && _entities.Exists(entity) && !_entities.HasComponent<Deleted>(entity))
            {
                _entities.AddComponent<Deleted>(entity);
            }
        }

        public void Dispose()
        {
            _prefabQuery.Dispose();
            _boardingQuery.Dispose();
        }
    }
}
