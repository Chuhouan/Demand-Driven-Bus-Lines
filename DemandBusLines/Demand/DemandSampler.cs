using System.Collections.Generic;
using System.Diagnostics;
using Colossal.Logging;
using Game;
using Game.Buildings;
using Game.Citizens;
using Game.Common;
using Game.Objects;
using Game.Prefabs;
using Game.SceneFlow;
using Game.Simulation;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Demand
{
    /// <summary>
    /// Collects resolved passenger journeys periodically. Known home, workplace and school
    /// pairs supplement the observed journeys when the planner takes a snapshot.
    /// </summary>
    public partial class DemandSampler : GameSystemBase
    {
        private static readonly ILog Log = LogManager.GetLogger("DemandBusLines.DemandSampler");

        private EntityQuery _householdQuery;
        private EntityQuery _workerQuery;
        private EntityQuery _studentQuery;
        private EntityQuery _economyQuery;
        private EntityQuery _journeyQuery;
        private TimeSystem _time;
        private SimulationSystem _simulation;
        private readonly JourneyHistory _journeys = new JourneyHistory();
        private readonly Dictionary<Entity, JourneyEndpoint> _observedEndpoints = new Dictionary<Entity, JourneyEndpoint>();

        private readonly OdMatrix _od = new OdMatrix();
        private NativeHashMap<Entity, JourneyEndpoint> _householdPositionCache;
        private long _scanStopwatchTicks;
        private int _completedScans;

        internal OdMatrix Od => _od;
        internal ulong AddedSinceLoad { get; private set; }
        internal void VisitTrips(System.Action<JourneyEndpoint,JourneyEndpoint> visit) => _journeys.VisitTrips(visit);
        internal int ObservedJourneyCount => _journeys.Count;
        internal int ObservedGameMinutes => (int)_journeys.ObservedMinutes;
        public bool HasSample { get; private set; }
        public int ResidentCount { get; private set; }
        public int WorkerCount { get; private set; }
        public int StudentCount { get; private set; }
        public int UnresolvedHomes { get; private set; }
        public int UnresolvedWorkplaces { get; private set; }
        public long LastSampleMs { get; private set; }

        protected override void OnCreate()
        {
            base.OnCreate();

            _householdQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new ComponentType[]
                {
                    ComponentType.ReadOnly<Household>(),
                    ComponentType.ReadOnly<PropertyRenter>(),
                },
                None = new ComponentType[]
                {
                    ComponentType.ReadOnly<Deleted>(),
                    ComponentType.ReadOnly<Game.Tools.Temp>(),
                }
            });

            _workerQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new ComponentType[]
                {
                    ComponentType.ReadOnly<Worker>(),
                    ComponentType.ReadOnly<HouseholdMember>(),
                },
                None = new ComponentType[]
                {
                    ComponentType.ReadOnly<Deleted>(),
                    ComponentType.ReadOnly<Game.Tools.Temp>(),
                }
            });

            _studentQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new ComponentType[]
                {
                    ComponentType.ReadOnly<Game.Citizens.Student>(),
                    ComponentType.ReadOnly<HouseholdMember>(),
                },
                None = new ComponentType[]
                {
                    ComponentType.ReadOnly<Deleted>(),
                    ComponentType.ReadOnly<Game.Tools.Temp>(),
                }
            });

            _journeyQuery = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Citizen>() },
                Any = new[] { ComponentType.ReadOnly<TravelPurpose>(), ComponentType.ReadOnly<Target>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Game.Tools.Temp>() }
            });
            _time = World.GetOrCreateSystemManaged<TimeSystem>();
            _simulation = World.GetOrCreateSystemManaged<SimulationSystem>();
            _householdPositionCache = new NativeHashMap<Entity, JourneyEndpoint>(8192, Allocator.Persistent);
            _economyQuery = GetEntityQuery(ComponentType.ReadOnly<EconomyParameterData>());
            Log.Info("DemandSampler created");
        }

        protected override void OnUpdate()
        {
            if (GameManager.instance.gameMode.IsGame() && !GameManager.instance.isGameLoading)
                ObserveJourneys(_simulation.frameIndex);
        }

        public override int GetUpdateInterval(SystemUpdatePhase phase) => JourneyHistory.SampleInterval;

        public void Sample(PlannerOptions options)
        {
            var sw = Stopwatch.StartNew();

            _od.Clear();
            _householdPositionCache.Clear();

            var renters = GetComponentLookup<PropertyRenter>(true);
            var transforms = GetComponentLookup<Transform>(true);
            var members = GetComponentLookup<HouseholdMember>(true);
            var workers = GetComponentLookup<Worker>(true);
            var students = GetComponentLookup<Game.Citizens.Student>(true);
            var citizens = GetComponentLookup<Citizen>(true);
            bool hasEconomy = _economyQuery.TryGetSingleton(out EconomyParameterData economy);

            int residentTotal = 0, unresolvedHome = 0;
            var households = _householdQuery.ToEntityArray(Allocator.Temp);
            for (int i = 0; i < households.Length; i++)
            {
                Entity household = households[i];
                var data = EntityManager.GetComponentData<Household>(household);
                if ((data.m_Flags & HouseholdFlags.Tourist) != 0)
                    continue;

                if (!TryResolve(renters[household].m_Property, renters, transforms, out JourneyEndpoint home))
                {
                    unresolvedHome++;
                    continue;
                }

                int size = EntityManager.HasBuffer<HouseholdCitizen>(household)
                    ? EntityManager.GetBuffer<HouseholdCitizen>(household).Length
                    : 0;
                if (size <= 0)
                    continue;

                residentTotal += size;
                _householdPositionCache[household] = home;
            }
            households.Dispose();

            int workerTotal = 0, unresolvedWork = 0;
            var citizenWorkers = _workerQuery.ToEntityArray(Allocator.Temp);
            for (int i = 0; i < citizenWorkers.Length; i++)
            {
                Entity citizen = citizenWorkers[i];
                if (!members.HasComponent(citizen) || !workers.HasComponent(citizen))
                    continue;

                Entity household = members[citizen].m_Household;
                if (!_householdPositionCache.TryGetValue(household, out JourneyEndpoint home))
                    continue;

                if (!TryResolve(workers[citizen].m_Workplace, renters, transforms, out JourneyEndpoint work))
                {
                    unresolvedWork++;
                    continue;
                }

                workerTotal++;
                Worker worker = workers[citizen];
                float2 times = hasEconomy && citizens.TryGetComponent(citizen, out Citizen citizenData)
                    ? WorkerSystem.GetTimeToWork(citizenData, worker, ref economy, includeCommute: true)
                    : DefaultCommute(worker.m_Shift);
                AddCommute(home, work, times, options.JobWeight);
            }
            citizenWorkers.Dispose();

            int studentTotal = 0;
            var citizenStudents = _studentQuery.ToEntityArray(Allocator.Temp);
            for (int i = 0; i < citizenStudents.Length; i++)
            {
                Entity citizen = citizenStudents[i];
                if (!students.HasComponent(citizen))
                    continue;

                if (!TryResolve(students[citizen].m_School, renters, transforms, out JourneyEndpoint school))
                    continue;

                studentTotal++;

                if (members.HasComponent(citizen) &&
                    _householdPositionCache.TryGetValue(members[citizen].m_Household, out JourneyEndpoint home))
                {
                    float2 times = hasEconomy && citizens.TryGetComponent(citizen, out Citizen citizenData)
                        ? StudentSystem.GetTimeToStudy(citizenData, students[citizen], ref economy)
                        : DefaultCommute(Game.Companies.Workshift.Day);
                    AddCommute(home, school, times, options.SchoolWeight);
                }
            }
            citizenStudents.Dispose();

            ObserveJourneys(_simulation.frameIndex);
            _journeys.AddTo(_od, _simulation.frameIndex, value => PriorityFor((Purpose)value, options));

            ResidentCount = residentTotal;
            WorkerCount = workerTotal;
            StudentCount = studentTotal;
            UnresolvedHomes = unresolvedHome;
            UnresolvedWorkplaces = unresolvedWork;
            HasSample = _od.PairCount > 0;

            sw.Stop();
            LastSampleMs = sw.ElapsedMilliseconds;
            double avgScanMs = _completedScans > 0
                ? 1000d * _scanStopwatchTicks / Stopwatch.Frequency / _completedScans : 0d;
            Log.Info($"Observation window: {_journeys.ScanCount} scans spanning {_journeys.ObservedMinutes:F1} game minutes, " +
                     $"mean scan {avgScanMs:F2} ms since load.");
            Log.Info($"Sampled residents={residentTotal} workers={workerTotal} students={studentTotal} " +
                     $"building pairs={_od.PairCount}, {_od.Recorded} observed journey requests in the available window ({_od.Observed} selected by purpose), " +
                     $"{_od.Scheduled:F0} weighted potential commute legs " +
                     $"unresolved(home={unresolvedHome}, work={unresolvedWork}) in {LastSampleMs}ms");
        }

        internal static bool IsNight(float time) => time < 0.25f || time >= 11f / 12f;

        private void AddCommute(JourneyEndpoint home, JourneyEndpoint destination, float2 times, float weight)
        {
            _od.Add(home, destination, IsNight(times.x), observed: false, weight: weight);
            _od.Add(destination, home, IsNight(times.y), observed: false, weight: weight);
        }

        private void ObserveJourneys(uint frame)
        {
            if (!_journeys.Begin(frame)) return;
            int before = _journeys.Count; // Expiration happens during Begin, before counting new events.
            long started = Stopwatch.GetTimestamp();
            using NativeArray<Entity> citizens = _journeyQuery.ToEntityArray(Allocator.Temp);
            var current = GetComponentLookup<CurrentBuilding>(true);
            var transports = GetComponentLookup<CurrentTransport>(true);
            var residents = GetComponentLookup<Game.Creatures.Resident>(true);
            var sources = GetComponentLookup<TripSource>(true);
            var targets = GetComponentLookup<Target>(true);
            var purposes = GetComponentLookup<TravelPurpose>(true);
            var needed = GetBufferLookup<TripNeeded>(true);
            var paths = GetComponentLookup<Game.Pathfind.PathInformation>(true);
            var transforms = GetComponentLookup<Transform>(true);
            var renters = GetComponentLookup<PropertyRenter>(true);
            var buildings = GetComponentLookup<Building>(true);
            var stops = GetComponentLookup<Game.Routes.TransportStop>(true);
            var owners = GetComponentLookup<Owner>(true);
            Dependency.Complete();
            bool night = IsNight(_time.normalizedTime);
            _observedEndpoints.Clear();
            for (int i = 0; i < citizens.Length; i++)
            {
                Entity citizen = citizens[i];
                Entity origin = Entity.Null, destination = Entity.Null;
                Purpose purpose;
                if (purposes.TryGetComponent(citizen, out TravelPurpose traveling) &&
                    transports.TryGetComponent(citizen, out CurrentTransport transport) &&
                    residents.TryGetComponent(transport.m_CurrentTransport, out Game.Creatures.Resident resident) &&
                    resident.m_Citizen == citizen && sources.TryGetComponent(transport.m_CurrentTransport, out TripSource source))
                {
                    purpose = traveling.m_Purpose;
                    origin = source.m_Source;
                    if (targets.TryGetComponent(transport.m_CurrentTransport, out Target target)) destination = target.m_Target;
                    if (destination == Entity.Null && targets.TryGetComponent(citizen, out target)) destination = target.m_Target;
                }
                else if (current.TryGetComponent(citizen, out CurrentBuilding building) &&
                    needed.TryGetBuffer(citizen, out DynamicBuffer<TripNeeded> trips) && trips.Length > 0)
                {
                    purpose = trips[0].m_Purpose;
                    origin = building.m_CurrentBuilding;
                    destination = trips[0].m_TargetAgent;
                    if (destination == Entity.Null && targets.TryGetComponent(citizen, out Target target)) destination = target.m_Target;
                    if (destination == Entity.Null && paths.TryGetComponent(citizen, out var path) &&
                        (path.m_State & (Game.Pathfind.PathFlags.Pending | Game.Pathfind.PathFlags.Failed |
                            Game.Pathfind.PathFlags.Obsolete)) == 0)
                        destination = path.m_Destination;
                }
                else continue;

                if (IsPassengerJourney(purpose) &&
                    ResolveObservedEndpoint(origin, renters, transforms, buildings, stops, owners, out JourneyEndpoint from) &&
                    ResolveObservedEndpoint(destination, renters, transforms, buildings, stops, owners, out JourneyEndpoint to))
                    _journeys.Observe(citizen, from, to, (int)purpose, night);
            }
            _journeys.End();
            AddedSinceLoad += (ulong)(_journeys.Count - before);
            _scanStopwatchTicks += Stopwatch.GetTimestamp() - started;
            _completedScans++;
        }

        private bool ResolveObservedEndpoint(Entity entity, ComponentLookup<PropertyRenter> renters,
            ComponentLookup<Transform> transforms, ComponentLookup<Building> buildings,
            ComponentLookup<Game.Routes.TransportStop> stops, ComponentLookup<Owner> owners, out JourneyEndpoint endpoint)
        {
            if (!_observedEndpoints.TryGetValue(entity, out endpoint))
            {
                Entity source = entity;
                if (stops.HasComponent(entity))
                {
                    Entity cursor = entity;
                    for (int i = 0; i < 16 && owners.TryGetComponent(cursor, out Owner owner) && owner.m_Owner != cursor; i++)
                    {
                        cursor = owner.m_Owner;
                        if (buildings.HasComponent(cursor)) source = cursor;
                    }
                }
                if (!TryResolve(source, renters, transforms, out endpoint) || !buildings.HasComponent(endpoint.Building))
                    endpoint = default;
                _observedEndpoints.Add(entity, endpoint);
            }
            return endpoint.Building != Entity.Null;
        }

        private static bool IsPassengerJourney(Purpose purpose) =>
            purpose == Purpose.GoingToWork || purpose == Purpose.GoingToSchool || purpose == Purpose.GoingHome ||
            purpose == Purpose.Shopping || purpose == Purpose.Leisure || purpose == Purpose.Sightseeing ||
                purpose == Purpose.VisitAttractions || purpose == Purpose.Traveling;

        private static float PriorityFor(Purpose purpose, PlannerOptions options)
        {
            switch (purpose)
            {
                case Purpose.GoingToWork: return options.ObservedWorkWeight;
                case Purpose.GoingToSchool: return options.ObservedSchoolWeight;
                case Purpose.Shopping: return options.ObservedShoppingWeight;
                case Purpose.GoingHome: return options.ObservedHomeWeight;
                default: return options.ObservedLeisureWeight;
            }
        }

        private static float2 DefaultCommute(Game.Companies.Workshift shift)
        {
            // Shift labels are still available if the economy singleton has not loaded yet.
            float offset = (int)shift / 3f;
            return math.frac(new float2(1f / 3f, 2f / 3f) + offset);
        }

        /// <summary>
        /// Companies and other agents rent their building, so the property link is tried first;
        /// service buildings carry a Transform directly. This mirrors how the game itself
        /// resolves an agent to a place.
        /// </summary>
        private static bool TryResolve(
            Entity entity,
            ComponentLookup<PropertyRenter> renters,
            ComponentLookup<Transform> transforms,
            out JourneyEndpoint endpoint)
        {
            if (entity != Entity.Null)
            {
                if (renters.HasComponent(entity))
                {
                    Entity property = renters[entity].m_Property;
                    if (property != Entity.Null && transforms.HasComponent(property))
                    {
                        endpoint = new JourneyEndpoint { Building = property, Position = transforms[property].m_Position };
                        return true;
                    }
                }

                if (transforms.HasComponent(entity))
                {
                    endpoint = new JourneyEndpoint { Building = entity, Position = transforms[entity].m_Position };
                    return true;
                }
            }

            endpoint = default;
            return false;
        }

        public void Invalidate()
        {
            HasSample = false;
        }

        protected override void OnGameLoaded(Colossal.Serialization.Entities.Context serializationContext)
        {
            base.OnGameLoaded(serializationContext);
            Invalidate();
            AddedSinceLoad = 0;
            _journeys.AfterLoad(EntityManager, _simulation.frameIndex);
            _observedEndpoints.Clear();
            _scanStopwatchTicks = 0;
            _completedScans = 0;
        }

        protected override void OnDestroy()
        {
            if (_householdPositionCache.IsCreated) _householdPositionCache.Dispose();
            base.OnDestroy();
        }
    }
}
