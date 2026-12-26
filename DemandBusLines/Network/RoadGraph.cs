using System;
using System.Collections.Generic;
using Colossal.Mathematics;
using Game.Common;
using Game.Net;
using Game.Tools;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using NetEdge = Game.Net.Edge;

namespace DemandBusLines.Network
{
    public struct RoadLink
    {
        public int From;
        public int To;
        public float Length;
        public int Twin;
        public Entity Edge;
        public float Speed;
        public bool Open;
        public bool Walkable;
        public bool Highway;
        public bool RoadsideAccess;
    }

    public struct RoadsideStop
    {
        public Entity Road;
        public float3 Position;
        public float3 RoadCenter;
        public float3 Outward;
        public float RoadFraction;
        public int TravelLink;
    }

    public struct WalkLink
    {
        public int To;
        public float Length;
    }

    // Road network at segment granularity: one vertex per intersection, one link per travel
    // direction of every bus-capable road. Lane geometry is deliberately left to the game, which
    // resolves the actual driving path between the stop positions we hand it.
    public sealed class RoadGraph : IDisposable
    {
        private readonly EntityManager _entities;
        private readonly EntityQuery _edgeQuery;

        private NativeList<float3> _nodes;
        private NativeList<RoadLink> _links;
        private NativeList<int> _offsets;
        private NativeList<int> _adjacency;
        private NativeList<int> _components;
        private readonly HashSet<int> _roadsideAccessComponents = new HashSet<int>();
        private NativeParallelMultiHashMap<int, WalkLink> _walkLinks;
        private NativeHashMap<Entity, int> _nodeLookup;
        private NativeHashMap<int, int> _bucketHead;
        private NativeList<int> _bucketNext;
        private NativeArray<float3> _anchorStart;
        private NativeArray<float3> _anchorEnd;
        private ComponentLookup<Game.Prefabs.CarLaneData> _carLaneData;
        private bool _leftHandTraffic;

        private const float BucketSize = 256f;
        internal const float MapHalfExtent = 7168f;
        private const int BucketStride = 64;

        private readonly Dictionary<Entity, int> _walkNodes = new Dictionary<Entity, int>();
        private readonly Dictionary<Entity, StreetAccess> _access = new Dictionary<Entity, StreetAccess>();
        private PathSearch _accessSearch;
        private NativeList<int> _accessNodes;
        private float _accessReach;

        // WaypointConnectionSystem only snaps a stop to a car lane within 10 game units, and it
        // picks the direction from where the stop sits. Anchoring stops on the lane itself removes
        // both risks. The inset is a fraction of the block, not a fixed distance, so it scales with
        // the city instead of assuming real-world metres; it keeps stops clear of the junction.
        private const float StopInsetShare = 0.2f;

        private int _componentCount;
        private int _largestComponent;
        private int _prunedNodes;

        public RoadGraph(EntityManager entities)
        {
            _entities = entities;
            _accessSearch = new PathSearch(1024);
            _accessNodes = new NativeList<int>(64, Allocator.Persistent);
            _edgeQuery = entities.CreateEntityQuery(new EntityQueryDesc
            {
                All = new[]
                {
                    ComponentType.ReadOnly<NetEdge>(),
                    ComponentType.ReadOnly<Curve>(),
                    ComponentType.ReadOnly<SubLane>()
                },
                None = new[]
                {
                    ComponentType.ReadOnly<Deleted>(),
                    ComponentType.ReadOnly<Destroyed>(),
                    ComponentType.ReadOnly<Temp>(),
                    // Prefab road assets carry the same components as city streets but live in
                    // their own local space; letting them in fragments the graph into thousands
                    // of pieces and snaps demand onto roads that do not exist in this city.
                    ComponentType.ReadOnly<Game.Prefabs.PrefabData>()
                }
            });

            _nodes = new NativeList<float3>(4096, Allocator.Persistent);
            _links = new NativeList<RoadLink>(8192, Allocator.Persistent);
            _offsets = new NativeList<int>(4096, Allocator.Persistent);
            _adjacency = new NativeList<int>(8192, Allocator.Persistent);
            _components = new NativeList<int>(4096, Allocator.Persistent);
            _walkLinks = new NativeParallelMultiHashMap<int, WalkLink>(8192, Allocator.Persistent);
            _nodeLookup = new NativeHashMap<Entity, int>(4096, Allocator.Persistent);
            _bucketHead = new NativeHashMap<int, int>(4096, Allocator.Persistent);
            _bucketNext = new NativeList<int>(4096, Allocator.Persistent);
            _anchorStart = new NativeArray<float3>(1, Allocator.Persistent);
            _anchorEnd = new NativeArray<float3>(1, Allocator.Persistent);
        }

        public int NodeCount => _nodes.Length;
        public int LinkCount => _links.Length;
        public int WalkNodeCount { get; private set; }
        public NativeParallelMultiHashMap<int, WalkLink>.Enumerator WalkFrom(int node) => _walkLinks.GetValuesForKey(node);
        public bool IsBuilt => _nodes.Length > 0;

        // Median street block length in game distance units; the planner's own yardstick.
        public float BlockLength { get; private set; } = 1f;
        public float MedianSpeed { get; private set; }
        public int OneWaySegments { get; private set; }

        public float3 NodePosition(int node) => _nodes[node];
        public RoadLink Link(int link) => _links[link];
        public int Degree(int node) => _offsets[node + 1] - _offsets[node];
        public int LinkAt(int node, int slot) => _adjacency[_offsets[node] + slot];
        public bool ShareComponent(int from, int to) => _components[from] == _components[to];
        internal int ComponentOf(int node) => _components[node];

