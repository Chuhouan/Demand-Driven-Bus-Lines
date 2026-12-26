using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using DemandBusLines.Network;
using DemandBusLines.Writing;
using Game.Common;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        // A repair owns its own native batch. It never adopts a placement from a
        // preview, previous construction job or another mod.
        private NativeStopWriter _repairWriter;
        private sealed class RepairCandidate
        {
            internal Entity Existing;
            internal RoadsideStop Site;
            internal float Cost;
            internal int Meters;
            internal bool Build => Existing==Entity.Null;
        }

        // Only the manual offer needs a map. Reuse the candidate graph, sampling
        // each physical road once. Keep the map stable while the player browses sites.
        private object RepairMap(float3 origin)
        {
            var roads=new List<int[]>();
            for(int i=0;i<_graph.LinkCount;i+=2)
            {
                var link=_graph.Link(i);
                if(math.distance(_graph.NodePosition(link.From),origin)>link.Length+650f ||
                   !EntityManager.TryGetComponent(link.Edge,out Game.Net.Curve curve))continue;
                if(Colossal.Mathematics.MathUtils.DistanceSquared(curve.m_Bezier,origin,out _)>650f*650f)continue;
                int steps=math.clamp((int)math.ceil(link.Length/55f),2,32);
                var points=new int[1+(steps+1)*2];
                points[0]=link.Edge.Index;
                for(int n=0;n<=steps;n++)
                {
                    var pt=Colossal.Mathematics.MathUtils.Position(curve.m_Bezier,n/(float)steps);
                    points[n*2+1]=(int)math.round(pt.x);
                    points[n*2+2]=(int)math.round(pt.z);
                }
                roads.Add(points);
            }
            return new {x=origin.x,z=origin.z,roads};
        }

        private bool DirectedPlatform(Entity platform,out RoadsideStop site) =>
            ReadRoadsideStop(platform,out site) && _graph.BindStopDirection(ref site);

        private List<RepairCandidate> FindRepairSites(Entity[] stops,int at,float3 origin)
        {
            var result=new List<RepairCandidate>();
            // A city can change since the last preview or load with no graph at all.
            _graph.Build(GetComponentLookup<Game.Prefabs.CarLaneData>(true),_city.leftHandTraffic);
            int prev=(at+stops.Length-1)%stops.Length, next=(at+1)%stops.Length;
            if(!_graph.IsBuilt || !DirectedPlatform(stops[prev],out var before) ||
               !DirectedPlatform(stops[next],out var after))return result;
            using var scratch=new NativeList<int>(64,Allocator.Temp);
            int anchor=-1;
            float nearest=200f;
            _graph.CollectNodesNear(origin,nearest,scratch);
            for(int i=0;i<scratch.Length;i++)
            {
                int node=scratch[i];
                float d=math.distance(origin,_graph.NodePosition(node));
                if(d<nearest && _graph.IsPassengerStreet(node)){anchor=node;nearest=d;}
            }

            var occupied=new List<float3>();
            using var platforms=_roadsideStopQuery.ToEntityArray(Allocator.Temp);
            foreach(var platform in platforms)
            {
                if(!_writer.IsNativeBusStop(platform))continue;
                float3 x=Point(platform);
                if(math.distance(x,origin)>RepairSiting.Radius+15f)continue;
                occupied.Add(x);
                if(stops.Contains(platform) || !DirectedPlatform(platform,out var current))continue;
                Add(platform,current);
            }
            // Search actual lane anchors, not a free-floating point on the road centre.
            var options=new List<RoadsideStop>();
            _graph.RepairSites(origin,RepairSiting.Radius,options);
            foreach(var site in options)
            {
                if(!RepairSiting.InRange(origin,site.Position) ||
                   occupied.Any(x=>math.distancesq(x,site.Position)<15f*15f))continue;
                Add(Entity.Null,site);
            }
            // Keep the best independent alternatives, not multiple near-identical
            // requests at the same curb. Manual choice is bound to a concrete site.
            var sorted=new List<RepairCandidate>();
            foreach(var c in result.OrderBy(x=>x.Build).ThenBy(x=>x.Cost).ThenBy(x=>x.Site.Road.Index))
            {
                if(sorted.Any(x=>x.Site.Road==c.Site.Road && math.distancesq(x.Site.Position,c.Site.Position)<100f))continue;
                sorted.Add(c);
            }
            return sorted;

            void Add(Entity platform,RoadsideStop site)
            {
                if(!RepairSiting.Score(_graph,_search,before,site,after,origin,anchor,scratch,out float cost))return;
                result.Add(new RepairCandidate{Existing=platform, Site=site,Cost=cost,
                    Meters=(int)Math.Round(math.distance(origin,site.Position))});
            }
        }

        private static void SelectRepairSite(Change change,int index)
        {
            change.SiteIndex=index;
            var choice=change.Choice;
            change.Next[0][change.At]=choice.Existing;
            change.Evidence=choice.Meters;
            change.Reason=choice.Build?"buildStopReason":"relocateReason";
            change.PlacementStarted=change.PlacementReady=false;
        }

        private static bool MatchRepairChoice(Change proposed,Change confirmed)
        {
            if(proposed.Choice==null)return confirmed.Choice==null;
            if(confirmed.Sites==null || confirmed.At!=proposed.At)return false;
            var old=proposed.Choice;
            int i=confirmed.Sites.FindIndex(c=>c.Existing==old.Existing && c.Site.Road==old.Site.Road &&
                math.distancesq(c.Site.Position,old.Site.Position)<1f && math.dot(c.Site.Outward,old.Site.Outward)>0.95f);
            if(i<0)return false;
            SelectRepairSite(confirmed,i);
            return true;
        }

        private bool TryPlaceRepair(Change change,uint now)
        {
            if(change.Choice==null || !change.Choice.Build || change.PlacementReady)return true;
            var site=change.Choice.Site;
            if(!EntityManager.HasComponent<Game.Net.Road>(site.Road) || EntityManager.HasComponent<Deleted>(site.Road) ||
                EntityManager.HasComponent<Destroyed>(site.Road))
            { RejectCandidate(now); return false; }
            if(!change.PlacementStarted)
            {
                change.PlacementStarted=true;
                int previous=(change.At+change.Next[0].Length-1)%change.Next[0].Length;
                if(!_repairWriter.BeginRepair(site,change.Next[0][previous]))
                { CancelTrialBuild(); _evolutionMessage="noRepairStyle"; return false; }
                _evolutionMessage="buildingStop";
            }
            if(!_repairWriter.Step())return false;
            Entity stop=_repairWriter.ResolvedAt(0,0).Stop;
            if(stop==Entity.Null || !_repairWriter.ConfirmedStops.ContainsKey(stop) ||
                !_writer.IsNativeBusStop(stop) || change.Next[0].Contains(stop) ||
                math.distance(Point(stop),site.Position)>12f)
            { RejectCandidate(now);return false; }
            change.Next[0][change.At]=stop;
            change.PlacementReady=true;
            change.Started=now;
            _evolutionMessage="checkingNewStop";
            return true;
        }

        private void DiscardProvisional(Change change)
        {
            foreach(var route in change.Drafts)
            {
                if(Live(route))_writer.Retire(route);
                ForgetGeneratedRoute(route);
            }
            change.Drafts.Clear();
            if(change.PlacementStarted)_repairWriter.FinishRepair(_orphanCheck);
        }

        private void RejectCandidate(uint frame)
        {
            var p=_building;
            if(p?.Choice!=null && p.Automatic && p.SiteIndex+1<p.Sites.Count && p.SiteIndex<2)
            {
                DiscardProvisional(p);
                int next=p.SiteIndex+1;
                if(next==2 && !p.Sites[next].Build)
                {
                    int build=p.Sites.FindIndex(candidate=>candidate.Build);
                    if(build>next)next=build;
                }
                SelectRepairSite(p,next);
                p.Started=frame;
                _evolutionMessage="nextRepairAttempt";
                return;
            }
            bool built=p?.Choice?.Build==true;
            CancelTrialBuild();
            if(built)_evolutionMessage="failedRepairSite";
        }
    }
}
