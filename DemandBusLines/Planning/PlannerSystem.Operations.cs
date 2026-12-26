using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Game.Routes;
using Game.Policies;
using Game.Prefabs;
using Game.UI.InGame;
using Unity.Entities;
using Unity.Collections;
using DemandBusLines.Evaluation;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private int _needed, _supply, _reserved, _requested;
        private bool _checkLight, _sampled;
        private Entity _removeLight;
        private int _removeCover, _removeVersion;
        private string _operationsMessage;
        private readonly HashSet<Entity> _bulkTargets=new HashSet<Entity>();
        private int _fareConfirmed, _fareFailed;
        internal int DispatchPriority => _ops.Priority;
        internal bool PoolActive => _ops.Balance && !_pausedByPlayer && !_maintenanceSuspended;
        internal bool VehicleLoad(Entity vehicle,ref int riders,ref int seats)
        {
            if(!EntityManager.TryGetBuffer(vehicle,true,out DynamicBuffer<Game.Vehicles.LayoutElement> parts))
                return CountPart(vehicle,ref riders,ref seats);
            bool valid=parts.Length>0;
            foreach(var part in parts)valid &= CountPart(part.m_Vehicle,ref riders,ref seats);
            return valid;
        }
        private bool CountPart(Entity part,ref int riders,ref int seats)
        {
            if(!EntityManager.TryGetBuffer(part,true,out DynamicBuffer<Game.Vehicles.Passenger> aboard))return false;
            riders+=aboard.Length;
            if(!EntityManager.TryGetComponent(part,out PrefabRef prefab) ||
                !EntityManager.TryGetComponent(prefab.m_Prefab,out PublicTransportVehicleData data) ||
                data.m_PassengerCapacity<=0)return false;
            seats+=data.m_PassengerCapacity;
            return true;
        }
        internal int ReservedTarget(Entity line,int assigned)
        {
            if(!IsServiceBus(line))return assigned;
            return Math.Max(assigned,ReadService(line,EntityManager.GetComponentData<Route>(line)).count);
        }
        internal void CaptureSupply(int capacity,int reserve,FleetBudget.Request[] requests)
        {
            _sampled=true;_supply=capacity;_reserved=reserve;_needed=_requested=0;
            foreach(var r in requests){_needed+=r.Desired;_requested+=r.Target;}
            _checkLight=true;
        }
        internal void ObserveLoad(Entity line,int passengers,int seats,int waiting,bool valid,bool crowded,
            bool adaptive,int normalFloor,float cycle,bool night,int? day,int slot,float busiestVehicleLoad,ref FleetBudget.Request r)
        {
            if(_clock==null)return;
            var m=_ops.For(line);
            if(valid && (Fault(line,out _,out bool routing)!=0||routing))valid=false;
            bool consecutive = unchecked(_clock.frameIndex - m.LastFrame) == 2048 && m.PreviousNight == night;
            m.QueueChecks = valid && waiting >= 12 && crowded ? (consecutive ? Math.Min(12, m.QueueChecks + 1) : 1) : 0;
            m.Observe(_clock.frameIndex,_ops.Hours,_ops.Protection,_ops.Threshold,passengers,seats,waiting,valid,crowded);
            int prior = m.PreviousNight == night ? m.PreviousTarget : 0;
            m.PreviousNight = night;
            int yesterday = 0;
            bool history = day.HasValue && m.ReadYesterday(day.Value, slot, out yesterday);
            if (valid && day.HasValue)
                m.RememberLoad(day.Value, slot, passengers);
            if(!adaptive || _pausedByPlayer || _maintenanceSuspended || _swapNew.Contains(line))return;
            r.Ceiling = FleetBudget.Maximum(cycle, m.FleetLimit, r.Meters);
            r.Adjustable=true;
            r.Coordinated=_ops.Balance && m.Priority!=3;
            r.LocalPriority=m.Priority>=0 && m.Priority<=2?m.Priority+1:0;
            r.Trim=m.Low && m.Effective(_ops.Review)>=2 && !m.Terminal && !_serviceRequests.ContainsKey(line);
            r.Used=passengers;r.Seats=seats;r.Waiting=waiting;
            r.QueueChecks=m.QueueChecks;
            r.BusiestVehicleLoad=busiestVehicleLoad;
            r.Floor=Math.Min(r.Baseline,Math.Max(1,(normalFloor+1)/2));
            r.Previous=prior;
            r.HasYesterday=history && valid;
            r.YesterdayPassengers=yesterday;
            r.Quiet=!m.Terminal && m.Age>=LineUsage.Samples(_ops.Protection)?m.Quiet:0;
            if (!valid) r.Seats=0;
        }
        internal void ObserveAllocation(Entity line,FleetBudget.Request request)
        {
            if(!_ops.Lines.TryGetValue(line,out var m))return;
            m.PreviousTarget=request.Target;m.LastDemand=request.Desired;
        }

        // A native price change made outside this panel becomes a local exception.
        private LineUsage Pricing(Entity line,int fare)
        {
            var m=_ops.For(line);
            if(!_serviceRequests.ContainsKey(line))
            {
                if(fare!=(m.LastFare<0?_ops.Price:m.LastFare)){m.OwnPrice=true;m.Follow=false;}
                m.LastFare=fare;
            }
            return m;
        }
        private object LineSettings(Entity line,int fare)
        {
            var m=Pricing(line,fare);
            return new { independent=m.OwnPrice, follow=m.Follow, priority=m.Priority, fleetLimit=m.FleetLimit, mode=m.Mode, level=m.Effective(_ops.Review), terminal=m.Terminal,
                samples=m.Readings.Count, age=m.Age, mean=m.Mean, peak=m.Peak, valid=m.Valid, low=m.Low,
                ready=m.Ready, desired=m.LastDemand, grace=m.Grace, cover=m.Cover, coverKey=m.CoverKey, coverVersion=m.CoverVersion, reviewed=m.CoveredReadings };
        }
        private object CitySettings()
        {
            bool available=EntityManager.TryGetComponent(_farePolicy,out PolicySliderData range);
            return new { price=_ops.Price,sampled=_sampled,
            min=available?Math.Max(1,(int)Math.Ceiling(range.m_Range.min)):0,
            max=available?(int)Math.Floor(range.m_Range.max):0, review=_ops.Review, hours=_ops.Hours,
            protection=_ops.Protection, threshold=_ops.Threshold, balance=_ops.Balance, priority=_ops.Priority,
            withdraw=_ops.Withdraw, needed=_needed, supply=_supply, reserved=_reserved, requested=_requested,
            message=_operationsMessage, confirming=_bulkTargets.Count, confirmed=_fareConfirmed, failed=_fareFailed };
        }
        private void OperationsNotice(string key){_operationsMessage=key;RecordActivity(key);}
        private void ResetOperationsSession()
        {
            _bulkTargets.Clear();_operationsMessage=null;_fareConfirmed=_fareFailed=0;
            _needed=_supply=_requested=_reserved=0;_sampled=false;_checkLight=false;_removeLight=Entity.Null;
        }

        internal void CityCommand(string action,int value,int flags,Entity line,string[] targets,PoliciesUISystem policies)
        {
            if(_needsReclaim || IsBusy || _clock==null){OperationsNotice("opBusy");return;}
            if(action=="bulkPrice"){ApplyPrice(value,flags,targets,policies);return;}
            if(action=="reviewLine" || action=="withdrawLine" || action=="fleetLine" || action=="fleetLimit")
            {
                if(!IsServiceBus(line)||!_servicePlans.ContainsKey(line)||_swapNew.Contains(line))
                {OperationsNotice("opBusy");return;}
                var m=_ops.For(line);
                if(action=="fleetLimit" && value>=0 && value<=10000)
                {
                    m.FleetLimit=value;
                    OperationsNotice("opSaved");
                    return;
                }
                if(action=="fleetLine" && value>=-1 && value<=3)
                {m.Priority=value;OperationsNotice("opSaved");return;}
                if(action=="reviewLine" && value>=-1 && value<=3)
                {m.Mode=value;m.Grace=m.CoveredReadings=0;_checkLight=true;OperationsNotice("opSaved");return;}
                if(action=="withdrawLine" && m.Low && m.CoverKey>0 && m.CoverKey==value && m.CoverVersion==flags && !PendingSwap)
                {_removeLight=line;_removeCover=value;_removeVersion=flags;OperationsNotice("opChecking");return;}
                OperationsNotice("opUnsafe");return;
            }
            switch(action)
            {
                case "review" when value>=0 && value<=3:_ops.Review=value;break;
                case "hours" when value>=6 && value<=168:_ops.Hours=value;break;
                case "protection" when value>=0 && value<=168:_ops.Protection=value;break;
                case "threshold" when value>=1 && value<=30:_ops.Threshold=value;break;
                case "balance" when value==0 || value==1:_ops.Balance=value==1;break;
                case "priority" when value>=0 && value<=2:_ops.Priority=value;break;
                case "withdraw" when value==0 || value==1:_ops.Withdraw=value==1;break;
                default:OperationsNotice("opInvalid");return;
            }
            if(action!="priority" && action!="balance")
                foreach(var m in _ops.Lines.Values){m.Grace=m.CoveredReadings=0;m.Recheck(_ops.Hours,_ops.Protection,_ops.Threshold);}
            _checkLight=true; OperationsNotice("opSaved");
        }
        private void ApplyPrice(int value,int flags,string[] expected,PoliciesUISystem policies)
        {
            if(_bulkTargets.Count>0||PendingSwap||policies==null||flags<0||flags>7||
                !EntityManager.TryGetComponent(_farePolicy,out PolicySliderData slider) ||
                (value!=0 && (value<Math.Max(1,slider.m_Range.min)||value>Math.Min(65535,slider.m_Range.max))))
            {OperationsNotice("opInvalid");return;}
            var targets=new List<KeyValuePair<Entity,ServiceReadout>>();
            if((flags&1)!=0)
            {
                using var list=_allTransportQuery.ToEntityArray(Allocator.Temp);
                foreach(var route in list)
                {
                    if(!IsServiceBus(route)||_handoffs.Contains(route)||_serviceRequests.ContainsKey(route))continue;
                    bool owned=_servicePlans.ContainsKey(route);
                    if(!owned && (flags&2)==0 && (!_ops.Lines.TryGetValue(route,out var saved)||!saved.Follow))continue;
                    if(owned && IsProtectedRoute(route))continue;
                    var read=ReadService(route,EntityManager.GetComponentData<Route>(route));
                    if(!read.canPrice || ((flags&4)==0 && Pricing(route,read.fare).OwnPrice))continue;
                    targets.Add(new KeyValuePair<Entity,ServiceReadout>(route,read));
                }
            }
            if(expected==null || targets.Count!=expected.Length || !new HashSet<string>(expected).SetEquals(targets.Select(x=>x.Key.Index+"/"+x.Key.Version))){OperationsNotice("opChanged");return;}
            _ops.Price=value;
            if(_planOptions!=null)_planOptions.TicketPrice=value;
            _fareConfirmed=_fareFailed=0;
            foreach(var pair in targets)
            {
                var read=pair.Value;var route=pair.Key;
                if(read.fare==value && read.charged==value)
                {var m=_ops.For(route);m.OwnPrice=false;m.Follow=true;m.LastFare=value;_fareConfirmed++;continue;}
                try {SetPrice(route,read,value,false,policies);_bulkTargets.Add(route);}
                catch(Exception ex){_fareFailed++;ModEntry.Log.Warn("Could not set bus fare: "+ex.Message);}
            }
            OperationsNotice(targets.Count==0?"opFuture":"opFares");
        }
        private void SetPrice(Entity e,ServiceReadout read,int value,bool independent,PoliciesUISystem policies)
        {
            if(value==0 && !read.hasFarePolicy && read.fare>0)
                policies.SetPolicy(e,_farePolicy,true,Math.Min(read.fareMax,Math.Max(read.fareMin,read.fare)));
            policies.SetPolicy(e,_farePolicy,value>0,Math.Max(read.fareMin,value));
            TrackService(e,"price",value);
            var m=_ops.For(e);m.PendingLocal=independent;
        }
        private void ConfirmPrice(Entity e,ServiceRequest request,string result)
        {
            if(request.Action!="price")return;
            var m=_ops.For(e);
            if(result=="fareApplied"){m.OwnPrice=m.PendingLocal;m.Follow=!m.PendingLocal;m.LastFare=request.Target;}
            if(_bulkTargets.Remove(e)){if(result=="fareApplied")_fareConfirmed++;else _fareFailed++;}
        }

        private bool EligibleForRemoval(Entity line)
        {
            if(!CanChange(line,EvolutionRules.Merge,true)||!_ops.Lines.TryGetValue(line,out var m)||
                !m.Low||m.Terminal||Pricing(line,FareFor(line)).OwnPrice||m.Effective(_ops.Review)==0||
                unchecked(_clock.frameIndex-m.LastFrame)>2048 || _controls[line].FleetMode==BaselineFleet || _controls[line].FleetMode==ManualFleet)return false;
            var h=_controls[line].History.Latest;
            return h.Vehicles>0 && h.Waiting==0 && !h.Crowded && !ChangedCalls(line,_controls[line].Calls);
        }
        private Entity ReplacementFor(Entity line)
        {
            if(!EligibleForRemoval(line))return Entity.Null;
            var calls=_controls[line].Calls;
            foreach(var other in _emitted)
            {
                if(other==line||!_ops.Lines.TryGetValue(other,out var m)||!m.Valid||m.Peak>=80||
                    !_controls.TryGetValue(other,out var c)||c.Calls==null || c.Calls.Length<calls.Length||
                    Array.IndexOf(c.Calls,calls[0])<0 || !CanChange(other,EvolutionRules.Merge,true)||c.History.Recent.Any(s=>s.Crowded)||
                    FareFor(other)>FareFor(line)||unchecked(_clock.frameIndex-m.LastFrame)>2048)continue;
                if(!CityOperations.Covers(calls,c.Calls))continue;
                // Do not replace a short direct service with a long loop.
                if(RouteLength(other)>RouteLength(line)*1.2f || RouteLength(line)<=0)continue;
                return other;
            }
            return Entity.Null;
        }
        private bool EmptyNow(Entity e)
        {
            if(!EntityManager.TryGetBuffer(e,true,out DynamicBuffer<RouteVehicle> vehicles)||vehicles.Length==0||
                !EntityManager.TryGetBuffer(e,true,out DynamicBuffer<RouteWaypoint> stops))return false;
            int riders=0,seats=0;
            foreach(var bus in vehicles)
                if(!VehicleLoad(bus.m_Vehicle,ref riders,ref seats)||riders!=0)return false;
            foreach(var stop in stops)
                if(!EntityManager.TryGetComponent(stop.m_Waypoint,out WaitingPassengers queue)||queue.m_Count!=0)return false;
            return true;
        }
        private bool ReviewLightRoutes()
        {
            var manual=_removeLight;
            if(!_checkLight && manual==Entity.Null)return false;
            _checkLight=false;_removeLight=Entity.Null;
            bool blocked=PendingSwap||_building!=null||_offer!=null||_inspect.Kind!=0||_selectionWork!=null||
                (_previewMode&&!_backgroundPreview)||_automaticPlan;
            // A player decision must never race a new replacement or an unfinished preview.
            if(blocked && manual!=Entity.Null){OperationsNotice("opBusy");return false;}
            for(int i=0;i<_emitted.Length;i++)
            {
                var line=_emitted[i];
                if(manual!=Entity.Null && line!=manual)continue;
                if(!_ops.Lines.TryGetValue(line,out var m))continue;
                var other=m.Low && !blocked ? ReplacementFor(line):Entity.Null;
                m.Cover=other==Entity.Null?0:BusNo(other);
                bool observed=m.ReviewAlternative(other,m.LastFrame);
                if(other==Entity.Null || (manual!=Entity.Null && (_removeCover!=other.Index||_removeVersion!=other.Version)))continue;
                if(manual==Entity.Null && (PanelOpen||_pausedByPlayer||_maintenanceSuspended||!_ops.Withdraw||
                    m.Effective(_ops.Review)!=3||FleetModeFor(line,false)!=AdaptiveFleet||!observed))continue;
                if(_controls[line].History.Latest.Aboard>0||!EmptyNow(line))continue;
                int number=BusNo(line);
                _writer.Retire(line);
                _emitted.RemoveAt(i);ForgetGeneratedRoute(line);
                _ops.For(other).ResetWindow();
                RestoreActiveFleetTarget();
                RecordActivity("opRemoved",number);_operationsMessage="opRemoved";
                ModEntry.Log.Info($"Removed low-use bus #{number}, covered in order by #{BusNo(other)}.");
                return true;
            }
            if(manual!=Entity.Null)OperationsNotice("opUnsafe");
            return false;
        }
    }
}