        // Driving time for one link, in the same duration unit the game stores route times in:
        // PathfindJobs.CreatePath sums length / speed limit, so this is exactly that quotient.
        public float LinkDuration(int link)
        {
            RoadLink road = _links[link];
            float speed = road.Speed > 0f ? road.Speed : MedianSpeed;
            return speed > 0f ? road.Length / speed : 0f;
        }

        public bool TryFindNode(Entity node, out int index) => _nodeLookup.TryGetValue(node, out index);

        internal int ResolveBuildingAccess(Entity building, float3 position, float radius) =>
            ResolveStreetAccess(building, position, radius).Node;

        internal StreetAccess ResolveStreetAccess(Entity building, float3 position, float radius)
        {
            if (_accessReach != radius) { _access.Clear(); _accessReach = radius; }
            if (!_access.TryGetValue(building, out StreetAccess access))
            {
                access = Locate(building, position, radius);
                _access[building] = access;
            }
            return access;
        }

        internal bool IsPassengerStreet(int node)
        {
            if (!_roadsideAccessComponents.Contains(ComponentOf(node))) return false;
            for (int i = 0; i < Degree(node); i++)
            {
                RoadLink link = _links[LinkAt(node, i)];
                if ((link.Walkable || _links[link.Twin].Walkable) && _entities.HasComponent<Road>(link.Edge)) return true;
            }
            return false;
        }

        private StreetAccess Locate(Entity building, float3 position, float radius)
        {
            if (!_entities.Exists(building) || _entities.HasComponent<Deleted>(building) ||
                _entities.HasComponent<Destroyed>(building)) return new StreetAccess(-1, 0, AccessKind.Missing);
            Entity current = building;
            StreetAccess failure = new StreetAccess(-1, 0, AccessKind.NoStreet);
            bool outside = _entities.HasComponent<Game.Objects.OutsideConnection>(building);
            for (int level = 0; level < 12 && current != Entity.Null; level++)
            {
                if (_entities.HasComponent<Game.Buildings.Building>(current))
                {
                    var data = _entities.GetComponentData<Game.Buildings.Building>(current);
                    Entity road = data.m_RoadEdge;
                    if (_entities.HasComponent<NetEdge>(road) && _entities.HasComponent<Curve>(road) &&
                        _entities.HasBuffer<SubLane>(road) && !_entities.HasComponent<Deleted>(road) &&
                        !_entities.HasComponent<Destroyed>(road) && HasSidewalk(road))
                    {
                        NetEdge ends = _entities.GetComponentData<NetEdge>(road);
                        Curve curve = _entities.GetComponentData<Curve>(road);
                        float t = math.saturate(data.m_CurvePosition);
                        if (curve.m_Length > 0 && _walkNodes.TryGetValue(ends.m_Start, out int a) &&
                            _walkNodes.TryGetValue(ends.m_End, out int b))
                        {
                            var candidate = StreetAccess.FromFrontage(this, _accessSearch, _accessNodes,
                                a, b, curve.m_Length * t, curve.m_Length * (1f - t), radius);
                            if (candidate.Node >= 0) return candidate;
                            failure = candidate;
                        }
                    }
                }
                if (!_entities.HasComponent<Owner>(current)) break;
                Entity owner = _entities.GetComponentData<Owner>(current).m_Owner;
                if (owner == current) break;
                current = owner;
            }
            if (outside) return new StreetAccess(-1, 0, AccessKind.Outside);
            // A known pedestrian network that ends at a barrier must not be
            // replaced by a straight line to a street across the barrier.
            if (failure.Kind == AccessKind.BeyondReach) return failure;
            int nearest = NearestNode(position, radius, requirePassengerStreet: true);
            return nearest < 0 ? failure : new StreetAccess(nearest, math.distance(position, _nodes[nearest]), AccessKind.Nearby);
        }

