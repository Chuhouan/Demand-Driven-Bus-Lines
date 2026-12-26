using System.Collections.Generic;
using Colossal.Serialization.Entities;
using Game.Serialization;
using DemandBusLines.Writing;
using Unity.Entities;
using UnityEngine.Scripting;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem : IDefaultSerializable
    {
        // Policy refresh rewrites Route.m_OptionMask. Keep an independent save-scoped
        // index. Only migrate legacy routes with both markers and a fleet profile.
        private readonly Dictionary<Entity, uint> _servicePlans = new Dictionary<Entity, uint>();
        private readonly HashSet<Entity> _savedDrafts = new HashSet<Entity>();
        internal uint PlanFor(Entity route, uint mask) =>
            _servicePlans.TryGetValue(route, out uint profile) ? profile : mask;
        private bool IsOwned(Entity route, uint mask) =>
            _servicePlans.ContainsKey(route) || _savedDrafts.Contains(route) ||
            ((mask & LineWriter.OwnedMarker) != 0 &&
             (mask & (LineWriter.AuditedMarker | LineWriter.PendingMarker)) != 0 &&
             ServiceProfile.Decode(mask, false) > 0);

        [Preserve] public void SetDefaults(Context context)
        {
            _servicePlans.Clear();
            _savedDrafts.Clear();
            ResetOwnership();
            ResetSwap();
        }

        [Preserve] public void Serialize<T>(T writer) where T : IWriter
        {
            writer.Write(7);
            var active = new HashSet<Entity>();
            if (_needsReclaim)
            {
                // Save again before the first planning update after loading.
                foreach (Entity route in _servicePlans.Keys)
                    if (EntityManager.HasComponent<Game.Routes.Route>(route) &&
                        !EntityManager.HasComponent<Game.Common.Deleted>(route)) active.Add(route);
            }
            else if (_emitted.IsCreated)
                foreach (Entity route in _emitted)
                    if (EntityManager.HasComponent<Game.Routes.Route>(route) &&
                        !EntityManager.HasComponent<Game.Common.Deleted>(route)) active.Add(route);
            foreach (Entity route in SwapBackups)
                if (EntityManager.HasComponent<Game.Routes.Route>(route) &&
                    !EntityManager.HasComponent<Game.Common.Deleted>(route)) active.Add(route);
            writer.Write(active.Count);
            foreach (Entity route in active)
            {
                writer.Write(route);
                writer.Write(PlanFor(route, EntityManager.GetComponentData<Game.Routes.Route>(route).m_OptionMask)
                    & ServiceProfile.StoredMask);
            }
            var pending = new HashSet<Entity>(_savedDrafts);
            foreach (var draft in _pendingRoutes) pending.Add(draft.Key);
            pending.RemoveWhere(route => !EntityManager.HasComponent<Game.Routes.Route>(route) ||
                EntityManager.HasComponent<Game.Common.Deleted>(route) || _servicePlans.ContainsKey(route));
            writer.Write(pending.Count);
            foreach (Entity route in pending) writer.Write(route);
            // The optional expensive diagnostic trace is session-only.
            writer.Write(_cityFleetMode);
            writer.Write(AutoSuggest);
            writer.Write(AutoRepair);
            writer.Write(AutoExpand);
            var tracked = new List<Entity>();
            foreach (Entity route in active)
                if (_controls.ContainsKey(route)) tracked.Add(route);
            writer.Write(tracked.Count);
            foreach (Entity route in tracked)
            {
                var control = _controls[route];
                writer.Write(route);
                writer.Write(control.FleetMode);
                writer.Write(control.Locked);
                writer.Write(control.Edited);
                writer.Write(_handoffs.Contains(route));
                writer.Write(control.NameKnown);
                writer.Write(unchecked((uint)control.NameFingerprint));
                writer.Write((uint)(control.NameFingerprint >> 32));
                writer.Write(control.Calls?.Length ?? 0);
                if (control.Calls != null)
                    foreach (Entity stop in control.Calls)
                        writer.Write(EntityManager.Exists(stop) && !EntityManager.HasComponent<Game.Common.Deleted>(stop)
                            ? stop : Entity.Null);
                writer.Write(control.TrialCooldown);
                writer.Write(control.Anchors?.Length ?? 0);
                if(control.Anchors!=null) foreach(var point in control.Anchors)
                { writer.Write(point.x);writer.Write(point.y);writer.Write(point.z); }
                writer.Write(control.History.Recent.Count);
                foreach (OperationSample sample in control.History.Recent)
                {
                    writer.Write(sample.Waiting); writer.Write(sample.Aboard);
                    writer.Write(sample.Vehicles); writer.Write(sample.Target);
                    writer.Write(sample.Wait); writer.Write(sample.Running); writer.Write(sample.Crowded);
                }
            }
            SaveSwap(writer);
            SaveEvolution(writer);
            _ops.Save(writer, e=>EntityManager.HasComponent<Game.Routes.Route>(e) && !EntityManager.HasComponent<Game.Common.Deleted>(e));
        }

        [Preserve] public void Deserialize<T>(T reader) where T : IReader
        {
            _servicePlans.Clear();
            _savedDrafts.Clear();
            ResetOwnership();
            ResetSwap();
            reader.Read(out int version);
            if (version < 1 || version > 7) return;
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out Entity route); reader.Read(out uint profile);
                if (route != Entity.Null) _servicePlans[route] = profile & ServiceProfile.StoredMask;
            }
            reader.Read(out int pending);
            for (int i = 0; i < pending; i++)
            {
                reader.Read(out Entity route);
                if (route != Entity.Null && !_servicePlans.ContainsKey(route)) _savedDrafts.Add(route);
            }
            if (version == 1) return;
            reader.Read(out int mode);
            _cityFleetMode = mode >= ManualFleet && mode <= AdaptiveFleet ? mode : ManualFleet;
            reader.Read(out bool suggest); AutoSuggest = suggest;
            reader.Read(out bool repair); AutoRepair = repair;
            reader.Read(out bool expand); AutoExpand = expand;
            reader.Read(out int tracked);
            for (int i = 0; i < tracked; ++i)
            {
                reader.Read(out Entity route);
                var control = new RouteControl();
                reader.Read(out int fleetMode); control.FleetMode = fleetMode >= -1 && fleetMode <= AdaptiveFleet ? fleetMode : -1;
                reader.Read(out control.Locked);
                reader.Read(out control.Edited);
                if (version >= 3)
                {
                    reader.Read(out bool handoff);
                    if (handoff && route != Entity.Null && _servicePlans.ContainsKey(route)) _handoffs.Add(route);
                    reader.Read(out control.NameKnown);
                    reader.Read(out uint low);
                    reader.Read(out uint high);
                    control.NameFingerprint = ((ulong)high << 32) | low;
                }
                reader.Read(out int calls);
                // Process missing references too so later records stay aligned.
                if (calls >= 2 && calls <= 65536) control.Calls = new Entity[calls];
                else control.Edited = true;
                for (int j = 0; j < calls; ++j)
                {
                    reader.Read(out Entity stop);
                    if (stop == Entity.Null && version<4) control.Edited = true;
                    if (control.Calls != null) control.Calls[j] = stop;
                }
                if(version>=4)
                {
                    reader.Read(out control.TrialCooldown);
                    reader.Read(out int length);
                    if(length>0 && control.Calls?.Length==length)control.Anchors=new Unity.Mathematics.float3[length];
                    for(int j=0;j<length;j++)
                    {
                        reader.Read(out float x);reader.Read(out float y);reader.Read(out float z);
                        if(control.Anchors!=null)control.Anchors[j]=new Unity.Mathematics.float3(x,y,z);
                    }
                }
                reader.Read(out int history);
                for (int j = 0; j < history; ++j)
                {
                    OperationSample sample = default;
                    reader.Read(out sample.Waiting); reader.Read(out sample.Aboard);
                    reader.Read(out sample.Vehicles); reader.Read(out sample.Target);
                    reader.Read(out sample.Wait); reader.Read(out sample.Running); reader.Read(out sample.Crowded);
                    control.History.Record(sample);
                }
                if (route != Entity.Null && _servicePlans.ContainsKey(route)) _controls[route] = control;
            }
            LoadSwap(reader);
            if (version>=4) LoadEvolution(reader);
            if (version>=5) _ops.Load(reader, version >= 6, version >= 7);
        }
    }
}
