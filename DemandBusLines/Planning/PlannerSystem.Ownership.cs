using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Writing;
using Game.Common;
using Game.Routes;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        // -1 inherits the city setting. An active game policy always wins.
        internal const int ManualFleet = 0, BaselineFleet = 1, AdaptiveFleet = 2;
        private int _cityFleetMode = AdaptiveFleet;
        internal bool AutoSuggest { get; private set; }
        internal bool AutoRepair { get; private set; }
        internal bool AutoExpand { get; private set; }
        internal bool DeepDiagnostics { get; private set; }

        private sealed class RouteControl
        {
            internal int FleetMode = -1, TrialCooldown;
            internal bool Locked, Edited;
            internal bool NameKnown;
            internal ulong NameFingerprint;
            // Keep remappable references. A hash of entity IDs would change on load.
            internal Entity[] Calls;
            internal Unity.Mathematics.float3[] Anchors;
            internal readonly OperationHistory History = new OperationHistory();
        }

        private readonly Dictionary<Entity, RouteControl> _controls = new Dictionary<Entity, RouteControl>();
        private readonly HashSet<Entity> _handoffs = new HashSet<Entity>();

        private void ResetOwnership()
        {
            _autoImprove=_autoStructure=_autoRelocate=_autoJudge=false;
            ClearTrial();
            _pausedByPlayer = false;
            _cityFleetMode = AdaptiveFleet;
            AutoSuggest = AutoRepair = AutoExpand = DeepDiagnostics = false;
            _controls.Clear();
            _handoffs.Clear();
            _ops=new CityOperations();
            ResetCityPreferences();
        }

        private Entity CallIdentity(Entity waypoint)
        {
            // A via waypoint has no platform. Keep its own identity so inserting a via
            // point with the native line tool also protects the edited route.
            if (!EntityManager.Exists(waypoint) || EntityManager.HasComponent<Deleted>(waypoint)) return Entity.Null;
            if (!EntityManager.TryGetComponent(waypoint, out Connected connection)) return waypoint;
            Entity stop = connection.m_Connected;
            return EntityManager.Exists(stop) && !EntityManager.HasComponent<Deleted>(stop) ? stop : Entity.Null;
        }

        private Entity[] ReadCalls(Entity route)
        {
            if (!EntityManager.TryGetBuffer(route, true, out DynamicBuffer<RouteWaypoint> points) ||
                points.Length < 2) return null;
            var calls = new Entity[points.Length];
            for (int i = 0; i < calls.Length; ++i)
            {
                calls[i] = CallIdentity(points[i].m_Waypoint);
                if (calls[i] == Entity.Null) return null;
            }
            return calls;
        }

        private bool ChangedCalls(Entity route, Entity[] expected)
        {
            if (expected == null || !EntityManager.TryGetBuffer(route, true, out DynamicBuffer<RouteWaypoint> points) ||
                expected.Length != points.Length) return true;
            for (int i = 0; i < expected.Length; ++i)
                if (expected[i] == Entity.Null || expected[i] != CallIdentity(points[i].m_Waypoint)) return true;
            return false;
        }

        // Only the raw custom string is stable across route renumbering and locale
        // changes. Zero represents a line using its native, generated display name.
        private static ulong FingerprintName(string name)
        {
            if (name == null) return 0;
            unchecked
            {
                ulong fingerprint = 14695981039346656037UL;
                foreach (char c in name) fingerprint = (fingerprint ^ c) * 1099511628211UL;
                return fingerprint == 0 ? 1UL : fingerprint;
            }
        }

        private void RememberName(Entity route, RouteControl control)
        {
            control.NameFingerprint = FingerprintName(_names.CustomName(route));
            control.NameKnown = true;
        }

        internal void ObserveGeneratedName(Entity route, string actual, bool conflict)
        {
            if (!_controls.TryGetValue(route, out var control)) return;
            if (conflict) { control.Edited = true; return; }
            // Never clear a lock or accept an independent edit to the stops here.
            control.NameFingerprint = FingerprintName(actual);
            control.NameKnown = true;
        }

        internal void TrackGeneratedRoute(Entity route)
        {
            if (!_controls.TryGetValue(route, out var control)) _controls.Add(route, control = new RouteControl());
            control.Calls = ReadCalls(route);
            RememberPositions(control);
            control.Edited = control.Calls == null;
            RememberName(route, control);
        }

        internal void RestoreRouteOwnership()
        {
            // v1 has no reference sequence. v2 lacks names but already protects edits.
            foreach (Entity route in _emitted) Restore(route);
            foreach (Entity route in SwapBackups) Restore(route);

            void Restore(Entity route)
            {
                if (!_controls.TryGetValue(route, out var control)) TrackGeneratedRoute(route);
                else
                {
                    if (!control.NameKnown) RememberName(route, control);
                    if (control.Anchors==null) RememberPositions(control);
                }
            }
        }

        internal void ForgetGeneratedRoute(Entity route)
        {
            _ops.Lines.Remove(route);
            _controls.Remove(route);
            _servicePlans.Remove(route);
            _savedDrafts.Remove(route);
            _handoffs.Remove(route);
        }

        internal bool IsProtectedRoute(Entity route)
        {
            if (!_controls.TryGetValue(route, out var control)) return true;
            if (!control.Edited && control.NameKnown && FingerprintName(_names.CustomName(route)) != control.NameFingerprint)
                control.Edited=true;
            if (!control.Edited && ChangedCalls(route,control.Calls))
            {
                if (LostPlatform(route,control))return true;
                control.Edited=true;
            }
            return control.Locked || control.Edited || _handoffs.Contains(route);
        }

        internal int ProtectedLineCount()
        {
            int count = 0;
            foreach (Entity route in _emitted)
                if (EntityManager.HasComponent<Route>(route) && !EntityManager.HasComponent<Deleted>(route) &&
                    IsProtectedRoute(route)) count++;
            return count;
        }

        private bool _pausedByPlayer;

        internal bool SetAutomation(string key, int value)
        {
            if (_needsReclaim || value < 0 || value > (key == "fleetMode" ? AdaptiveFleet : 1)) return false;
            switch (key)
            {
                case "fleetMode": _cityFleetMode = value; break;
                case "autoImprove": _autoImprove = value == 1; break;
                case "autoStructure": _autoStructure = value == 1; break;
                case "autoRelocate": _autoRelocate = value == 1; break;
                case "autoJudge": _autoJudge = value == 1; break;
                case "autoRepair": AutoRepair = value == 1; break;
                case "autoExpand": AutoExpand = value == 1; break;
                case "autoSuggest": AutoSuggest = value == 1; break;
                case "deepDiagnostics": DeepDiagnostics = value == 1; break;
                default: return false;
            }
            return true;
        }

        internal bool SetRouteControl(int key, int version, string field, int value)
        {
            if (_needsReclaim || IsBusy) return false;
            foreach (Entity route in _emitted)
            {
                if (route.Index != key || route.Version != version) continue;
                if (!_controls.TryGetValue(route, out var control) || !EntityManager.HasComponent<Route>(route) ||
                    EntityManager.HasComponent<Deleted>(route) || _handoffs.Contains(route)) return false;
                switch (field)
                {
                    case "locked" when value == 0 || value == 1:
                        control.Locked = value == 1;
                        return true;
                    case "fleetMode" when value >= -1 && value <= AdaptiveFleet && !_swapNew.Contains(route) && !IsProtectedRoute(route):
                        control.FleetMode = value;
                        return true;
                    case "acceptEdits" when value == 1:
                        var calls = ReadCalls(route);
                        if (calls == null) return false;
                        control.Calls = calls;
                        RememberPositions(control);
                        RememberName(route, control);
                        control.Edited = false;
                        return true;
                    case "release" when value == 1 && !PendingSwap:
                        // UIUpdate must not write native components. Treat pending
                        // handoffs as protected until Modification1 consumes them.
                        return _handoffs.Add(route);
                    default: return false;
                }
            }
            return false;
        }

        internal void FlushOwnershipChanges()
        {
            if (_handoffs.Count == 0 || IsBusy || _needsReclaim) return;
            for (int i = _emitted.Length - 1; i >= 0; i--)
            {
                Entity route = _emitted[i];
                if (!_handoffs.Contains(route)) continue;
                if (IsCapacityHeld(route)) SetCapacityHold(route,false);
                if (EntityManager.TryGetComponent(route, out Route native) && !EntityManager.HasComponent<Deleted>(route) &&
                    (native.m_OptionMask & LineWriter.OwnedMarker) != 0)
                {
                    native.m_OptionMask &= ~(LineWriter.OwnedMarker | LineWriter.AuditedMarker |
                        LineWriter.PendingMarker | ServiceProfile.ProfileMask);
                    EntityManager.SetComponentData(route, native);
                }
                _emitted.RemoveAt(i);
                ForgetGeneratedRoute(route);
                ModEntry.Log.Info($"Released route {route.Index} to the player, leaving native service intact.");
            }
            _handoffs.Clear();
            RestoreActiveFleetTarget();
        }

        internal int FleetModeFor(Entity route, bool manualPolicy, bool? protectedRoute = null)
        {
            if (_pausedByPlayer || manualPolicy || (protectedRoute ?? IsProtectedRoute(route))) return ManualFleet;
            int mode = _controls[route].FleetMode;
            return mode < 0 ? _cityFleetMode : mode;
        }

        internal void RecordOperation(Entity route, OperationSample sample)
        {
            if (_controls.TryGetValue(route, out var control))
            {
                control.History.Record(sample);
                if (control.TrialCooldown>0)control.TrialCooldown--;
            }
        }
    }
}