        public void Build(ComponentLookup<Game.Prefabs.CarLaneData> carLaneData, bool leftHandTraffic)
        {
            _access.Clear();
            _nodes.Clear();
            _links.Clear();
            _nodeLookup.Clear();
            _carLaneData = carLaneData;
            _leftHandTraffic = leftHandTraffic;

            int scanned = 0;
            int noBus = 0;
            int noBusButCarLane = 0;
            int highwayOnly = 0;
            int noEndpoints = 0;
            int zeroLength = 0;
            int sameNode = 0;
            using (NativeArray<Entity> edges = _edgeQuery.ToEntityArray(Allocator.Temp))
            {
                scanned = edges.Length;
                if (_nodeLookup.Capacity < 2 * scanned) _nodeLookup.Capacity = 2 * scanned;
                for (int i = 0; i < edges.Length; i++)
                {
                    Entity edge = edges[i];
                    NetEdge endpoints = _entities.GetComponentData<NetEdge>(edge);
                    if (!_entities.HasComponent<Node>(endpoints.m_Start) || !_entities.HasComponent<Node>(endpoints.m_End))
                    {
                        noEndpoints++;
                        continue;
                    }
                    float3 startPosition = _entities.GetComponentData<Node>(endpoints.m_Start).m_Position;
                    float3 endPosition = _entities.GetComponentData<Node>(endpoints.m_End).m_Position;

                    float length = _entities.GetComponentData<Curve>(edge).m_Length;
                    if (length <= 0f)
                    {
                        zeroLength++;
                        continue;
                    }

                    ScanDirections(edge, startPosition, endPosition, out bool along, out bool against, out float alongSpeed,
                        out float againstSpeed, out bool alongHighway, out bool againstHighway);
                    if (!along && !against)
                    {
                        noBus++;
                        DynamicBuffer<SubLane> sub = _entities.GetBuffer<SubLane>(edge);
                        for (int j = 0; j < sub.Length; j++)
                        {
                            if (_entities.HasComponent<CarLane>(sub[j].m_SubLane))
                            {
                                noBusButCarLane++;
                                break;
                            }
                        }
                        continue;
                    }

                    if ((!along || alongHighway) && (!against || againstHighway)) highwayOnly++;
                    int a = Intern(endpoints.m_Start, startPosition);
                    int b = Intern(endpoints.m_End, endPosition);
                    if (a == b)
                    {
                        sameNode++;
                        continue;
                    }

                    // Both directions always exist as a pair so twin indexing stays valid; a
                    // one-way street simply closes the direction it has no lane for.
                    int forward = _links.Length;
                    bool walkable = HasSidewalk(edge);
                    bool roadside = walkable && _entities.HasComponent<Road>(edge) &&
                        _entities.HasBuffer<Game.Objects.SubObject>(edge);
                    _links.Add(new RoadLink { From = a, To = b, Length = length, Twin = forward + 1, Edge = edge,
                        Speed = alongSpeed, Open = along, Walkable = walkable && !alongHighway, Highway = alongHighway,
                        RoadsideAccess = roadside && !alongHighway });
                    _links.Add(new RoadLink { From = b, To = a, Length = length, Twin = forward, Edge = edge,
                        Speed = againstSpeed, Open = against, Walkable = walkable && !againstHighway, Highway = againstHighway,
                        RoadsideAccess = roadside && !againstHighway });
                }
            }

            BuildAdjacency();
            PrunePrivateComponents();
            _roadsideAccessComponents.Clear();
            for (int i = 0; i < _links.Length; i++)
            {
                RoadLink link = _links[i];
                if (link.Open && link.RoadsideAccess)
                    _roadsideAccessComponents.Add(ComponentOf(link.From));
            }
            BuildWalkingLinks();
            BuildSpatialIndex();
            MeasureScale();
            BuildStopAnchors();
            ModEntry.Log.Info($"Road graph: {_nodes.Length} nodes, {_links.Length / 2} bus-capable segments (scanned {scanned} edges, {highwayOnly} highway-only segments available for through travel, {noBus} without bus lanes of which {noBusButCarLane} do have car lanes, {noEndpoints} without endpoints, {zeroLength} zero length, {sameNode} self loops; {_prunedNodes} non-road nodes dropped, {_componentCount} pieces kept, largest {_largestComponent} nodes).");
            ModEntry.Log.Info($"Scale: block {BlockLength:F1} units, median speed {MedianSpeed:F3} units per duration, {OneWaySegments} one-way segments.");
            ModEntry.Log.Info($"Roadside stops are available in {_roadsideAccessComponents.Count}/{_componentCount} road components.");
        }

        // Bus waypoints use RoadTypes.Car. PathMethod.Road also covers other motor vehicles,
        // and SubLane caches that method, so use the lane prefab's type directly.
        private bool IsBusLane(Entity lane)
        {
            if (!_entities.HasComponent<CarLane>(lane) || !_entities.HasComponent<Game.Prefabs.PrefabRef>(lane))
            {
                return false;
            }
            return _carLaneData.TryGetComponent(_entities.GetComponentData<Game.Prefabs.PrefabRef>(lane).m_Prefab, out Game.Prefabs.CarLaneData data) &&
                (data.m_RoadTypes & RoadTypes.Car) != 0;
        }

        // A lane's Bezier always runs in its travel direction: LaneSystem.Invert flips the curve
        // and the path nodes together. So comparing the curve ends with the edge ends tells us
        // which way traffic actually flows, and a street with lanes only one way is one-way.
        // CarLaneFlags.Twoway is the exception: PathUtils.GetCarDriveSpecification turns it into
        // EdgeFlags.Backward, meaning that single lane is driven in both directions.
        private void ScanDirections(Entity edge, float3 from, float3 to, out bool along, out bool against, out float alongSpeed,
            out float againstSpeed, out bool alongHighway, out bool againstHighway)
        {
            along = false;
            against = false;
            alongSpeed = 0f;
            againstSpeed = 0f;
            alongHighway = againstHighway = false;

            DynamicBuffer<SubLane> lanes = _entities.GetBuffer<SubLane>(edge);
            for (int i = 0; i < lanes.Length; i++)
            {
                Entity lane = lanes[i].m_SubLane;
                if (!IsBusLane(lane) || !_entities.HasComponent<Curve>(lane))
                {
                    continue;
                }
                Curve curve = _entities.GetComponentData<Curve>(lane);
                if (curve.m_Length <= 0f)
                {
                    continue;
                }
                CarLane car = _entities.GetComponentData<CarLane>(lane);
                if ((car.m_Flags & CarLaneFlags.Forbidden) != 0) continue;
                bool highway = (car.m_Flags & CarLaneFlags.Highway) != 0;
                float speed = car.m_SpeedLimit > 0f ? car.m_SpeedLimit : car.m_DefaultSpeedLimit;
                bool forward = math.distancesq(curve.m_Bezier.a, from) <= math.distancesq(curve.m_Bezier.d, from);
                bool twoWay = (car.m_Flags & CarLaneFlags.Twoway) != 0;
                if ((forward || twoWay) && (!along || !highway || alongHighway))
                {
                    alongSpeed = along && alongHighway == highway ? math.max(alongSpeed, speed) : speed;
                    along = true;
                    alongHighway = highway;
                }
                if ((!forward || twoWay) && (!against || !highway || againstHighway))
                {
                    againstSpeed = against && againstHighway == highway ? math.max(againstSpeed, speed) : speed;
                    against = true;
                    againstHighway = highway;
                }
            }
        }

