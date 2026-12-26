using Game.Common;
using Game.Creatures;
using Game.Pathfind;
using Game.Prefabs;
using Game.Routes;
using Game.Tools;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Evaluation
{
    public partial class RidershipMonitor
    {
        private EntityQuery _humanPathQuery;
        private EntityQuery _busPathRoutes;

        private void CreatePassengerPathQueries()
        {
            _humanPathQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Human>(), ComponentType.ReadOnly<PathOwner>(),
                    ComponentType.ReadOnly<PathElement>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Temp>() }
            });
            _busPathRoutes = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<TransportLine>(), ComponentType.ReadOnly<Route>(),
                    ComponentType.ReadOnly<RouteSegment>(), ComponentType.ReadOnly<RouteWaypoint>(),
                    ComponentType.ReadOnly<PrefabRef>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Temp>() }
            });
        }

        private void LogPassengerPaths()
        {
            using var modSegments = new NativeHashSet<Entity>(256, Allocator.Temp);
            using var otherSegments = new NativeHashSet<Entity>(256, Allocator.Temp);
            using var modWaypoints = new NativeHashSet<Entity>(256, Allocator.Temp);
            using var stops = new NativeHashSet<Entity>(256, Allocator.Temp);
            var runningRoutes = _planner.EmittedRoutes;
            using var ownedRoutes = new NativeHashSet<Entity>(math.max(1, runningRoutes.Length), Allocator.Temp);
            foreach (Entity route in runningRoutes) ownedRoutes.Add(route);
            using var lines = _busPathRoutes.ToEntityArray(Allocator.Temp);
            var routeSettings = GetComponentLookup<Route>(true);
            var prefabs = GetComponentLookup<PrefabRef>(true);
            var data = GetComponentLookup<TransportLineData>(true);
            var connections = GetComponentLookup<Connected>(true);
            var segments = GetBufferLookup<RouteSegment>(true);
            var waypoints = GetBufferLookup<RouteWaypoint>(true);
            foreach (Entity line in lines)
            {
                if (!data.TryGetComponent(prefabs[line].m_Prefab, out TransportLineData prefab) ||
                    prefab.m_TransportType != TransportType.Bus || !prefab.m_PassengerTransport ||
                    RouteUtils.CheckOption(routeSettings[line], RouteOption.Inactive)) continue;

                bool owned = ownedRoutes.Contains(line);
                foreach (RouteSegment segment in segments[line])
                {
                    if (owned) modSegments.Add(segment.m_Segment);
                    else otherSegments.Add(segment.m_Segment);
                }
                if (!owned) continue;
                foreach (RouteWaypoint waypoint in waypoints[line])
                {
                    if (!connections.TryGetComponent(waypoint.m_Waypoint, out Connected connection)) continue;
                    modWaypoints.Add(waypoint.m_Waypoint);
                    stops.Add(waypoint.m_Waypoint);
                    stops.Add(connection.m_Connected);
                }
            }

            LogRegisteredPassengerEdges(modSegments, modWaypoints, otherSegments);
            using var people = _humanPathQuery.ToEntityArray(Allocator.Temp);
            var paths = GetBufferLookup<PathElement>(true);
            var owners = GetComponentLookup<PathOwner>(true);
            int usable = 0, usingMod = 0, usingOther = 0, atModStop = 0, onModSegment = 0;
            foreach (Entity person in people)
            {
                PathOwner owner = owners[person];
                if ((owner.m_State & (PathFlags.Failed | PathFlags.Obsolete | PathFlags.Pending)) != 0) continue;
                DynamicBuffer<PathElement> path = paths[person];
                int start = math.max(0, owner.m_ElementIndex);
                if (start >= path.Length) continue;
                usable++;
                bool mod = false, other = false;
                for (int i = start; i < path.Length; i++)
                {
                    Entity target = path[i].m_Target;
                    mod |= modSegments.Contains(target);
                    other |= otherSegments.Contains(target);
                    if (mod && other) break;
                }
                if (other) usingOther++;
                if (!mod) continue;
                usingMod++;
                Entity current = path[start].m_Target;
                if (stops.Contains(current)) atModStop++;
                if (modSegments.Contains(current)) onModSegment++;
            }
            ModEntry.Log.Info($"Passenger itineraries: {usable}/{people.Length} human paths with remaining usable steps; " +
                $"{usingMod} include a generated bus segment, {usingOther} include another bus segment; " +
                $"current step on a generated stop connector: {atModStop}, on a generated bus segment: {onModSegment}. " +
                $"Compared {modSegments.Count} generated and {otherSegments.Count} other bus segments.");
        }
        private void LogRegisteredPassengerEdges(NativeHashSet<Entity> segments, NativeHashSet<Entity> boarding,
            NativeHashSet<Entity> otherSegments)
        {
            var queue = World.GetExistingSystemManaged<PathfindQueueSystem>();
            if (queue == null) return;
            var container = queue.GetDataContainer(out var writer);
            writer.Complete();
            var graph = container.GetReadOnlyData();
            string inVehicle = DescribeEdges(graph, segments);
            string access = DescribeEdges(graph, boarding);
            string comparison = DescribeEdges(graph, otherSegments);
            ModEntry.Log.Info($"Passenger routing graph (native worker): generated ride legs {inVehicle}; " +
                $"generated boarding connectors {access}; other bus ride legs {comparison}.");
        }

        private static string DescribeEdges(UnsafePathfindData graph, NativeHashSet<Entity> targets)
        {
            int present = 0, day = 0, night = 0;
            foreach (Entity entity in targets)
            {
                if (!graph.GetEdge(entity, out EdgeID id)) continue;
                present++;
                PathSpecification specification = graph.GetEdge(id).m_Specification;
                if ((specification.m_Flags & EdgeFlags.Forward) == 0) continue;
                if ((specification.m_Methods & PathMethod.PublicTransportDay) != 0) day++;
                if ((specification.m_Methods & PathMethod.PublicTransportNight) != 0) night++;
            }
            return $"{present}/{targets.Count} registered, {day} forward for day, {night} forward for night";
        }
    }
}

