using System.Collections.Generic;
using Colossal.Serialization.Entities;
using Game.Serialization;
using Game.Buildings;
using Game.Objects;
using Unity.Entities;
using UnityEngine.Scripting;

namespace DemandBusLines.Demand
{
    // Entity references go through the game's save remapper. No cross-city file or
    // numeric entity ID fallback. Save ages, so a restored frame counter can differ.
    public partial class DemandSampler : IDefaultSerializable
    {
        [Preserve] public void SetDefaults(Context context) => _journeys.ResetForLoad();
        [Preserve] public void Serialize<TWriter>(TWriter writer) where TWriter : IWriter =>
            _journeys.Write(writer, _simulation.frameIndex);
        [Preserve] public void Deserialize<TReader>(TReader reader) where TReader : IReader =>
            _journeys.Read(reader);
    }

    internal sealed partial class JourneyHistory
    {
        private bool _restoring;
        internal void ResetForLoad()
        {
            _restoring = false;
            Clear();
        }

        internal void Write<T>(T writer, uint frame) where T : IWriter
        {
            writer.Write(1);
            writer.Write(_scans.Count);
            foreach (uint scan in _scans) writer.Write(unchecked(frame - scan));
            writer.Write(_window.Count);
            foreach (Observation item in _window)
            {
                writer.Write(item.From.Building);
                writer.Write(item.To.Building);
                writer.Write(unchecked(frame - item.Frame));
                writer.Write(item.Purpose);
                writer.Write(item.Night);
            }
            WriteKeys(writer, _previous);
            WriteKeys(writer, _earlier);
        }

        private static void WriteKeys<T>(T writer, HashSet<(Entity, Entity, Entity, int)> keys) where T : IWriter
        {
            writer.Write(keys.Count);
            foreach (var k in keys)
            {
                writer.Write(k.Item1); writer.Write(k.Item2); writer.Write(k.Item3); writer.Write(k.Item4);
            }
        }

        internal void Read<T>(T reader) where T : IReader
        {
            ResetForLoad();
            reader.Read(out int version);
            if (version != 1) return;
            reader.Read(out int scans);
            for (int i = 0; i < scans; i++)
            {
                reader.Read(out uint age);
                if (age < GameUnits.TicksPerDay) _scans.Enqueue(age);
            }
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out Entity from); reader.Read(out Entity to);
                reader.Read(out uint age); reader.Read(out int purpose); reader.Read(out bool night);
                if (from == Entity.Null || to == Entity.Null || age >= GameUnits.TicksPerDay) continue;
                _window.Enqueue(new Observation { From = new JourneyEndpoint { Building = from },
                    To = new JourneyEndpoint { Building = to }, Frame = age, Purpose = purpose, Night = night });
            }
            ReadKeys(reader, _previous);
            ReadKeys(reader, _earlier);
            _restoring = true;
        }

        private static void ReadKeys<T>(T reader, HashSet<(Entity, Entity, Entity, int)> keys) where T : IReader
        {
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out Entity citizen); reader.Read(out Entity from); reader.Read(out Entity to);
                reader.Read(out int purpose);
                if (citizen != Entity.Null && from != Entity.Null && to != Entity.Null)
                    keys.Add((citizen, from, to, purpose));
            }
        }

        internal void AfterLoad(EntityManager entities, uint frame)
        {
            if (!_restoring) { Clear(); return; }
            _restoring = false;
            int count = _scans.Count;
            for (int i = 0; i < count; i++)
            {
                _frame = unchecked(frame - _scans.Dequeue());
                _scans.Enqueue(_frame);
            }
            _sampled = count > 0;
            count = _window.Count;
            var locations = new Dictionary<Entity, JourneyEndpoint>();
            for (int i = 0; i < count; i++)
            {
                Observation item = _window.Dequeue();
                item.Frame = unchecked(frame - item.Frame);
                if (Locate(item.From.Building, out item.From) && Locate(item.To.Building, out item.To))
                    _window.Enqueue(item);
            }
            ModEntry.Log.Info($"Restored {_window.Count} journey observations from this save.");
            bool Locate(Entity building, out JourneyEndpoint endpoint)
            {
                if (locations.TryGetValue(building, out endpoint)) return true;
                if (!entities.HasComponent<Building>(building) || !entities.HasComponent<Transform>(building) ||
                    entities.HasComponent<Game.Common.Deleted>(building)) return false;
                endpoint = new JourneyEndpoint { Building = building, Position = entities.GetComponentData<Transform>(building).m_Position };
                locations.Add(building, endpoint);
                return true;
            }
        }
    }
}