        // Measure local street sections and the city's typical driving speed.
        private void MeasureScale()
        {
            OneWaySegments = 0;
            int segments = _links.Length / 2;
            if (segments == 0)
            {
                BlockLength = 1f;
                MedianSpeed = 0f;
                return;
            }

            NativeList<float> lengths = new NativeList<float>(segments, Allocator.Temp);
            var localLengths = new List<float>(segments);
            NativeList<float> speeds = new NativeList<float>(_links.Length, Allocator.Temp);
            for (int i = 0; i + 1 < _links.Length; i += 2)
            {
                RoadLink forward = _links[i];
                RoadLink backward = _links[i + 1];
                lengths.Add(forward.Length);
                if ((forward.Open && forward.Walkable) || (backward.Open && backward.Walkable))
                    localLengths.Add(forward.Length);
                if (forward.Open != backward.Open)
                {
                    OneWaySegments++;
                }
                if (forward.Speed > 0f)
                {
                    speeds.Add(forward.Speed);
                }
                if (backward.Speed > 0f)
                {
                    speeds.Add(backward.Speed);
                }
            }

            int sectionCount = 0;
            float rawMedian;
            if (localLengths.Count > 0)
            {
                localLengths.Sort();
                rawMedian = localLengths[localLengths.Count / 2];
                BlockLength = StreetScale.Measure(this, localLengths, out sectionCount);
            }
            else
            {
                lengths.Sort(new FloatAscending());
                rawMedian = lengths[lengths.Length / 2];
                BlockLength = math.max(1f, rawMedian);
            }
            ModEntry.Log.Info($"Street scale: {BlockLength:F1} units from {sectionCount} junction-to-junction sections, " +
                $"raw median {rawMedian:F1} across {localLengths.Count} walkable segments ({segments} bus segments total).");
            if (speeds.Length > 0)
            {
                speeds.Sort(new FloatAscending());
                MedianSpeed = speeds[speeds.Length / 2];
            }
            else
            {
                MedianSpeed = 0f;
            }

            // A link with no readable speed limit still needs a travel time.
            for (int i = 0; i < _links.Length; i++)
            {
                if (_links[i].Speed <= 0f)
                {
                    RoadLink link = _links[i];
                    link.Speed = MedianSpeed;
                    _links[i] = link;
                }
            }

            speeds.Dispose();
            lengths.Dispose();
        }

        private struct FloatAscending : System.Collections.Generic.IComparer<float>
        {
            public int Compare(float a, float b) => a.CompareTo(b);
        }

        // Keep even small public street networks. A large collection of facility lanes
        // alone must not attract demand or distort the city's measured street scale.
        private void PrunePrivateComponents()
        {
            int nodeCount = _nodes.Length;
            _componentCount = 0;
            _largestComponent = 0;
            _prunedNodes = 0;
            _components.Clear();
            if (nodeCount == 0)
            {
                return;
            }

            NativeArray<int> component = new NativeArray<int>(nodeCount, Allocator.Temp);
            NativeList<int> sizes = new NativeList<int>(64, Allocator.Temp);
            NativeList<int> queue = new NativeList<int>(256, Allocator.Temp);
            NativeArray<int> remap = new NativeArray<int>(nodeCount, Allocator.Temp);

            for (int i = 0; i < nodeCount; i++)
            {
                component[i] = -1;
            }

            for (int seed = 0; seed < nodeCount; seed++)
            {
                if (component[seed] >= 0)
                {
                    continue;
                }
                int id = sizes.Length;
                sizes.Add(0);
                queue.Clear();
                queue.Add(seed);
                component[seed] = id;
                int head = 0;
                while (head < queue.Length)
                {
                    int node = queue[head];
                    head++;
                    sizes[id] = sizes[id] + 1;
                    int degree = Degree(node);
                    for (int slot = 0; slot < degree; slot++)
                    {
                        int next = _links[LinkAt(node, slot)].To;
                        if (component[next] < 0)
                        {
                            component[next] = id;
                            queue.Add(next);
                        }
                    }
                }
            }

            var publicPieces = new HashSet<int>();
            for (int i = 0; i < _links.Length; i += 2)
                if (_entities.HasComponent<Road>(_links[i].Edge))
                    publicPieces.Add(component[_links[i].From]);
            for (int i = 0; i < sizes.Length; i++)
            {
                if (publicPieces.Contains(i))
                {
                    _componentCount++;
                    _largestComponent = math.max(_largestComponent, sizes[i]);
                }
            }

            int kept = 0;
            for (int i = 0; i < nodeCount; i++)
            {
                if (publicPieces.Contains(component[i]))
                {
                    remap[i] = kept;
                    _components.Add(component[i]);
                    kept++;
                }
                else
                {
                    remap[i] = -1;
                }
            }

            _prunedNodes = nodeCount - kept;
            if (_prunedNodes > 0)
            {
                Compact(remap);
                BuildAdjacency();
            }
            remap.Dispose();
            queue.Dispose();
            sizes.Dispose();
            component.Dispose();
        }

