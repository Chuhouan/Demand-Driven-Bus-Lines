using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Colossal.Serialization.Entities;
using Game.Common;
using Game.Routes;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        // Old routes stay in the city, off duty, until the player decides to keep or undo.
        private readonly Dictionary<Entity, bool> _swapOld = new Dictionary<Entity, bool>();
        private readonly HashSet<Entity> _swapNew = new HashSet<Entity>();
        private readonly Dictionary<Entity, (Entity Road, float3 Position)> _swapStops =
            new Dictionary<Entity, (Entity, float3)>();
        private readonly Dictionary<Entity, (Entity Road, float3 Position)> _orphanCheck =
            new Dictionary<Entity, (Entity, float3)>();
        private bool? _resolveSwap;
        private const uint InactiveBit = 1u << (int)RouteOption.Inactive;
        internal int SwapRevision { get; private set; }
        internal bool PendingSwap => _swapOld.Count > 0;
        internal IEnumerable<Entity> SwapBackups => _swapOld.Keys;
        internal bool IsSwapBackup(Entity route) => _swapOld.ContainsKey(route);
        internal int SwapOldCount => _swapOld.Count;
        internal int SwapNewCount => _swapNew.Count;

        private bool Live(Entity route) => route != Entity.Null && EntityManager.HasComponent<Route>(route)
            && !EntityManager.HasComponent<Deleted>(route);

        private void PruneDeleted()
        {
            for (int i = _emitted.Length - 1; i >= 0; i--)
                if (!Live(_emitted[i])) { ForgetGeneratedRoute(_emitted[i]); _emitted.RemoveAtSwapBack(i); }
        }

        internal bool IsCapacityHeld(Entity route) =>
            _servicePlans.TryGetValue(route,out uint plan) && (plan & ServiceProfile.CapacityHold)!=0;

        // Only clear Inactive for a suspension created here. Never touch swap backups.
        private void SetCapacityHold(Entity route,bool hold)
        {
            if (!Live(route) || IsSwapBackup(route) || !_servicePlans.TryGetValue(route,out uint plan)) return;
            bool held=(plan & ServiceProfile.CapacityHold)!=0;
            bool inactive=RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(route),RouteOption.Inactive);
            if (!held && (!hold || inactive)) return;
            if (hold!=inactive) SetPaused(route,hold);
            _servicePlans[route]=hold?plan|ServiceProfile.CapacityHold:plan&~ServiceProfile.CapacityHold;
        }

        private void SetPaused(Entity entity, bool paused)
        {
            if (!Live(entity)) return;
            var data = EntityManager.GetComponentData<Route>(entity);
            data.m_OptionMask = paused ? data.m_OptionMask | InactiveBit : data.m_OptionMask & ~InactiveBit;
            EntityManager.SetComponentData(entity, data);
            if (!EntityManager.HasComponent<Updated>(entity)) EntityManager.AddComponent<Updated>(entity);
            _writer.RefreshPassengerPaths(entity);
        }

        private void InstallBatch(Entity[] previous, List<Entity> incoming, bool replace, HashSet<Entity> kept, HashSet<Entity> affected = null, bool repair = false)
        {
            if (PendingSwap) throw new InvalidOperationException("Previous replacement not resolved");
            try
            {
                foreach (Entity entity in incoming) TrackGeneratedRoute(entity);
                if (replace)
                    foreach (Entity entity in previous)
                    {
                        if (affected!=null && !affected.Contains(entity)) continue;
                        if (!Live(entity) || (IsProtectedRoute(entity) && !(repair && RepairableLoss(entity)))) continue;
                        _swapOld[entity] = RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(entity), RouteOption.Inactive);
                        SetPaused(entity, true);
                    }
                if (affected!=null && affected.Count!=_swapOld.Count)
                    throw new InvalidOperationException("Affected lines changed during trial");
                if (PendingSwap)
                {
                    SwapRevision++;
                    _swapNew.UnionWith(incoming);
                    var ownedStops=affected==null?_stopWriter.ConfirmedStops:repair?_repairWriter.ConfirmedStops:null;
                    if(ownedStops!=null)
                        foreach(var item in ownedStops)
                            if(kept.Contains(item.Key))_swapStops[item.Key]=item.Value;
                }
                if(affected==null)_stopWriter.RemoveUnusedAuditStops(kept);
            }
            catch
            {
                foreach (var item in _swapOld) SetPaused(item.Key, item.Value);
                foreach (var item in incoming) ForgetGeneratedRoute(item);
                ResetSwap();
                throw;
            }
            _emitted.Clear();
            foreach (Entity old in previous)
                if (Live(old) && !IsSwapBackup(old)) _emitted.Add(old);
            foreach (Entity route in incoming) _emitted.Add(route);
        }

        internal void RequestSwapDecision(bool keepNew)
        {
            if (!IsBusy && PendingSwap && !_resolveSwap.HasValue) _resolveSwap = keepNew;
        }

        internal (int Failed, int Routing) SwapHealth()
        {
            int failed = _trialKind == 0 ? 0 : Math.Max(0, _trialNewCount - _swapNew.Count);
            int pending = 0;
            foreach (Entity route in _swapNew)
            {
                if (!Live(route) || !_writer.HasBoardingStops(route) ||
                    RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(route), RouteOption.Inactive))
                {
                    failed++;
                    continue;
                }
                int issue = Fault(route, out _, out bool routing);
                if (routing) pending++;
                else if (issue != 0) failed++;
            }
            return (failed, pending);
        }

        private void ResolveSwap(bool keepNew)
        {
            _resolveSwap = null;
            if (!PendingSwap) return;
            if (keepNew)
            {
                if (!_swapNew.Any(Live))
                {
                    Notify("新线已不存在，请恢复旧网。", "No new lines remain. Restore the previous network.");
                    return;
                }
                // Recheck immediately before retiring any old line. The game can
                // invalidate a path after the player opens the confirmation card.
                var health = SwapHealth();
                if (health.Failed > 0 || health.Routing > 0)
                {
                    NotifyAction(health.Failed > 0 ? "swapKeepBroken" : "swapKeepRouting");
                    return;
                }
            }
            int spared = 0;
            // Restore old service first. An exception cannot leave both networks retired.
            var listed = new HashSet<Entity>(_emitted.AsArray().ToArray());
            foreach (var old in _swapOld)
            {
                if (!Live(old.Key)) continue;
                bool repairOld = _trialKind==EvolutionRules.Repair && RepairableLoss(old.Key);
                bool protectedNow = (IsProtectedRoute(old.Key) && !repairOld) ||
                    !RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(old.Key), RouteOption.Inactive);
                if (keepNew && !protectedNow) continue;
                if (!old.Value && RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(old.Key), RouteOption.Inactive)) SetPaused(old.Key, false);
                if (listed.Add(old.Key)) _emitted.Add(old.Key);
                if (keepNew) spared++;
            }
            var candidates = keepNew ? _swapOld.Keys.ToArray() : _swapNew.ToArray();
            var retained = new HashSet<Entity>(_emitted.AsArray().ToArray());
            foreach (Entity route in candidates)
            {
                if (!Live(route) || (keepNew && retained.Contains(route))) continue;
                if (!_servicePlans.ContainsKey(route) || (IsProtectedRoute(route) &&
                    !(keepNew && _trialKind==EvolutionRules.Repair && RepairableLoss(route))))
                {
                    if (!keepNew) spared++;
                    continue;
                }
                _writer.Retire(route);
                ForgetGeneratedRoute(route);
            }
            if (!keepNew)
                foreach (var stop in _swapStops) _orphanCheck[stop.Key] = stop.Value;
            if (_trialKind!=0)
            {
                foreach(var line in _swapOld.Keys.Concat(_swapNew))
                    if(_controls.TryGetValue(line,out var control))control.TrialCooldown=128;
                _lastVerdict=keepNew?1:-1; _trialKind=0;
            }
            SwapRevision++;
            _swapOld.Clear();
            _swapNew.Clear();
            _swapStops.Clear();
            PruneDeleted();
            ResetPreview();
            RestoreActiveFleetTarget();
            Status = PlannerStatus.ExistingNetwork;
            Notify(keepNew ? "已确认替换。另保留 {0} 条已编辑或受保护线路。" : "已恢复旧线。另保留 {0} 条已编辑或受保护线路。",
                keepNew ? "Replacement confirmed. Kept {0} edited or protected lines."
                    : "Previous service restored. Kept {0} edited or protected lines.", spared);
        }

        // Only remove stops proven to be created by this batch, unmoved and unclaimed.
        private void CleanAbandonedStops()
        {
            foreach (var entry in _orphanCheck)
            {
                var stop = entry.Key;
                if (!EntityManager.HasComponent<BusStop>(stop) || EntityManager.HasComponent<Deleted>(stop) ||
                    !EntityManager.TryGetComponent(stop, out Game.Objects.Attached attachment) ||
                    attachment.m_Parent != entry.Value.Road ||
                    !EntityManager.TryGetComponent(stop, out Game.Objects.Transform pose) ||
                    math.distancesq(pose.m_Position, entry.Value.Position) > 0.01f ||
                    !EntityManager.TryGetBuffer(stop, true, out DynamicBuffer<ConnectedRoute> connections)) continue;
                bool active = false;
                foreach (var item in connections)
                    if (EntityManager.Exists(item.m_Waypoint) && !EntityManager.HasComponent<Deleted>(item.m_Waypoint))
                    { active = true; break; }
                if (!active) EntityManager.AddComponent<Deleted>(stop);
            }
            _orphanCheck.Clear();
        }

        private void ResetSwap()
        {
            _resolveSwap = null;
            SwapRevision++;
            _swapOld.Clear();
            _swapNew.Clear();
            _swapStops.Clear();
            _orphanCheck.Clear();
        }

        private void SaveSwap<T>(T writer) where T : IWriter
        {
            var previous = _swapOld.Where(x => Live(x.Key)).ToArray();
            writer.Write(previous.Length);
            foreach (var old in previous) { writer.Write(old.Key); writer.Write(old.Value); }
            var incoming = _swapNew.Where(Live).ToArray();
            writer.Write(incoming.Length);
            foreach (var entity in incoming) writer.Write(entity);
            WriteStopSet(writer, _swapStops);
            var incomplete = new Dictionary<Entity,(Entity Road,float3 Position)>(_orphanCheck);
            if (!_needsReclaim && _stopWriter != null && _applyPreview && IsBusy)
                _stopWriter.SnapshotPlacements(incomplete);
            if(!_needsReclaim && _repairWriter!=null)_repairWriter.SnapshotPlacements(incomplete);
            WriteStopSet(writer, incomplete);
            SaveCityPreferences(writer);
        }

        private void WriteStopSet<T>(T writer, Dictionary<Entity,(Entity Road,float3 Position)> set) where T : IWriter
        {
            var live = set.Where(x => EntityManager.Exists(x.Key) && !EntityManager.HasComponent<Deleted>(x.Key) &&
                EntityManager.Exists(x.Value.Road) && !EntityManager.HasComponent<Deleted>(x.Value.Road)).ToArray();
            writer.Write(live.Length);
            foreach (var item in live)
            {
                writer.Write(item.Key);
                writer.Write(item.Value.Road);
                writer.Write(item.Value.Position.x);
                writer.Write(item.Value.Position.y);
                writer.Write(item.Value.Position.z);
            }
        }

        private void LoadSwap<T>(T reader) where T : IReader
        {
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out Entity route);
                reader.Read(out bool paused);
                if (route != Entity.Null && _servicePlans.ContainsKey(route)) _swapOld[route] = paused;
            }
            reader.Read(out int incoming);
            for (int i = 0; i < incoming; i++)
            {
                reader.Read(out Entity route);
                if (route != Entity.Null && _servicePlans.ContainsKey(route)) _swapNew.Add(route);
            }
            ReadStopSet(reader, _swapStops);
            ReadStopSet(reader, _orphanCheck);
            LoadCityPreferences(reader);
            if (!PendingSwap) { _swapNew.Clear(); _swapStops.Clear(); }
        }

        private static void ReadStopSet<T>(T reader, Dictionary<Entity,(Entity Road,float3 Position)> set) where T : IReader
        {
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out Entity stop); reader.Read(out Entity road);
                reader.Read(out float x); reader.Read(out float y); reader.Read(out float z);
                if (stop != Entity.Null && road != Entity.Null) set[stop] = (road, new float3(x,y,z));
            }
        }
    }
}
