using DemandBusLines.Evaluation;
using Game.Net;
using Game.Pathfind;
using Game.Routes;
using Unity.Entities;
using Unity.Mathematics;

internal static class NativeAuditFixture
{
    public static void Run()
    {
        var entities = new EntityManager();
        var route = new Entity(1);
        var leg = new Entity(2);
        var lane = new Entity(3);
        var waypoint = new Entity(6);
        var via = new Entity(7);
        var boardAt = new Entity(8);
        entities.Set(waypoint, new Connected { m_Connected = boardAt });
        entities.Set(route, new[] { new RouteWaypoint { m_Waypoint = waypoint } });
        entities.Set(route, new[] { new RouteSegment { m_Segment = leg } });
        entities.Set(leg, new[] { new PathElement { m_Target = lane, m_TargetDelta = new float2(0, 1) } });
        var plan = new[] { new NativeRouteAudit.Leg { Planned = 150, Separation = 140, StartStop = boardAt } };
        void Check(NativeRouteAudit.Result wanted, string description, string reasonFragment = null)
        {
            var result = NativeRouteAudit.Check(entities, route, plan, 100, out _, out string reason);
            if (result != wanted || (reasonFragment != null && !reason.Contains(reasonFragment)))
                throw new InvalidOperationException(description + ": " + result + " " + reason);
            Console.WriteLine("PASS " + description);
        }

        entities.Set(leg, new PathInformation { m_State = PathFlags.Pending });
        Check(NativeRouteAudit.Result.Waiting, "a pending game path cannot be activated");
        entities.Set(leg, new PathInformation { m_Distance = 160 });
        entities.Set(lane, new CarLane { m_Flags = CarLaneFlags.Highway });
        Check(NativeRouteAudit.Result.Rejected, "game chooses a highway despite a local model path", "highway");
        plan[0].HighwayLength = 110;
        entities.Set(lane, new Curve { m_Length = 120 });
        Check(NativeRouteAudit.Result.Accepted, "game can drive a short highway connection that was planned");
        entities.Set(lane, new Curve { m_Length = 250 });
        entities.Set(leg, new PathInformation { m_Distance = 260 });
        Check(NativeRouteAudit.Result.Rejected, "game cannot substitute substantially more highway than planned", "more highway");
        plan[0].HighwayLength = 0;
        entities.Set(leg, new PathInformation { m_Distance = 420 });
        entities.Set(lane, new CarLane());
        Check(NativeRouteAudit.Result.Rejected, "game adds a long detour on local streets", "limit");
        entities.Set(leg, new PathInformation { m_Distance = 160 });
        entities.Set(lane, new Curve { m_Length = 90 });
        entities.Set(leg, new[] {
            new PathElement { m_Target = lane, m_TargetDelta = new float2(0, 1) },
            new PathElement { m_Target = lane, m_TargetDelta = new float2(0, 1) }
        });
        Check(NativeRouteAudit.Result.Rejected, "game loops twice in the same direction", "repeats");
        entities.Set(leg, new[] { new PathElement { m_Target = lane, m_TargetDelta = new float2(0, 1) } });
        Check(NativeRouteAudit.Result.Accepted, "game's ordinary local path passes");
        plan[0] = new NativeRouteAudit.Leg { Planned = 1130, Separation = 990, StartStop = boardAt };
        entities.Set(leg, new PathInformation { m_Distance = 1530 });
        Check(NativeRouteAudit.Result.Accepted, "a reasonable native leg over twelve blocks passes without a distance cap");
        plan[0] = new NativeRouteAudit.Leg { Planned = 160, Separation = 120, StartStop = boardAt };
        entities.Set(leg, new PathInformation { m_Distance = 1850 });
        Check(NativeRouteAudit.Result.Rejected, "eighteen blocks to reach a nearby stop is still a detour", "limit");
        plan[0] = new NativeRouteAudit.Leg { Planned = 150, Separation = 140, StartStop = boardAt };
        entities.Set(leg, new PathInformation { m_Distance = 160 });
        entities.Set(waypoint, new Connected { m_Connected = new Entity(987) });
        Check(NativeRouteAudit.Result.Rejected, "a valid path for a different physical stop is refused", "different native stop");
        entities.Set(waypoint, new Connected { m_Connected = boardAt });

        var otherLeg = new Entity(4);
        var otherLane = new Entity(5);
        entities.Set(otherLane, new CarLane());
        entities.Set(otherLeg, new[] { new PathElement { m_Target = otherLane, m_TargetDelta = new float2(0, 1) } });
        entities.Set(route, new[] { new RouteSegment { m_Segment = leg }, new RouteSegment { m_Segment = otherLeg } });
        entities.Set(route, new[] { new RouteWaypoint { m_Waypoint = waypoint }, new RouteWaypoint { m_Waypoint = via } });
        plan[0].Guides = 1;
        entities.Set(leg, new PathInformation { m_Distance = 125, m_Duration = 30 });
        entities.Set(otherLeg, new PathInformation { m_Distance = 130, m_Duration = 25 });
        Check(NativeRouteAudit.Result.Accepted, "a road guide preserves the original boarding-stop pair");
        if (NativeRouteAudit.Check(entities, route, plan, 100, out _, out _, out int passedLeg, out float duration)
                != NativeRouteAudit.Result.Accepted || passedLeg != -1 || duration != 55)
            throw new InvalidOperationException("Fleet timing must include every native section between passenger stops.");
        entities.Set(otherLeg, new PathInformation { m_Distance = 230 });
        Check(NativeRouteAudit.Result.Rejected, "an intermediate waypoint cannot hide a detour split across segments", "limit");
        if (NativeRouteAudit.Check(entities, route, plan, 100, out _, out _, out int failedLeg, out _)
                != NativeRouteAudit.Result.Rejected || failedLeg != 0)
            throw new InvalidOperationException("Stop sequence repair must target the original boarding leg containing the detour.");
        entities.Set(otherLeg, new PathInformation { m_Distance = 130 });
        entities.Set(otherLane, new CarLane { m_Flags = CarLaneFlags.Highway });
        Check(NativeRouteAudit.Result.Rejected, "guided retry still rejects a highway lane", "highway");
        Console.WriteLine("PASS guided native paths provide summed fleet timing and identify the original failed stop pair");
    }
}

