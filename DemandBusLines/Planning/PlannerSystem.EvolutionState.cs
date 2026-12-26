using System;
using System.Linq;
using System.Collections.Generic;
using Colossal.Serialization.Entities;
using Colossal.Entities;
using Unity.Entities;
using Unity.Mathematics;
using Game.Common;
using Game.Routes;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private bool _autoImprove, _autoStructure, _autoRelocate, _autoJudge;
        private int _trialFare, _trialKind, _trialWarmup, _trialBad, _trialAge, _trialOldCount, _trialNewCount;
        private float _trialDistance;
        private bool _trialManual, _trialHold, _trialDelegated;
        private EvolutionRules.Metrics _beforeTrial, _afterTrial;
        private int _lastVerdict;
        private void ClearTrial()
        {
            _trialFare=_trialKind=_trialWarmup=_trialBad=_trialAge=_trialOldCount=_trialNewCount=0;
            _trialDistance=0;
            _trialManual=_trialHold=_trialDelegated=false;
            _beforeTrial=_afterTrial=default;
            _lastVerdict=0;
        }

        private void RememberPositions(RouteControl control)
        {
            if (control.Calls==null) {control.Anchors=null;return;}
            control.Anchors=new float3[control.Calls.Length];
            for(int i=0;i<control.Calls.Length;i++)
                if(EntityManager.TryGetComponent(control.Calls[i],out Game.Objects.Transform pose))
                    control.Anchors[i]=pose.m_Position;
        }

        // Only a missing platform with an unchanged surviving sequence is damage.
        // Removing a call while its platform still exists is a protected player edit.
        private bool LostPlatform(Entity route, RouteControl control)
        {
            if(control.Calls==null || control.Anchors==null || control.Edited ||
                !EntityManager.TryGetBuffer(route,true,out DynamicBuffer<RouteWaypoint> points))return false;
            int j=0, missing=0;
            for (int i=0;i<control.Calls.Length;i++)
            {
                Entity expected=control.Calls[i];
                if(expected==Entity.Null || !EntityManager.Exists(expected) || EntityManager.HasComponent<Deleted>(expected))
                {
                    if(++missing>1 || control.Anchors[i].Equals(default(float3)))return false;
                    if(j<points.Length)
                    {
                        Entity wp=points[j].m_Waypoint;
                        // The game can detach a deleted platform but keep its waypoint.
                        // A newly inserted via at another location is still a player edit.
                        if(CallIdentity(wp)==Entity.Null || (!EntityManager.HasComponent<Connected>(wp) &&
                           EntityManager.TryGetComponent(wp,out Position pose) &&
                           math.distancesq(pose.m_Position,control.Anchors[i])<1f))j++;
                    }
                }
                else if(j>=points.Length || CallIdentity(points[j++].m_Waypoint)!=expected)return false;
            }
            return missing==1 && j==points.Length;
        }

        private bool RepairableLoss(Entity line) =>
            _controls.TryGetValue(line,out var control) && !control.Locked && !_handoffs.Contains(line) &&
            (!control.NameKnown || FingerprintName(_names.CustomName(line))==control.NameFingerprint) &&
            LostPlatform(line,control);

        private void SaveEvolution<T>(T w) where T:IWriter
        {
            w.Write(_autoImprove);w.Write(_autoStructure);w.Write(_autoRelocate);w.Write(_autoJudge);
            w.Write(_trialFare);w.Write(_trialKind);w.Write(_trialWarmup);w.Write(_trialBad);w.Write(_trialAge);
            w.Write(_trialOldCount);w.Write(_trialNewCount);w.Write(_trialDistance);
            w.Write(_trialManual);w.Write(_trialHold);w.Write(_trialDelegated);w.Write(_lastVerdict);
            WriteMetrics(w,_beforeTrial);WriteMetrics(w,_afterTrial);
        }
        private static void WriteMetrics<T>(T w,EvolutionRules.Metrics m) where T:IWriter
        {
            w.Write(m.Samples);w.Write(m.Queue);w.Write(m.Aboard);w.Write(m.Vehicles);w.Write(m.PassengerMinutes);
        }
        private static EvolutionRules.Metrics ReadMetrics<T>(T r) where T:IReader
        {
            var m=new EvolutionRules.Metrics();
            r.Read(out m.Samples);r.Read(out m.Queue);r.Read(out m.Aboard);r.Read(out m.Vehicles);r.Read(out m.PassengerMinutes);
            return m;
        }
        private void LoadEvolution<T>(T r) where T:IReader
        {
            r.Read(out _autoImprove);r.Read(out _autoStructure);r.Read(out _autoRelocate);r.Read(out _autoJudge);
            r.Read(out _trialFare);r.Read(out _trialKind);r.Read(out _trialWarmup);r.Read(out _trialBad);r.Read(out _trialAge);
            r.Read(out _trialOldCount);r.Read(out _trialNewCount);r.Read(out _trialDistance);
            r.Read(out _trialManual);r.Read(out _trialHold);r.Read(out _trialDelegated);r.Read(out _lastVerdict);
            _beforeTrial=ReadMetrics(r);_afterTrial=ReadMetrics(r);
            if(!PendingSwap)_trialKind=0;
            if (_trialOldCount!=_swapOld.Count || _trialNewCount!=_swapNew.Count) _trialHold=true;
        }
    }
}
