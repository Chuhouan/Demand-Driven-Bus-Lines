using System;
using DemandBusLines.Network;
using Unity.Collections;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    internal static class RepairSiting
    {
        internal const float Radius=300f;
        internal static bool InRange(float3 origin,float3 candidate) =>
            Math.Abs(origin.y-candidate.y)<=10f && math.distance(origin,candidate)<=Radius;

        // Projected curb positions are only candidates. Require a connected pedestrian
        // approach and legal directed drives on BOTH sides of the replacement.
        internal static bool Score(RoadGraph graph,PathSearch search,RoadsideStop before,RoadsideStop site,
            RoadsideStop after,float3 origin,int walkAnchor,NativeList<int> scratch,out float cost)
        {
            cost=float.MaxValue;
            if(!InRange(origin,site.Position) || !Usable(graph,site) || !Usable(graph,before) || !Usable(graph,after))return false;
            float left=math.distance(before.Position,site.Position),right=math.distance(site.Position,after.Position);
            if(Math.Min(left,right)<35f)return false;
            search.WalkFromStop(graph,site,500f,scratch);
            bool access=false;
            for(int i=0;i<scratch.Length;i++)
                if(walkAnchor<0 || scratch[i]==walkAnchor){access=true;break;}
            if(!access)return false;
            if(!Leg(graph,search,before,site,left,scratch,out float inbound) ||
               !Leg(graph,search,site,after,right,scratch,out float outbound))return false;
            cost=math.distance(site.Position,origin)+0.35f*(inbound+outbound);
            return true;
        }

        private static bool Usable(RoadGraph graph,RoadsideStop stop)
        {
            if(stop.TravelLink<0 || stop.TravelLink>=graph.LinkCount)return false;
            RoadLink link=graph.Link(stop.TravelLink);
            return link.Open && link.Walkable && !link.Highway;
        }

        private static bool Leg(RoadGraph graph,PathSearch search,RoadsideStop a,RoadsideStop b,
            float direct,NativeList<int> path,out float length)
        {
            if(!search.DriveBetweenStops(graph,a,b,path,out length,out _) || !(length>0f) ||
               length>RouteQuality.LegLimit(direct,graph.BlockLength))return false;
            for(int i=0;i<path.Length;i++)if(graph.Link(path[i]).Highway)return false;
            return true;
        }
    }
}
