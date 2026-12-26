using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Game.Common;
using Game.Pathfind;
using Game.Policies;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using DemandBusLines.Demand;
using DemandBusLines.Evaluation;
using R = DemandBusLines.Planning.EvolutionRules;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private sealed class Change
        {
            public Entity[] Old;
            public List<RepairCandidate> Sites;
            public object SiteMap;
            public int SiteIndex;
            public bool PlacementStarted, PlacementReady;
            public RepairCandidate Choice => Sites==null?null:Sites[SiteIndex];
            public Entity[][] Next;
            public Entity[] VehicleModels;
            public int Kind, At, Evidence, Token, Fare, Option;
            public string Reason;
            public float Distance;
            public bool Automatic;
            public uint Started;
            public readonly List<Entity> Drafts=new List<Entity>();
            public readonly List<PlannedLine> Plans=new List<PlannedLine>();
        }

        private Change _offer, _building;
        private int _activeTrialId, _trialReviewCount;
        private static object[] Members(IEnumerable<Entity> lines) =>
            lines.Select(e=>(object)new { key=e.Index, version=e.Version }).ToArray();
        private (Entity Line,int Kind) _inspect;
        private int _changeToken, _evolutionCursor, _applyToken;
        private uint _lastEvolution, _lastTrialSample, _lastReview;
        private bool _abortTrial;
        private string _evolutionMessage;
        private int BusNo(Entity e) => EntityManager.TryGetComponent(e,out RouteNumber n) ? n.m_Number : 0;
        private bool AutoKind(int kind) => kind==R.Improve ? _autoImprove : kind==R.Repair ?
            _autoRelocate : (kind==R.Merge || kind==R.Split) && _autoStructure;
        private void ResetEvolutionSession()
        {
            _building=_offer=null;
            _inspect=default;
            _applyToken=_evolutionCursor=0;
            _lastTrialSample=_lastReview=_lastEvolution=0;
            _abortTrial=false;
            _trialReviewCount=0;
            _evolutionMessage=null;
        }

        private object EvolutionView()
        {
            var p=_offer;
            return new {
                building=_building!=null, working=_building!=null || _inspect.Kind!=0 || _applyToken!=0,
                members = _trialKind==0 ? null : Members(_swapOld.Keys.Concat(_swapNew)),
                buildMembers = _building==null ? null : Members(_building.Old),
                buildId = _building?.Token ?? 0, trialId = _activeTrialId,
                message=_evolutionMessage, kind=_trialKind, warmup=_trialWarmup, reviewCount=_trialReviewCount,
                locked=_trialHold, manual=_trialManual, decision=_lastVerdict,
                before=_beforeTrial.View(), after=_afterTrial.View(),
                automatic=_autoJudge && !_trialManual && !_trialHold && (AutoKind(_trialKind) || _trialDelegated),
                oldNumbers=_trialKind==0?null:_swapOld.Keys.Where(Live).Select(BusNo).ToArray(),
                newNumbers=_trialKind==0?null:_swapNew.Where(Live).Select(BusNo).ToArray(),
                offer=p==null ? null : new { members=Members(p.Old),token=p.Token,kind=p.Kind,reason=p.Reason,at=p.At+1,evidence=p.Evidence,
                    siteMap=p.SiteMap, candidate=p.Choice==null?null:new {x=p.Choice.Site.Position.x,z=p.Choice.Site.Position.z,
                        road=p.Choice.Site.Road.Index,dx=p.Choice.Site.Outward.x,dz=p.Choice.Site.Outward.z},
                    createsStop=p.Choice?.Build??false, siteNumber=p.SiteIndex+1, siteCount=p.Sites?.Count??0,
                    oldNumbers=p.Old.Select(BusNo).ToArray(), sizes=p.Next.Select(x=>x.Length).ToArray() }
            };
        }

        private bool TrialInspectionBlocked =>
            (_previewMode && !_backgroundPreview) || _automaticPlan || _selectionWork != null;

        internal void EvolutionAction(Entity line,string action,int value)
        {
            // Commands from a route view must name a member of this exact proposal.
            // The city-wide view binds to its first member as well, never a wildcard.
            if (line == Entity.Null || !Live(line)) return;
            if(action=="cancelBuild" && (_building==null || value!=_building.Token || !_building.Old.Contains(line)))return;
            if((action=="start" || action=="dismiss" || action=="locateSite" || action=="nextSite" || action=="previousSite") &&
               (_offer==null || value!=_offer.Token || !_offer.Old.Contains(line)))return;
            if((action=="hold" || action=="delegate" || action=="review") &&
               (_trialKind==0 || value!=_activeTrialId || !(_swapOld.ContainsKey(line) || _swapNew.Contains(line))))return;
            if(action=="cancelBuild" && _building!=null) { _abortTrial=true;return; }
            if (_needsReclaim || IsBusy || _resolveSwap.HasValue)return;
            if(action=="review" && PendingSwap && _trialKind!=0)
            {
                ReviewTrial(true);
                _trialReviewCount++;
                ModEntry.Log.Info($"Manual review of trial {_activeTrialId} from line {BusNo(line)}: {_evolutionMessage}; " +
                    $"original lines {string.Join(", ", _swapOld.Keys.Where(Live).Select(BusNo))}, " +
                    $"trial lines {string.Join(", ", _swapNew.Where(Live).Select(BusNo))}, " +
                    $"samples {_beforeTrial.Samples}/{_afterTrial.Samples}, " +
                    $"wait {_beforeTrial.Wait:F1}/{_afterTrial.Wait:F1} game minutes.");
                return;
            }
            if(action=="hold" && PendingSwap && _trialKind!=0)
            { _trialManual=true; _trialDelegated=false; _evolutionMessage="holdResult"; return; }
            if(action=="delegate" && PendingSwap && _trialKind!=0 && !_trialHold && _autoJudge)
            { _trialManual=false; _trialDelegated=true; _evolutionMessage=null; return; }
            if(PendingSwap)return;
            if(action=="dismiss" && _offer?.Token==value)
            {
                _offer=null;_inspect=default;_applyToken=0;_evolutionMessage=null;
                _lastEvolution=_clock.frameIndex;
                return;
            }
            if(action=="locateSite" && _offer?.Token==value && _offer.Choice!=null)
            {
                var camera=World.GetExistingSystemManaged<Game.Rendering.CameraUpdateSystem>();
                if(camera?.gamePlayController!=null)
                {
                    camera.gamePlayController.pivot=_offer.Choice.Site.Position;
                    camera.activeCameraController=camera.gamePlayController;
                }
                return;
            }
            if((action=="nextSite" || action=="previousSite") && _offer?.Token==value && _offer.Sites!=null && _applyToken==0)
            {
                int count=_offer.Sites.Count;
                SelectRepairSite(_offer,(_offer.SiteIndex+(action=="nextSite"?1:-1)+count)%count);
                _offer.Token=++_changeToken;
                return;
            }
            if(_offer!=null && action=="inspect")return;
            if(TrialInspectionBlocked)
            { _evolutionMessage="draftBlock";return; }
            if(action=="inspect" && value>=1 && value<=4 && _servicePlans.ContainsKey(line))
            {
                _inspect=(line,value); _offer=null; _applyToken=0; _evolutionMessage=null;
            }
            if(action=="start" && _offer!=null && _offer.Token==value) _applyToken=value;
        }

        private bool CanChange(Entity e,int kind,bool automatic)
        {
            if(!IsServiceBus(e) || !_servicePlans.ContainsKey(e) || !_controls.TryGetValue(e,out var c) ||
               c.Calls==null || _serviceRequests.ContainsKey(e) || c.Locked || c.Edited || _handoffs.Contains(e) ||
               (IsProtectedRoute(e) && !(kind==R.Repair && RepairableLoss(e))) ||
               RidershipMonitor.HasManualVehicleCount(e,GetBufferLookup<Policy>(true),GetBufferLookup<Game.Prefabs.RouteModifierData>(true)))return false;
            var data=EntityManager.GetComponentData<Route>(e);
            if(RouteUtils.CheckOption(data,RouteOption.Inactive) || RouteUtils.CheckOption(data,RouteOption.Day)
                || RouteUtils.CheckOption(data,RouteOption.Night))return false;
            if (kind!=R.Repair && (Fault(e,out _,out bool routing)!=0 || routing))return false;
            if(automatic && c.TrialCooldown>0)return false;
            if(automatic && kind!=R.Repair && (c.History.Recent.Count<R.Window || c.History.Recent.Any(s=>!s.Running || s.Vehicles==0)))return false;
            return true;
        }

        private float3 Point(Entity stop) => EntityManager.GetComponentData<Game.Objects.Transform>(stop).m_Position;
        private float RouteLength(Entity line)
        {
            float length=0;
            if(EntityManager.TryGetBuffer(line,true,out DynamicBuffer<RouteSegment> segments))
                foreach(var item in segments)
                    if(EntityManager.TryGetComponent(item.m_Segment,out PathInformation path) && path.m_Distance>0)length+=path.m_Distance;
            return length;
        }
        private bool ChangedService(Entity line)
        {
            var read=ReadService(line,EntityManager.GetComponentData<Route>(line));
            return read.fare!=_trialFare || read.hasFleetPolicy ||
                RidershipMonitor.HasManualVehicleCount(line,GetBufferLookup<Policy>(true),GetBufferLookup<Game.Prefabs.RouteModifierData>(true));
        }
        private int FareFor(Entity line) => ReadService(line,EntityManager.GetComponentData<Route>(line)).fare;

        private Change Suggest(Entity line,int kind,bool automatic)
        {
            if(!CanChange(line,kind,automatic))return null;
            var control=_controls[line];
            var stops=control.Calls;
            int n=stops.Length;
            if(n<(kind==R.Repair?2:3) || stops.Distinct().Count()!=n)return null;
            var pos=new float3[n];
            var queues=new int[n];
            int broken=-1;
            var points=EntityManager.GetBuffer<RouteWaypoint>(line,true);
            for(int i=0;i<n;i++)
            {
                if(!_writer.IsNativeBusStop(stops[i]))
                {
                    if(kind!=R.Repair || broken>=0 || !RepairableLoss(line))return null;
                    broken=i;
                    pos[i]=control.Anchors[i];
                }
                else pos[i]=Point(stops[i]);
                if(i<points.Length && EntityManager.TryGetComponent(points[i].m_Waypoint,out WaitingPassengers waiting))
                    queues[i]=waiting.m_Count;
            }
            int fare=FareFor(line);
            var p=new Change{Old=new[]{line},Kind=kind,Fare=fare,Distance=RouteLength(line),Automatic=automatic,Option=control.FleetMode};
            if(kind==R.Repair)
            {
                if(broken<0)
                {
                    if(Fault(line,out int at,out bool routing)!=1 || routing || at>=n)return null;
                    broken=at;
                }
                p.Sites=FindRepairSites(stops,broken,pos[broken]);
                if(p.Sites.Count==0)
                {
                    if(automatic){control.TrialCooldown=16;RecordActivity("noChange4",BusNo(line),line);}
                    return null;
                }
                if(!automatic)p.SiteMap=RepairMap(pos[broken]);
                p.At=broken;
                p.Next=new[]{(Entity[])stops.Clone()};
                SelectRepairSite(p,0);
            }
            else if(kind==R.Merge)
            {
                foreach(Entity other in _emitted)
                {
                    if(line==other || !_controls.TryGetValue(other,out var second) || second.Calls==null || second.Calls.Length<3 ||
                        second.FleetMode!=control.FleetMode)continue;
                    if(automatic && (_ops.For(line).Priority!=_ops.For(other).Priority || _ops.For(line).OwnPrice!=_ops.For(other).OwnPrice ||
                        _ops.For(line).Mode!=_ops.For(other).Mode || _ops.For(line).Terminal || _ops.For(other).Terminal))continue;
                    var combined=R.Combine(stops,second.Calls);
                    if(combined==null || combined.Any(e=>!_writer.IsNativeBusStop(e)) ||
                       !CanChange(other,kind,automatic) || FareFor(other)!=fare)continue;
                    if (automatic && (control.History.BusySamples>0 || second.History.BusySamples>0))continue;
                    var sources = new[] { line, other };
                    if (GetSharedRouteVehicleModels(sources)?.Length == 0) continue;
                    p.Old=sources;p.Next=new[]{combined};p.Reason="mergeReason";
                    p.Evidence=n+second.Calls.Length-combined.Length;p.Distance+=RouteLength(other);break;
                }
            }
            else if(kind==R.Split)
            {
                if(n<12 || p.Distance<6000 || (automatic && control.History.BusySamples<3))return null;
                p.Next=R.Divide(stops,pos,queues);
                if(p.Next!=null){p.At=Array.IndexOf(stops,p.Next[0][0]);p.Evidence=n;p.Reason="splitReason";}
            }
            else if(kind==R.Improve)
            {
                if(_sampler.ObservedJourneyCount==0)return null;
                ImproveStops(p,stops,pos,queues);
            }
            if(p.Next==null || p.Next.Any(a=>a.Length<(kind==R.Repair?2:3) || a.Distinct().Count()!=a.Length))return null;
            p.VehicleModels = GetSharedRouteVehicleModels(p.Old);
            p.Token=++_changeToken;
            return p;
        }

        private void ImproveStops(Change p,Entity[] stops,float3[] pos,int[] queues)
        {
            int n=pos.Length;
            // Cache the nearest stop per building. Count actual trips linking a new
            // catchment to this line, not the population of an arbitrary map cell.
            var nearby=new Dictionary<(int,int),List<(Entity stop,float3 x,int gap)>>();
            using var platforms=_roadsideStopQuery.ToEntityArray(Allocator.Temp);
            foreach(var e in platforms)
            {
                if(!_writer.IsNativeBusStop(e) || stops.Contains(e))continue;
                var x=Point(e);
                if(pos.Any(y=>R.Distance(x,y)<200))continue;
                int gap=-1; float best=160;
                for(int i=0;i<n;i++)
                {
                    var a=pos[i];var b=pos[(i+1)%n];
                    float left=R.Distance(a,x),right=R.Distance(x,b),direct=R.Distance(a,b);
                    float extra=left+right-direct;
                    if(extra<best && Math.Max(left,right)<800 && extra<direct*0.35f)
                    {gap=i;best=extra;}
                }
                if(gap<0)continue;
                var cell=((int)Math.Floor(x.x/220),(int)Math.Floor(x.z/220));
                if(!nearby.TryGetValue(cell,out var list))nearby.Add(cell,list=new List<(Entity,float3,int)>());
                list.Add((e,x,gap));
            }
            var access=new Dictionary<Entity,(int existing, Entity extra,int gap)>();
            var demand=new int[n];
            var votes=new Dictionary<Entity,(int total,int gap)>();
            (int existing,Entity extra,int gap) Find(JourneyEndpoint ep)
            {
                if(access.TryGetValue(ep.Building,out var cached))return cached;
                var x=ep.Position;
                int index=-1, gap=-1; float best=250;
                Entity extra=Entity.Null;
                for(int i=0;i<n;i++){float d=R.Distance(pos[i],x);if(d<best){index=i;best=d;}}
                if(index<0)
                {
                    best=220;
                    int cx=(int)Math.Floor(x.x/220),cy=(int)Math.Floor(x.z/220);
                    for(int u=cx-1;u<=cx+1;u++)for(int v=cy-1;v<=cy+1;v++)
                        if(nearby.TryGetValue((u,v),out var list))
                            foreach(var entry in list)
                            {
                                float d=R.Distance(x,entry.x);
                                if(d<best){best=d;extra=entry.stop;gap=entry.gap;}
                            }
                }
                return access[ep.Building]=(index,extra,gap);
            }
            _sampler.VisitTrips((from,to)=>{
                var a=Find(from);var b=Find(to);
                if(a.existing>=0)demand[a.existing]++;
                if(b.existing>=0)demand[b.existing]++;
                var pick=a.existing>=0?b:a;
                if((a.existing>=0 || b.existing>=0) && pick.extra!=Entity.Null)
                { votes.TryGetValue(pick.extra,out var old);votes[pick.extra]=(old.total+1,pick.gap); }
            });
            var bestVote=votes.OrderByDescending(x=>x.Value.total).FirstOrDefault();
            var calls=stops.ToList();
            if(bestVote.Value.total>=5)
            {
                p.At=bestVote.Value.gap;p.Reason="addReason";p.Evidence=bestVote.Value.total;
                calls.Insert(p.At+1,bestVote.Key);
            }
            else
            {
                if(_sampler.ObservedGameMinutes<360 || demand.Sum()<20)return;
                int skip=R.Redundant(pos,queues,demand);
                if(skip<0 || !_writer.IsNativeBusStop(stops[skip]) ||
                    !EntityManager.TryGetBuffer(stops[skip],true,out DynamicBuffer<ConnectedRoute> links) || links.Length!=1)return;
                calls.RemoveAt(skip);p.At=skip;p.Reason="skipReason";
            }
            p.Next=new[]{calls.ToArray()};
        }
    }
}