        private void Compact(NativeArray<int> remap)
        {
            NativeList<float3> nodes = new NativeList<float3>(remap.Length, Allocator.Temp);
            NativeList<RoadLink> links = new NativeList<RoadLink>(_links.Length, Allocator.Temp);
            NativeList<Entity> lookupKeys = new NativeList<Entity>(remap.Length, Allocator.Temp);
            NativeList<int> lookupValues = new NativeList<int>(remap.Length, Allocator.Temp);

            for (int i = 0; i < remap.Length; i++)
            {
                if (remap[i] >= 0)
                {
                    nodes.Add(_nodes[i]);
                }
            }

            for (int i = 0; i < _links.Length; i++)
            {
                RoadLink link = _links[i];
                int from = remap[link.From];
                int to = remap[link.To];
                if (from < 0 || to < 0)
                {
                    continue;
                }
                link.From = from;
                link.To = to;
                links.Add(link);
            }

            // Both directions of an edge survive or vanish together, so pairs stay adjacent.
            for (int i = 0; i + 1 < links.Length; i += 2)
            {
                RoadLink forward = links[i];
                forward.Twin = i + 1;
                links[i] = forward;
                RoadLink backward = links[i + 1];
                backward.Twin = i;
                links[i + 1] = backward;
            }

            foreach (KVPair<Entity, int> entry in _nodeLookup)
            {
                int index = remap[entry.Value];
                if (index >= 0)
                {
                    lookupKeys.Add(entry.Key);
                    lookupValues.Add(index);
                }
            }

            _nodes.Clear();
            _nodes.AddRange(nodes.AsArray());
            _links.Clear();
            _links.AddRange(links.AsArray());
            _nodeLookup.Clear();
            for (int i = 0; i < lookupKeys.Length; i++)
            {
                _nodeLookup.Add(lookupKeys[i], lookupValues[i]);
            }

            lookupValues.Dispose();
            lookupKeys.Dispose();
            links.Dispose();
            nodes.Dispose();
        }

        // The street may carry buses without having a suitable sidewalk. In that case the
        // chain can still use the street, but the planner places its stops on other blocks.
        public bool TryStopSite(int node, int prev, int next, float3 demandPosition, out RoadsideStop site)
        {
            if (Degree(node) <= 1)
            {
                site = default;
                return false;
            }
            RoadsideStop incoming = default;
            RoadsideStop outgoing = default;
            bool arrival = prev >= 0 && TryRoadsideStop(FindLink(prev, node), false, out incoming);
            bool departure = next >= 0 && TryRoadsideStop(FindLink(node, next), true, out outgoing);
            if (departure && (!arrival || math.distancesq(outgoing.Position, demandPosition) <= math.distancesq(incoming.Position, demandPosition)))
            {
                site = outgoing;
                return true;
            }
            site = incoming;
            return arrival;
        }

        // Bind an existing stop to its actual carriageway, including parallel streets
        // and left-hand traffic. A nearest-intersection projection can reverse the trip.
        internal bool BindStopDirection(ref RoadsideStop site)
        {
            if(!TryStopRoad(site,out int a,out int b,out _) || !_entities.HasBuffer<SubLane>(site.Road))return false;
            var curve=_entities.GetComponentData<Curve>(site.Road);
            float2 forward=math.normalizesafe(MathUtils.Tangent(curve.m_Bezier,site.RoadFraction).xz);
            float2 side=_leftHandTraffic?MathUtils.Left(forward):MathUtils.Right(forward);
            float alignment=math.dot(side,site.Outward.xz);
            if(math.abs(alignment)<0.5f)return false;
            bool along=alignment>0;
            int node=along?a:b;
            for(int j=0;j<Degree(node);j++)
            {
                int id=LinkAt(node,j);
                RoadLink link=Link(id);
                if(link.Edge!=site.Road || !link.Open || link.Highway || !link.Walkable || ((id&1)==0)!=along)continue;
                if(!CanServeSidewalk(_entities.GetBuffer<SubLane>(site.Road,true),site.Position,along?forward:-forward,10f))return false;
                site.TravelLink=id;
                return true;
            }
            return false;
        }

        // Use the same lane, sidewalk, orientation and snap checks as initial planning.
        internal void RepairSites(float3 origin,float radius,List<RoadsideStop> sites)
        {
            for(int i=0;i<LinkCount;i++)
            {
                RoadLink link=Link(i);
                if(!link.Open || link.Highway || !link.RoadsideAccess)continue;
                if(math.distancesq(NodePosition(link.From).xz,origin.xz)>(radius+link.Length+25f)*(radius+link.Length+25f))continue;
                for(int end=0;end<2;end++)
                {
                    var anchor=end==0?_anchorStart[i]:_anchorEnd[i];
                    if(math.distancesq(origin.xz,anchor.xz)>(radius+12f)*(radius+12f))continue;
                    if(TryRoadsideStop(i,end==0,out var option))sites.Add(option);
                }
                // A long road may have both intersections outside the search radius.
                // Check an interior site near the lost stop as well as the two insets.
                if(link.Length<100f || !_entities.HasComponent<Curve>(link.Edge))continue;
                Curve curve=_entities.GetComponentData<Curve>(link.Edge);
                MathUtils.DistanceSquared(curve.m_Bezier,origin,out float t);
                if(math.min(t,1f-t)*curve.m_Length<35f)continue;
                float3 point=MathUtils.Position(curve.m_Bezier,t);
                if(math.distance(point,origin)>radius+20f)continue;
                if(TryRoadsideStop(i,true,out var middle,point))sites.Add(middle);
            }
        }

