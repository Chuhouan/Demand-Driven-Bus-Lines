using System.Collections.Generic;
using Colossal.UI.Binding;
using DemandBusLines.Planning;
using Game.Citizens;
using Game.Common;
using Game.Creatures;
using Game.Simulation;
using Game.Tools;
using Newtonsoft.Json;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using Resident = Game.Creatures.Resident;

namespace DemandBusLines.UI
{
    public sealed partial class PlannerPanelSystem
    {
        private EntityQuery _travelers;
        private ValueBinding<string> _liveTravel;
        private bool _watchLiveTravel;
        private uint? _lastLiveTravelFrame;
        private uint? _lastLiveTravelLog;
        private bool _lastLiveTravelLogHadIssues;
        private readonly List<PlannerSystem.BusPassengerIssue> _busPassengerIssues = new List<PlannerSystem.BusPassengerIssue>();

        private void RegisterLiveTravel()
        {
            _travelers = GetEntityQuery(new EntityQueryDesc
            {
                All = new[] { ComponentType.ReadOnly<Resident>() },
                None = new[] { ComponentType.ReadOnly<Deleted>(), ComponentType.ReadOnly<Temp>() }
            });
            AddBinding(_liveTravel = new ValueBinding<string>(Group, "liveTravel", "{}"));
            AddBinding(new TriggerBinding<bool>(Group, "watchLiveTravel", visible =>
            {
                bool watching = visible && _open && IsInCity();
                if (watching && !_watchLiveTravel) _lastLiveTravelLog = null;
                _watchLiveTravel = watching;
                if (watching) UpdateLiveTravel();
            }));
        }

        private void UpdateLiveTravel()
        {
            var simulation = World.GetExistingSystemManaged<SimulationSystem>();
            if (simulation == null || _lastLiveTravelFrame == simulation.frameIndex) return;

            EntityManager.CompleteDependencyBeforeRO<Resident>();
            EntityManager.CompleteDependencyBeforeRO<CurrentTransport>();
            EntityManager.CompleteDependencyBeforeRO<TravelPurpose>();
            EntityManager.CompleteDependencyBeforeRO<CurrentVehicle>();
            var residents = GetComponentLookup<Resident>(true);
            var active = GetComponentLookup<CurrentTransport>(true);
            var purposes = GetComponentLookup<TravelPurpose>(true);
            using var busRiders = new NativeHashSet<Entity>(1024, Allocator.Temp);
            using var buses = new NativeHashSet<Entity>(128, Allocator.Temp);
            _busPassengerIssues.Clear();
            bool complete = _planner.ReadBusPassengers(busRiders, buses, _busPassengerIssues,
                out int missingLists, out int unknownRiders);
            var currentVehicles = GetComponentLookup<CurrentVehicle>(true);
            const CreatureVehicleFlags unavailable = CreatureVehicleFlags.Driver | CreatureVehicleFlags.Entering | CreatureVehicleFlags.Exiting;
            int recovered = 0;
            using var travelers = new NativeHashSet<Entity>(math.max(1024, busRiders.Count), Allocator.Temp);
            foreach (var rider in busRiders) travelers.Add(rider);

            using var agents = _travelers.ToEntityArray(Allocator.Temp);
            foreach (Entity agent in agents)
            {
                Entity citizen = residents[agent].m_Citizen;
                if (!active.TryGetComponent(citizen, out var current) || current.m_CurrentTransport != agent) continue;
                if (!complete && currentVehicles.TryGetComponent(agent, out var boarding) &&
                    (boarding.m_Flags & (CreatureVehicleFlags.Ready | unavailable)) == CreatureVehicleFlags.Ready &&
                    buses.Contains(boarding.m_Vehicle))
                {
                    if (busRiders.Add(citizen)) recovered++;
                    travelers.Add(citizen);
                }
                else if (purposes.TryGetComponent(citizen, out var travel) && IsTraveling(travel.m_Purpose))
                    travelers.Add(citizen);
            }

            uint frame = simulation.frameIndex;
            _lastLiveTravelFrame = frame;
            int travelersCount = travelers.Count;
            int riderCount = busRiders.Count;
            _liveTravel.Update(JsonConvert.SerializeObject(new
            {
                travelers = travelersCount,
                onBus = riderCount,
                complete,
                clock = ReportClock(frame)
            }));
            bool hasIssues = missingLists > 0 || unknownRiders > 0;
            if (!_lastLiveTravelLog.HasValue || unchecked(frame - _lastLiveTravelLog.Value) >= 8192 ||
                (hasIssues && !_lastLiveTravelLogHadIssues))
            {
                _lastLiveTravelLog = frame;
                _lastLiveTravelLogHadIssues = hasIssues;
                ModEntry.Log.Info($"Live travel: frame={frame}, {riderCount} unique bus passengers / {travelersCount} unique people travelling; " +
                    $"passenger lists complete={complete}, missing={missingLists}, unidentified entries={unknownRiders}, " +
                    $"ignored unavailable entries={_busPassengerIssues.Count - missingLists - unknownRiders}, recovered from vehicle links={recovered}.");
                _planner.LogBusPassengerIssues(frame, _busPassengerIssues);
            }
        }

        private static bool IsTraveling(Purpose purpose)
        {
            return purpose != Purpose.None && purpose != Purpose.Working && purpose != Purpose.Studying &&
                purpose != Purpose.Sleeping && purpose != Purpose.InHospital && purpose != Purpose.InDeathcare &&
                purpose != Purpose.InJail && purpose != Purpose.InPrison && purpose != Purpose.InEmergencyShelter &&
                purpose != Purpose.WaitingHome && purpose != Purpose.PathFailed && purpose != Purpose.Disappear;
        }
    }
}
