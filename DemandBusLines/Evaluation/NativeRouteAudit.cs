using System.Collections.Generic;
using Colossal.Entities;
using DemandBusLines.Planning;
using Game.Net;
using Game.Pathfind;
using Game.Routes;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Evaluation
{
    internal static class NativeRouteAudit
    {
        internal struct Leg
        {
            public float Planned, Separation, HighwayLength;
            public int Guides;
            public Entity StartStop;
        }

        internal enum Result { Waiting, Accepted, Rejected }

        internal static bool UsesHighway(EntityManager entities, DynamicBuffer<PathElement> lanes)
        {
            for (int i = 0; i < lanes.Length; i++)
            {
                PathElement element = lanes[i];
                if (math.abs(element.m_TargetDelta.y - element.m_TargetDelta.x) >= 0.01f &&
                    entities.TryGetComponent(element.m_Target, out CarLane lane) &&
                    (lane.m_Flags & CarLaneFlags.Highway) != 0) return true;
            }
            return false;
        }

        internal static Result Check(EntityManager entities, Entity route, Leg[] expectations, float block,
            out float length, out string reason, float[] measured = null) =>
            Check(entities, route, expectations, block, out length, out reason, out _, out _, measured);

        internal static Result Check(EntityManager entities, Entity route, Leg[] expectations, float block,
            out float length, out string reason, out int failedLeg, out float runningDuration, float[] measured = null)
        {
            length = 0f;
            reason = null;
            failedLeg = -1;
            runningDuration = 0f;
            if (!entities.Exists(route) || entities.HasComponent<Game.Common.Deleted>(route) ||
                !entities.HasBuffer<RouteSegment>(route) || !entities.HasBuffer<RouteWaypoint>(route))
            {
                reason = "route no longer exists";
                return Result.Rejected;
            }

            DynamicBuffer<RouteSegment> segments = entities.GetBuffer<RouteSegment>(route, true);
            DynamicBuffer<RouteWaypoint> waypoints = entities.GetBuffer<RouteWaypoint>(route, true);
            int segmentCount = expectations.Length;
            foreach (Leg leg in expectations) segmentCount += leg.Guides;
            if (segments.Length != segmentCount || waypoints.Length != segmentCount)
            {
                reason = "the native stop sequence changed";
                return Result.Rejected;
            }

            float plannedLength = 0f;
            float repeated = 0f;
            var traversed = new Dictionary<Entity, float2>();
            int segmentIndex = 0;
            for (int i = 0; i < expectations.Length; i++)
            {
                Leg expected = expectations[i];
                if (!entities.TryGetComponent(waypoints[segmentIndex].m_Waypoint, out Connected stop) ||
                    stop.m_Connected != expected.StartStop)
                {
                    reason = $"leg {i + 1} starts at a different native stop";
                    return Result.Rejected;
                }
                float stopToStop = 0f;
                float highwayLength = 0f;
                for (int section = 0; section <= expected.Guides; section++, segmentIndex++)
                {
                    Entity segment = segments[segmentIndex].m_Segment;
                    if (!entities.TryGetComponent(segment, out PathInformation path) ||
                        (path.m_State & (PathFlags.Pending | PathFlags.Obsolete | PathFlags.CachedObsolete | PathFlags.Scheduled)) != 0)
                        return Result.Waiting;
                    if ((path.m_State & PathFlags.Failed) != 0 || path.m_Distance < 0f)
                    {
                        failedLeg = i;
                        reason = $"leg {i + 1} has no native path";
                        return Result.Rejected;
                    }
                    if (path.m_Distance <= 0f || !entities.HasBuffer<PathElement>(segment)) return Result.Waiting;
                    DynamicBuffer<PathElement> lanes = entities.GetBuffer<PathElement>(segment, true);
                    if (lanes.Length == 0) return Result.Waiting;
                    if (expected.HighwayLength <= 0f && UsesHighway(entities, lanes))
                    {
                        failedLeg = i;
                        reason = $"leg {i + 1} uses a highway lane";
                        return Result.Rejected;
                    }

                    stopToStop += path.m_Distance;
                    runningDuration += path.m_Duration;
                    for (int j = 0; j < lanes.Length; j++)
                    {
                        PathElement element = lanes[j];
                        float portion = element.m_TargetDelta.y - element.m_TargetDelta.x;
                        if (math.abs(portion) < 0.01f || !entities.TryGetComponent(element.m_Target, out CarLane lane)) continue;
                        if (!entities.TryGetComponent(element.m_Target, out Curve curve)) continue;
                        if ((lane.m_Flags & CarLaneFlags.Highway) != 0)
                            highwayLength += math.abs(portion) * curve.m_Length;
                        traversed.TryGetValue(element.m_Target, out float2 progress);
                        if (portion > 0f)
                        {
                            progress.x += portion;
                            repeated += math.max(0f, progress.x - 1f) * curve.m_Length;
                            progress.x = math.min(1f, progress.x);
                        }
                        else
                        {
                            progress.y -= portion;
                            repeated += math.max(0f, progress.y - 1f) * curve.m_Length;
                            progress.y = math.min(1f, progress.y);
                        }
                        traversed[element.m_Target] = progress;
                    }
                }

                if (highwayLength > expected.HighwayLength + math.max(block, 0.2f * expected.HighwayLength))
                {
                    failedLeg = i;
                    reason = $"leg {i + 1} uses more highway than planned";
                    return Result.Rejected;
                }

                float limit = RouteQuality.NativeLegLimit(expected.Planned, expected.Separation, block);
                if (stopToStop > limit)
                {
                    failedLeg = i;
                    reason = $"leg {i + 1} drives {stopToStop / block:F1} blocks; limit {limit / block:F1} (estimated {expected.Planned / block:F1}, separation {expected.Separation / block:F1})";
                    return Result.Rejected;
                }
                length += stopToStop;
                if (measured != null) measured[i] = stopToStop;
                plannedLength += expected.Planned;
            }

            if (repeated > math.max(block * 0.5f, 0.1f * length))
                reason = $"the line repeats {repeated / block:F1} blocks in the same direction";
            else if (length > 1.55f * plannedLength + 1.5f * block)
                reason = $"native loop is {length / block:F1} blocks; planned {plannedLength / block:F1}";
            return reason == null ? Result.Accepted : Result.Rejected;
        }
    }
}