        private bool TryRoadsideStop(int index, bool atStart, out RoadsideStop site,float3? interior=null)
        {
            site = default;
            if (index < 0 || !_links[index].Open || !_links[index].RoadsideAccess)
            {
                return false;
            }
            Entity road = _links[index].Edge;
            if (!_entities.HasComponent<Road>(road) || !_entities.HasBuffer<Game.Objects.SubObject>(road))
                return false;
            float3 anchor = interior ?? (atStart ? _anchorStart[index] : _anchorEnd[index]);
            Curve edge = _entities.GetComponentData<Curve>(road);
            MathUtils.DistanceSquared(edge.m_Bezier, anchor, out float t);
            float3 center = MathUtils.Position(edge.m_Bezier, t);
            float2 heading = math.normalizesafe(MathUtils.Tangent(edge.m_Bezier, t).xz);
            if ((index & 1) != 0)
            {
                heading = -heading;
            }
            float2 side = _leftHandTraffic ? MathUtils.Left(heading) : MathUtils.Right(heading);
            float3 outward = new float3(side.x, 0f, side.y);

            const float laneSnapRange = 10f; // WaypointConnectionSystem's native lane search radius.
            float bestDistance = laneSnapRange * laneSnapRange;
            DynamicBuffer<SubLane> lanes = _entities.GetBuffer<SubLane>(road, true);
            for (int i = 0; i < lanes.Length; i++)
            {
                Entity lane = lanes[i].m_SubLane;
                if (!_entities.HasComponent<PedestrianLane>(lane) || !_entities.HasComponent<Curve>(lane))
                {
                    continue;
                }
                PedestrianLaneFlags flags = _entities.GetComponentData<PedestrianLane>(lane).m_Flags;
                if (!SidewalkAccess.Stop(flags))
                {
                    continue;
                }
                Curve sidewalk = _entities.GetComponentData<Curve>(lane);
                float distance = MathUtils.DistanceSquared(sidewalk.m_Bezier, anchor, out float sidewalkT);
                float3 position = MathUtils.Position(sidewalk.m_Bezier, sidewalkT);
                if (distance < bestDistance && math.dot(position - center, outward) > 0f)
                {
                    bestDistance = distance;
                    site = new RoadsideStop { Road = road, Position = position, RoadCenter = center, Outward = outward,
                        RoadFraction = t, TravelLink = index };
                }
            }
            return site.Road != Entity.Null && CanServeSidewalk(lanes, site.Position, heading, laneSnapRange);
        }

        private bool HasSidewalk(Entity edge)
        {
            DynamicBuffer<SubLane> lanes = _entities.GetBuffer<SubLane>(edge, true);
            for (int i = 0; i < lanes.Length; i++)
            {
                Entity lane = lanes[i].m_SubLane;
                if (_entities.HasComponent<PedestrianLane>(lane) &&
                    SidewalkAccess.Local(_entities.GetComponentData<PedestrianLane>(lane).m_Flags))
                    return true;
            }
            return false;
        }

        private void BuildWalkingLinks()
        {
            _walkLinks.Clear();
            WalkNodeCount = _nodes.Length;
            using NativeArray<Entity> edges = _edgeQuery.ToEntityArray(Allocator.Temp);
            _walkNodes.Clear();
            for (int i = 0; i < edges.Length; i++)
            {
                Entity edge = edges[i];
                if (!HasSidewalk(edge)) continue;
                NetEdge ends = _entities.GetComponentData<NetEdge>(edge);
                float length = _entities.GetComponentData<Curve>(edge).m_Length;
                if (length <= 0f || ends.m_Start == ends.m_End || !_entities.HasComponent<Node>(ends.m_Start) || !_entities.HasComponent<Node>(ends.m_End)) continue;
                int a = WalkNode(ends.m_Start);
                int b = WalkNode(ends.m_End);
                _walkLinks.Add(a, new WalkLink { To = b, Length = length });
                _walkLinks.Add(b, new WalkLink { To = a, Length = length });
            }
        }

        private int WalkNode(Entity node)
        {
            if (_walkNodes.TryGetValue(node, out int index)) return index;
            if (!_nodeLookup.TryGetValue(node, out index)) index = WalkNodeCount++;
            _walkNodes.Add(node, index);
            return index;
        }

        public bool TryStopRoad(RoadsideStop stop, out int start, out int end, out float length)
        {
            start = -1;
            end = -1;
            length = 0f;
            if (!_entities.HasComponent<NetEdge>(stop.Road) || !_entities.HasComponent<Curve>(stop.Road))
            {
                return false;
            }
            NetEdge road = _entities.GetComponentData<NetEdge>(stop.Road);
            length = _entities.GetComponentData<Curve>(stop.Road).m_Length;
            return _nodeLookup.TryGetValue(road.m_Start, out start) && _nodeLookup.TryGetValue(road.m_End, out end);
        }

        public int StopNode(RoadsideStop stop)
        {
            return TryStopRoad(stop, out int start, out int end, out _) ? (stop.RoadFraction < 0.5f ? start : end) : -1;
        }

        public float StopTravelFraction(RoadsideStop stop) =>
            (stop.TravelLink & 1) == 0 ? stop.RoadFraction : 1f - stop.RoadFraction;

        internal bool TryGuide(int index, float travelFraction, out float3 point, out Entity lane, out float laneFraction)
        {
            RoadLink link = _links[index];
            Curve road = _entities.GetComponentData<Curve>(link.Edge);
            float fraction = (index & 1) == 0 ? travelFraction : 1f - travelFraction;
            float3 anchor = MathUtils.Position(road.m_Bezier, fraction);
            float3 from = _nodes[link.From];
            point = default;
            lane = Entity.Null;
            laneFraction = 0f;
            float best = float.PositiveInfinity;
            DynamicBuffer<SubLane> lanes = _entities.GetBuffer<SubLane>(link.Edge, true);
            for (int i = 0; i < lanes.Length; i++)
            {
                Entity entity = lanes[i].m_SubLane;
                if (!IsBusLane(entity) || _entities.HasComponent<MasterLane>(entity) ||
                    !_entities.HasComponent<Curve>(entity)) continue;
                CarLaneFlags flags = _entities.GetComponentData<CarLane>(entity).m_Flags;
                if ((flags & (CarLaneFlags.Unsafe | CarLaneFlags.Forbidden)) != 0 ||
                    ((flags & CarLaneFlags.Highway) != 0) != link.Highway) continue;
                Curve curve = _entities.GetComponentData<Curve>(entity);
                bool forward = math.distancesq(curve.m_Bezier.a, from) < math.distancesq(curve.m_Bezier.d, from);
                if (!forward && (flags & CarLaneFlags.Twoway) == 0) continue;
                float distance = MathUtils.DistanceSquared(curve.m_Bezier, anchor, out float t);
                if (t <= 0.01f || t >= 0.99f || distance >= best) continue;
                best = distance;
                point = MathUtils.Position(curve.m_Bezier, t);
                lane = entity;
                laneFraction = t;
            }
            return lane != Entity.Null;
        }

