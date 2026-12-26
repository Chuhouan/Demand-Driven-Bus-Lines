using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Game.Common;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;
using DemandBusLines.Demand;
using R = DemandBusLines.Planning.EvolutionRules;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private bool ProcessEvolution(uint now)
        {
            if(_building!=null){BuildTrial(now);return true;}
            if(_trialKind!=0 && PendingSwap)
            {
                if(!_pausedByPlayer && !_maintenanceSuspended && unchecked(now-_lastReview)>=1024)
                {
                    _lastReview=now;
                    ReviewTrial(false);
                }
                return true;
            }
            if(PendingSwap || (_previewMode && !_backgroundPreview) || _automaticPlan || _selectionWork!=null)
            {
                if(_inspect.Kind!=0 || _applyToken!=0 || _offer!=null)
                { _inspect=default; _applyToken=0; _offer=null; _evolutionMessage="outdated"; }
                return false;
            }
            if(_inspect.Kind!=0)
            {
                var request=_inspect;_inspect=default;
                _offer=Suggest(request.Line,request.Kind,false);
                _evolutionMessage=_offer!=null?null:!CanChange(request.Line,request.Kind,false)?"notEligible":"noChange"+request.Kind;
                return true;
            }
            if(_applyToken!=0)
            {
                int token=_applyToken;_applyToken=0;
                if(_offer!=null && _offer.Token==token)
                {
                    var p=_offer;_offer=null;
                    var check=Suggest(p.Old[0],p.Kind,false);
                    if(check==null || !MatchRepairChoice(p,check) || !check.Old.SequenceEqual(p.Old) || p.Fare!=check.Fare ||
                        p.Next.Length!=check.Next.Length || p.Next.Where((s,i)=>!s.SequenceEqual(check.Next[i])).Any() ||
                        !SameVehicleModels(p.VehicleModels, check.VehicleModels))
                    { _evolutionMessage="outdated";return true; }
                    BeginTrial(check,now);
                }
                return true;
            }
            if(_offer!=null || _pausedByPlayer || _maintenanceSuspended || PanelOpen || _emitted.Length==0 ||
                (!_autoImprove && !_autoRelocate && !_autoStructure))return false;
            // Inspect one line per interval, rotating both the line and the first rule.
            if(unchecked(now-_lastEvolution)<2048)return false;
            _lastEvolution=now;
            int turn=_evolutionCursor++ & int.MaxValue;
            var line=_emitted[turn%_emitted.Length];
            if(!Live(line))return false;
            int first=turn/_emitted.Length%3;
            for(int i=-1;i<3;i++)
            {
                int kind=i<0?R.Repair:(first+i)%3+1;
                if(!AutoKind(kind))continue;
                if(kind==R.Repair && !RepairableLoss(line) &&
                    (AutoRepair ? !_repairCount.TryGetValue(line,out var tries) || tries<2 || !_lastRepair.TryGetValue(line,out uint last)
                        || unchecked(now-last)<4096 : !_brokenSince.TryGetValue(line,out uint since) || unchecked(now-since)<4096))continue;
                var proposal=Suggest(line,kind,true);
                if(proposal==null)continue;
                BeginTrial(proposal,now);
                return true;
            }
            return false;
        }

        private static bool SameVehicleModels(Entity[] first, Entity[] second) =>
            first == null ? second == null : second != null && first.SequenceEqual(second);

        private void BeginTrial(Change p,uint frame)
        {
            if (!TrialVehicleModelsAvailable(p.VehicleModels))
            {
                _evolutionMessage = "trialModelsUnavailable";
                RecordActivity(_evolutionMessage);
                foreach (Entity line in p.Old) _controls[line].TrialCooldown = 32;
                return;
            }
            if(_backgroundPreview)ResetPreview();
            _abortTrial=false;_building=p;p.Started=frame;
            _evolutionMessage="checkingNew";
            int day=0,night=0;
            foreach(var old in p.Old)
            {
                day+=Math.Max(1,ServiceProfile.Decode(_servicePlans[old],false));
                night+=Math.Max(1,ServiceProfile.Decode(_servicePlans[old],true));
            }
            int total=p.Next.Sum(a=>a.Length);
            for(int i=0;i<p.Next.Length;i++)
            {
                int count=p.Next[i].Length;
                int d=i==0 && p.Next.Length==2 ? Math.Max(1,(int)Math.Round(day*(double)count/total)) : Math.Max(1,day);
                int n=i==0 && p.Next.Length==2 ? Math.Max(1,(int)Math.Round(night*(double)count/total)) : Math.Max(1,night);
                day-=d;night-=n;
                float meters = p.Distance * count / total;
                int limit = FleetBudget.DefaultLimit(meters);
                p.Plans.Add(new PlannedLine{StopCount=count,CycleMeters=meters,DayBuses=Math.Min(d,limit),
                    NightBuses=Math.Min(n,limit),RunningDuration=Math.Max(count*20,p.Distance/9f*count/total)});
            }
        }

        private void CancelTrialBuild()
        {
            var p=_building;
            _building=null;
            if(p==null)return;
            _evolutionMessage=_abortTrial?"trialCancelled":"newFailed";RecordActivity(_evolutionMessage);
            _abortTrial=false;
            foreach(var line in p.Old) if(_controls.TryGetValue(line,out var control))control.TrialCooldown=32;
            DiscardProvisional(p);
        }

        private void BuildTrial(uint now)
        {
            var p=_building;
            if(_abortTrial || (p.Automatic && (!AutoKind(p.Kind) || _pausedByPlayer || _maintenanceSuspended)) ||
               p.Old.Any(e=>!CanChange(e,p.Kind,false) || FareFor(e)!=p.Fare || _controls[e].FleetMode!=p.Option) ||
               !SameVehicleModels(p.VehicleModels, GetSharedRouteVehicleModels(p.Old)))
            {CancelTrialBuild();return;}
            if(unchecked(now-p.Started)>8192){RejectCandidate(now);return;}
            if(!TryPlaceRepair(p,now))return;
            if(p.Choice!=null)
            {
                // A candidate may have been moved or bulldozed during native pathfinding.
                Entity selected=p.Next[0][p.At];
                if(!_writer.IsNativeBusStop(selected) ||
                   !EntityManager.TryGetComponent(selected,out Game.Objects.Attached attached) ||
                   attached.m_Parent!=p.Choice.Site.Road || EntityManager.HasComponent<Deleted>(attached.m_Parent) ||
                   EntityManager.HasComponent<Destroyed>(attached.m_Parent) ||
                   math.distance(Point(selected),p.Choice.Site.Position)>(p.Choice.Build?12f:1f))
                {RejectCandidate(now);return;}
            }
            int i=p.Drafts.Count;
            if(i<p.Next.Length)
            {
                using var calls=new NativeArray<Entity>(p.Next[i],Allocator.Temp);
                var plan=p.Plans[i];
                bool night=DemandSampler.IsNight(_time.normalizedTime);
                var draft=_writer.Emit(calls,LineColor(plan,p.Old[0].Index+i+1),(ushort)p.Fare,plan,night,
                    repairingShuttle:p.Kind==R.Repair && _controls[p.Old[0]].Calls.Length==2, vehicleModels:p.VehicleModels);
                if(draft==Entity.Null){RejectCandidate(now);return;}
                p.Drafts.Add(draft);
                _savedDrafts.Add(draft);
                _writer.Activate(draft,plan,night);
                return;
            }
            // Wait for native road paths, platform access and passenger edges.
            if(unchecked(now-p.Started)<256 || unchecked(now-_lastReview)<128)return;
            _lastReview=now;
            float distance=0;
            foreach(var draft in p.Drafts)
            {
                if(!Live(draft)){RejectCandidate(now);return;}
                if(Fault(draft,out _,out bool routing)!=0 || routing || FareFor(draft)!=p.Fare)return;
                float length=RouteLength(draft);
                if(length<=0)return;
                var legs=EntityManager.GetBuffer<RouteSegment>(draft,true);
                var calls=p.Next[p.Drafts.IndexOf(draft)];
                if(legs.Length!=calls.Length){CancelTrialBuild();return;}
                for(int j=0;j<legs.Length;j++)
                {
                    float direct=R.Distance(Point(calls[j]),Point(calls[(j+1)%calls.Length]));
                    if(!EntityManager.TryGetComponent(legs[j].m_Segment,out Game.Pathfind.PathInformation path) ||
                       !(path.m_Distance>0) || path.m_Distance>Math.Max(1100f,direct*3.5f))
                    { RejectCandidate(now);return; }
                }
                distance+=length;
            }
            if(p.Kind!=R.Repair && p.Distance>0 && distance>p.Distance*(p.Kind==R.Split?1.25f:1.15f))
            {CancelTrialBuild();return;}
            for(int index=0;index<p.Drafts.Count;index++)
            {
                var line=p.Drafts[index];
                if(ChangedCalls(line,p.Next[index])){CancelTrialBuild();return;}
                _writer.Publish(line,p.Plans[index]);
                _servicePlans[line]=ServiceProfile.Encode(p.Plans[index]);
            }
            var before=BaselineFor(p.Old);
            InstallBatch(_emitted.AsArray().ToArray(),p.Drafts,true,new HashSet<Entity>(p.Next.SelectMany(x=>x)),
                new HashSet<Entity>(p.Old),p.Kind==R.Repair);
            // Point of no return: installed routes are no longer provisional.
            _building=null;
            if(p.PlacementStarted)_repairWriter.FinishRepair(null);
            ClearTrial();
            _trialReviewCount=0;
            _activeTrialId=++_changeToken; _trialKind=p.Kind;_trialFare=p.Fare;
            _trialManual=!p.Automatic;
            _trialOldCount=p.Old.Length;_trialNewCount=p.Next.Length;
            _trialDistance=distance;
            _beforeTrial=before;
            _lastTrialSample=now;
            foreach(var line in p.Drafts)
            {
                _savedDrafts.Remove(line);
                _controls[line].FleetMode=p.Option;
                var use=_ops.For(line);
                use.OwnPrice=p.Old.Any(x=>_ops.For(x).OwnPrice);
                use.LastFare=p.Fare;
                use.Follow=p.Old.All(x=>_ops.For(x).Follow);
                use.Priority=_ops.For(p.Old[0]).Priority;
                use.FleetLimit=p.Old.Select(x=>_ops.For(x).FleetLimit).Where(x=>x>0).DefaultIfEmpty(0).Min();
                use.Mode=p.Old.Select(x=>_ops.For(x).Mode).Distinct().Count()==1?_ops.For(p.Old[0]).Mode:0;
                use.Terminal=p.Old.Any(x=>_ops.For(x).Terminal);
            }
            if(p.Old.Length==1 && p.Drafts.Count==1)
            {
                string oldName=_names.CustomName(p.Old[0]);
                if(!string.IsNullOrEmpty(oldName))_names.Enqueue(p.Drafts[0],oldName);
            }
            if(p.PlacementReady)RecordActivity("repairBuilt",BusNo(p.Drafts[0]),p.Drafts[0]);
            _evolutionMessage=p.PlacementReady?"repairBuilt":"trialStarted";
            RecordActivity("trialStarted",BusNo(p.Drafts[0]),p.Drafts[0]);
            ModEntry.Log.Info($"Service trial started: original lines {string.Join(", ", p.Old.Select(BusNo))}, " +
                $"trial lines {string.Join(", ", p.Drafts.Select(BusNo))}, type {p.Kind}, automatic={p.Automatic}.");
            RestoreActiveFleetTarget();
            Status=PlannerStatus.ExistingNetwork;
        }

        private R.Metrics BaselineFor(Entity[] sources)
        {
            var m=new R.Metrics();
            var samples=sources.Select(line=>_controls[line].History.Recent.Reverse().ToArray()).ToArray();
            for(int n=0;n<samples.Min(a=>a.Length);n++)
            {
                if(samples.Any(a=>!a[n].Running))continue;
                foreach(var a in samples)m.Add(a[n]);
                m.Samples++;
            }
            return m;
        }

        // One call after RidershipMonitor has recorded every line. Never count UI
        // refreshes, off-duty snapshots or the same simulation sample twice.
        internal void CollectTrialSample()
        {
            if(_trialKind==0 || !PendingSwap || _pausedByPlayer || _clock==null ||
                _afterTrial.Samples>=R.Window || _lastTrialSample==_clock.frameIndex)return;
            _lastTrialSample=_clock.frameIndex;
            if(_trialWarmup<2){_trialWarmup++;return;}
            foreach(var line in _swapNew)
                if(!Live(line) || !_controls.TryGetValue(line,out var c) || !c.History.Latest.Running ||
                    Fault(line,out _,out bool routing)!=0 || routing)return;
            foreach(var line in _swapNew)_afterTrial.Add(_controls[line].History.Latest);
            _afterTrial.Samples++;
        }

        private void ReviewTrial(bool manual)
        {
            if(_swapNew.Count!=_trialNewCount || _swapOld.Count!=_trialOldCount ||
                _swapOld.Keys.Any(e=>!Live(e) || ChangedService(e) || (IsProtectedRoute(e) && !(_trialKind==R.Repair && RepairableLoss(e))) ||
                    !RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(e),RouteOption.Inactive)) ||
                _swapNew.Any(e=>!Live(e) || ChangedService(e) || IsProtectedRoute(e) ||
                    RouteUtils.CheckOption(EntityManager.GetComponentData<Route>(e),RouteOption.Inactive)))
                _trialHold=true;
            if(_trialHold){_evolutionMessage="trialProtected";return;}
            var health=SwapHealth();
            bool bad=health.Failed>0 || health.Routing>0 || _swapNew.Sum(RouteLength)>_trialDistance*1.3f;
            if(!manual){_trialAge++;_trialBad=bad?_trialBad+1:0;}
            int result=bad?(_trialBad>=4?-1:0):R.Verdict(_beforeTrial,_afterTrial,_trialKind==R.Repair);
            _evolutionMessage=bad&&result==0?"checkingFault":result>0?"suggestKeep":result<0?"suggestUndo":
                _afterTrial.Samples<R.Window?"collecting":
                _trialKind!=R.Repair && _beforeTrial.Samples<R.Window?"shortTrialBaseline":"uncertain";
            if(!R.CanDecide(result,manual,_autoJudge,AutoKind(_trialKind) || _trialDelegated,_trialManual,
                PanelOpen,_pausedByPlayer || _maintenanceSuspended,_trialHold))return;
            if(result<0 && !R.CanRestore(_trialKind,_swapOld.Keys.All(e=>Fault(e,out _,out bool pending)==0 && !pending)))
            { _evolutionMessage="unsafeUndo";_trialHold=true;return; }
            ResolveSwap(result>0);
            if(PendingSwap)return;
            _lastEvolution=_clock.frameIndex;
            _evolutionMessage=result>0?"keptTrial":"undoneTrial";
            RecordActivity(_evolutionMessage);
        }
    }
}