namespace Colossal.Entities { }
namespace Unity.Entities
{
    public readonly record struct Entity(int Index)
    {
        public static Entity Null => default;
    }
    public class EntityManager
    {
        private readonly Dictionary<(Entity, Type), object> _data = new();
        public void Set<T>(Entity entity, T value) => _data[(entity, typeof(T))] = value;
        public bool Exists(Entity entity) => _data.Keys.Any(key => key.Item1 == entity);
        public bool HasComponent<T>(Entity entity) => _data.ContainsKey((entity, typeof(T)));
        public bool HasBuffer<T>(Entity entity) => HasComponent<T[]>(entity);
        public DynamicBuffer<T> GetBuffer<T>(Entity entity, bool readOnly) => new((T[])_data[(entity, typeof(T[]))]);
        public bool TryGetComponent<T>(Entity entity, out T component)
        {
            if (_data.TryGetValue((entity, typeof(T)), out object value))
            {
                component = (T)value;
                return true;
            }
            component = default;
            return false;
        }
    }
    public readonly struct DynamicBuffer<T>(T[] items)
    {
        public int Length => items.Length;
        public T this[int index] => items[index];
    }
}
namespace Unity.Mathematics { public record struct float2(float x, float y); }
namespace Game.Net
{
    [Flags] public enum CarLaneFlags { Highway = 1 }
    public struct CarLane { public CarLaneFlags m_Flags; }
    public struct Curve { public float m_Length; }
}
namespace Game.Pathfind
{
    [Flags] public enum PathFlags { Pending = 1, Obsolete = 2, Failed = 4, CachedObsolete = 8, Scheduled = 16 }
    public struct PathInformation { public PathFlags m_State; public float m_Distance, m_Duration; }
    public struct PathElement { public Entity m_Target; public float2 m_TargetDelta; }
}
namespace Game.Common { public struct Deleted { } }
namespace Game.Routes
{
    public struct RouteSegment { public Entity m_Segment; }
    public struct RouteWaypoint { public Entity m_Waypoint; }
    public struct Connected { public Entity m_Connected; }
}