        public float PathLength(NativeList<int> links)
        {
            float length = 0f;
            for (int i = 0; i < links.Length; i++)
            {
                length += _links[links[i]].Length;
            }
            return length;
        }

        private bool CanServeSidewalk(DynamicBuffer<SubLane> lanes, float3 position, float2 heading, float snapRange)
        {
            float nearest = snapRange * snapRange;
            bool correctDirection = false;
            for (int i = 0; i < lanes.Length; i++)
            {
                Entity lane = lanes[i].m_SubLane;
                if (!IsBusLane(lane) || _entities.HasComponent<MasterLane>(lane) || !_entities.HasComponent<Curve>(lane))
                {
                    continue;
                }
                CarLane car = _entities.GetComponentData<CarLane>(lane);
                if ((car.m_Flags & CarLaneFlags.Highway) != 0) continue;
                if ((car.m_Flags & (CarLaneFlags.Unsafe | CarLaneFlags.Forbidden)) != 0)
                {
                    continue;
                }
                Curve curve = _entities.GetComponentData<Curve>(lane);
                float distance = MathUtils.DistanceSquared(curve.m_Bezier, position, out float t);
                if (distance < nearest)
                {
                    nearest = distance;
                    correctDirection = (car.m_Flags & CarLaneFlags.Twoway) != 0 || math.dot(MathUtils.Tangent(curve.m_Bezier, t).xz, heading) > 0f;
                }
            }
            return correctDirection;
        }

        public int FindLink(int from, int to)
        {
            int degree = Degree(from);
            int best = -1;
            float shortest = float.PositiveInfinity;
            for (int slot = 0; slot < degree; slot++)
            {
                int index = LinkAt(from, slot);
                RoadLink link = _links[index];
                if (link.Open && link.To == to && link.Length < shortest)
                {
                    best = index;
                    shortest = link.Length;
                }
            }
            return best;
        }

        // Node sequence for a pathfound link list, beginning where the search began.
        public void BuildChain(int startNode, NativeList<int> links, NativeList<int> chain)
        {
            chain.Clear();
            chain.Add(startNode);
            for (int i = 0; i < links.Length; i++)
            {
                chain.Add(_links[links[i]].To);
            }
        }

        public float ChainDuration(NativeList<int> chain)
        {
            float total = 0f;
            for (int i = 1; i < chain.Length; i++)
            {
                int link = FindLink(chain[i - 1], chain[i]);
                if (link >= 0)
                {
                    total += LinkDuration(link);
                }
            }
            return total;
        }

        private void BuildStopAnchors()
        {
            int count = math.max(1, _links.Length);
            if (_anchorStart.Length != count)
            {
                _anchorStart.Dispose();
                _anchorEnd.Dispose();
                _anchorStart = new NativeArray<float3>(count, Allocator.Persistent);
                _anchorEnd = new NativeArray<float3>(count, Allocator.Persistent);
            }

            // Each direction gets anchors from the lanes that actually travel that way. Sharing
            // one pair between both directions would put the arriving and departing stop of a
            // turnaround on top of each other, and the leg between them would have zero length.
            for (int i = 0; i + 1 < _links.Length; i += 2)
            {
                RoadLink link = _links[i];
                float3 from = _nodes[link.From];
                float3 to = _nodes[link.To];
                DynamicBuffer<SubLane> lanes = _entities.GetBuffer<SubLane>(link.Edge);

                DirectionAnchors(lanes, from, to, true, out float3 start, out float3 end);
                _anchorStart[i] = start;
                _anchorEnd[i] = end;

                DirectionAnchors(lanes, from, to, false, out start, out end);
                _anchorStart[i + 1] = start;
                _anchorEnd[i + 1] = end;
            }
        }

        // `along` selects lanes travelling from->to. The inset keeps the stop clear of the
        // junction while staying on the lane, so the game's 10-unit snap has something to find.
        private void DirectionAnchors(DynamicBuffer<SubLane> lanes, float3 from, float3 to, bool along, out float3 start, out float3 end)
        {
            start = from;
            end = to;
            float startScore = float.MaxValue;
            float endScore = float.MaxValue;

            for (int j = 0; j < lanes.Length; j++)
            {
                Entity lane = lanes[j].m_SubLane;
                if (!IsBusLane(lane) || !_entities.HasComponent<Curve>(lane))
                {
                    continue;
                }
                Curve curve = _entities.GetComponentData<Curve>(lane);
                if (curve.m_Length <= 1f)
                {
                    continue;
                }
                CarLane car = _entities.GetComponentData<CarLane>(lane);
                bool forward = math.distancesq(curve.m_Bezier.a, from) <= math.distancesq(curve.m_Bezier.d, from);
                if ((car.m_Flags & CarLaneFlags.Highway) != 0) continue;
                bool twoWay = (car.m_Flags & CarLaneFlags.Twoway) != 0;
                if (!twoWay && forward != along)
                {
                    continue;
                }

                float inset = math.min(curve.m_Length * StopInsetShare, BlockLength * 0.5f) / curve.m_Length;
                float3 nearFrom = Colossal.Mathematics.MathUtils.Position(curve.m_Bezier, forward ? inset : 1f - inset);
                float3 nearTo = Colossal.Mathematics.MathUtils.Position(curve.m_Bezier, forward ? 1f - inset : inset);

                float score = math.distancesq(nearFrom, from);
                if (score < startScore)
                {
                    startScore = score;
                    start = nearFrom;
                }
                score = math.distancesq(nearTo, to);
                if (score < endScore)
                {
                    endScore = score;
                    end = nearTo;
                }
            }
        }

        private int Intern(Entity node, float3 position)
        {
            if (_nodeLookup.TryGetValue(node, out int existing))
            {
                return existing;
            }
            int index = _nodes.Length;
            _nodes.Add(position);
            _nodeLookup.Add(node, index);
            return index;
        }

        private void BuildAdjacency()
        {
            _offsets.Clear();
            _adjacency.Clear();
            _offsets.Resize(_nodes.Length + 1, NativeArrayOptions.ClearMemory);

            for (int i = 0; i < _links.Length; i++)
            {
                int from = _links[i].From;
                _offsets[from + 1] = _offsets[from + 1] + 1;
            }
            for (int i = 0; i < _nodes.Length; i++)
            {
                _offsets[i + 1] = _offsets[i + 1] + _offsets[i];
            }

            _adjacency.Resize(_links.Length, NativeArrayOptions.UninitializedMemory);
            NativeList<int> cursor = new NativeList<int>(_nodes.Length, Allocator.Temp);
            cursor.Resize(_nodes.Length, NativeArrayOptions.ClearMemory);
            for (int i = 0; i < _links.Length; i++)
            {
                int from = _links[i].From;
                _adjacency[_offsets[from] + cursor[from]] = i;
                cursor[from] = cursor[from] + 1;
            }
            cursor.Dispose();
        }

        private void BuildSpatialIndex()
        {
            _bucketHead.Clear();
            _bucketNext.Clear();
            _bucketNext.Resize(_nodes.Length, NativeArrayOptions.UninitializedMemory);
            for (int i = 0; i < _nodes.Length; i++)
            {
                int key = BucketKey(_nodes[i]);
                _bucketNext[i] = _bucketHead.TryGetValue(key, out int head) ? head : -1;
                _bucketHead[key] = i;
            }
        }

        private static int BucketKey(float3 position)
        {
            int bx = (int)math.floor((position.x + MapHalfExtent) / BucketSize);
            int bz = (int)math.floor((position.z + MapHalfExtent) / BucketSize);
            return bx + bz * BucketStride;
        }

        // Nearest intersection to a world position, or -1 when nothing lies within maxDistance.
        public int NearestNode(float3 position, float maxDistance, bool horizontal = false, bool requirePassengerStreet = false)
        {
            int bx = (int)math.floor((position.x + MapHalfExtent) / BucketSize);
            int bz = (int)math.floor((position.z + MapHalfExtent) / BucketSize);
            int rings = (int)math.ceil(maxDistance / BucketSize);

            int best = -1;
            float bestDistance = maxDistance * maxDistance;
            for (int ring = 0; ring <= rings; ring++)
            {
                for (int dz = -ring; dz <= ring; dz++)
                {
                    for (int dx = -ring; dx <= ring; dx++)
                    {
                        // Only the shell of each ring; interiors were covered by earlier rings.
                        if (ring > 0 && math.abs(dx) != ring && math.abs(dz) != ring)
                        {
                            continue;
                        }
                        int key = (bx + dx) + (bz + dz) * BucketStride;
                        if (!_bucketHead.TryGetValue(key, out int node))
                        {
                            continue;
                        }
                        while (node >= 0)
                        {
                            float distance = horizontal ? math.distancesq(_nodes[node].xz, position.xz) : math.distancesq(_nodes[node], position);
                            if (distance < bestDistance && (!requirePassengerStreet || IsPassengerStreet(node)))
                            {
                                bestDistance = distance;
                                best = node;
                            }
                            node = _bucketNext[node];
                        }
                    }
                }
                // A hit inside ring r can still be beaten by ring r+1, but only within one bucket.
                if (best >= 0 && ring > 0 && bestDistance <= (ring - 1) * (ring - 1) * BucketSize * BucketSize)
                {
                    break;
                }
            }
            return best;
        }

        // Appends every node within radius of a world position. Used to mark what a stop
        // actually covers, so feeder lines are only built where the backbone does not reach.
        public void CollectNodesNear(float3 position, float radius, NativeList<int> result, bool horizontal = false)
        {
            int bx = (int)math.floor((position.x + MapHalfExtent) / BucketSize);
            int bz = (int)math.floor((position.z + MapHalfExtent) / BucketSize);
            int rings = (int)math.ceil(radius / BucketSize);
            float limit = radius * radius;

            for (int dz = -rings; dz <= rings; dz++)
            {
                for (int dx = -rings; dx <= rings; dx++)
                {
                    int key = (bx + dx) + (bz + dz) * BucketStride;
                    if (!_bucketHead.TryGetValue(key, out int node))
                    {
                        continue;
                    }
                    while (node >= 0)
                    {
                        float distance = horizontal ? math.distancesq(_nodes[node].xz, position.xz) : math.distancesq(_nodes[node], position);
                        if (distance <= limit)
                        {
                            result.Add(node);
                        }
                        node = _bucketNext[node];
                    }
                }
            }
        }

        public void Dispose()
        {
            _accessSearch.Dispose();
            _accessNodes.Dispose();
            _edgeQuery.Dispose();
            _nodes.Dispose();
            _links.Dispose();
            _offsets.Dispose();
            _adjacency.Dispose();
            _components.Dispose();
            _walkLinks.Dispose();
            _nodeLookup.Dispose();
            _bucketHead.Dispose();
            _bucketNext.Dispose();
            _anchorStart.Dispose();
            _anchorEnd.Dispose();
        }
    }
}
