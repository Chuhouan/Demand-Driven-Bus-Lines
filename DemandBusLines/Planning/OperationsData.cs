using System;
using System.Collections.Generic;
using System.Linq;
using Unity.Entities;
using Colossal.Serialization.Entities;

namespace DemandBusLines.Planning
{
    // 128 samples per game day. A missing capacity or a broken route cannot be evidence for withdrawal.
    internal sealed class LineUsage
    {
        internal int Priority=-1, Mode=-1, LastFare=-1, Age, Grace, Peak, Mean, Quiet;
        internal int PreviousTarget { get; set; }
        internal int LastDemand { get; set; }
        internal int Cover { get; set; }
        internal int CoverKey, CoverVersion, CoveredReadings;
        internal uint CoveredFrame;
        internal bool PendingLocal { get; set; }
        internal bool Follow;
        internal bool OwnPrice, Terminal, Ready, Low, Valid;
        internal uint LastFrame;
        internal readonly Queue<int> Readings=new Queue<int>();
        internal int Effective(int city) => Mode<0 ? city : Mode;
        internal static int Samples(int hours) => (hours*128+23)/24;
        internal int FleetLimit, QueueChecks;
        internal int PriorLoad, OlderLoad, ProvenFleet, QueuePercent;
        internal bool? PreviousNight;
        private const int SlotsPerDay = 128;
        private readonly Dictionary<int, (int day, int passengers)> _loads =
            new Dictionary<int, (int day, int passengers)>();

        internal bool ReadYesterday(int day, int slot, out int passengers)
        {
            passengers = 0;
            if (!_loads.TryGetValue(SlotKey(day - 1, slot), out var sample) || sample.day != day - 1)
                return false;
            passengers = sample.passengers;
            return true;
        }

        private static int SlotKey(int day, int slot) => (day & 1) * SlotsPerDay + slot;

        internal void RememberLoad(int day, int slot, int passengers)
        {
            _loads[SlotKey(day, slot)] = (day, passengers);
        }

        internal void WriteFleet<T>(T writer) where T : IWriter
        {
            writer.Write(FleetLimit);
            writer.Write(_loads.Count);
            foreach (var entry in _loads)
            {
                writer.Write(entry.Key);
                writer.Write(entry.Value.day);
                writer.Write(entry.Value.passengers);
            }
        }

        internal void ReadFleet<T>(T reader) where T : IReader
        {
            reader.Read(out FleetLimit);
            FleetLimit = Math.Max(0, Math.Min(FleetLimit, 10000));
            reader.Read(out int count);
            for (int i = 0; i < count; i++)
            {
                reader.Read(out int key);
                reader.Read(out int day);
                reader.Read(out int passengers);
                if (key >= 0 && key < SlotsPerDay * 2 && passengers >= 0)
                    _loads[key] = (day, passengers);
            }
        }
        internal void Observe(uint frame,int hours,int protection,int threshold,int used,int capacity,int waiting,bool valid,bool crowded,int peakLimit=-1,int queueLimit=10)
        {
            if(unchecked(frame-LastFrame)!=2048) {Grace=0;Quiet=0;}
            LastFrame=frame;
            Valid=valid && capacity>0;
            if(!Valid){ Grace=0;Quiet=0;Low=Ready=false;return; }
            Age=Math.Min(10000000,Age+1);
            int pct=Math.Min(100,(int)Math.Ceiling(100.0*used/capacity));
            int sample=pct | (crowded || waiting>0 ? 256 : 0);
            if(Readings.Count>=896)Readings.Dequeue();
            Readings.Enqueue(sample);
            Quiet=sample<25 ? Math.Min(Quiet+1,128) : 0;
            Recheck(hours,protection,threshold,peakLimit,queueLimit);
            Grace=Low ? Math.Min(Grace+1,128) : 0;
        }
        internal void Recheck(int hours,int protection,int threshold,int peakLimit=-1,int queueLimit=10)
        {
            int count=Samples(hours), n=Math.Min(count,Readings.Count), sum=0, skip=Readings.Count-n;
            Peak=0; int queues=0;
            foreach(int value in Readings)
            {
                if(skip-->0)continue;
                sum+=value&255;
                Peak=Math.Max(Peak,value&255);
                if((value&256)!=0)queues++;
            }
            Mean=n==0?0:(sum+n-1)/n;
            Ready=Valid && n==count && Age>=Samples(protection);
            QueuePercent=n==0?0:(100*queues+n-1)/n;
            int peakCutoff=peakLimit<0 ? Math.Max(30,threshold*2) : peakLimit;
            Low=Ready && sum<threshold*n && (peakCutoff==0 || Peak<peakCutoff) && queues*100<=queueLimit*n;
        }
        internal bool ReviewAlternative(Entity alternative,uint now)
        {
            if(alternative==Entity.Null || alternative.Index!=CoverKey || alternative.Version!=CoverVersion ||
               unchecked(now-CoveredFrame)>2048)CoveredReadings=0;
            if(alternative!=Entity.Null && CoveredFrame!=now)CoveredReadings=Math.Min(12,CoveredReadings+1);
            CoverKey=alternative.Index;CoverVersion=alternative.Version;CoveredFrame=now;
            return CoveredReadings>=12 && Grace>=12;
        }
        internal void ResetWindow(){Readings.Clear();Low=Ready=Valid=false;Grace=Quiet=Peak=Mean=0;}
    }

    internal sealed class CityOperations
    {
        internal int Price=8, Review, Hours=24, Protection=12, Threshold=10, Priority=1;
        internal bool Balance, Withdraw;
        internal int PeakLimit=-1, QueueLimit=10;
        internal int PeakSetting => PeakLimit<0 ? Math.Max(30,Threshold*2) : PeakLimit;
        internal readonly Dictionary<Entity,LineUsage> Lines=new Dictionary<Entity,LineUsage>();
        internal static bool Covers(Entity[] calls, Entity[] other)
        {
            if(calls.Length<3 || other.Length<calls.Length || calls.Distinct().Count()!=calls.Length ||
                other.Distinct().Count()!=other.Length || calls.Contains(Entity.Null))return false;
            int start=Array.IndexOf(other,calls[0]);
            if(start<0)return false;
            int next=1;
            for(int i=1;i<other.Length && next<calls.Length;i++)
                if(other[(start+i)%other.Length]==calls[next])next++;
            return next==calls.Length;
        }
        internal LineUsage For(Entity line)
        {
            if(!Lines.TryGetValue(line,out var value)) Lines[line]=value=new LineUsage();
            return value;
        }
        internal void Save<T>(T w,Func<Entity,bool> live) where T:IWriter
        {
            w.Write(Price);w.Write(Review);w.Write(Hours);w.Write(Protection);w.Write(Threshold);w.Write(Priority);
            w.Write(Balance);w.Write(Withdraw);
            var keys=Lines.Keys.Where(live).ToArray();w.Write(keys.Length);
            foreach(var key in keys)
            {
                var m=Lines[key];
                w.Write(key);w.Write(m.Mode);w.Write(m.Priority);w.Write(m.Follow);w.Write(m.OwnPrice);w.Write(m.LastFare);w.Write(m.Terminal);w.Write(m.Age);
                w.Write(m.Readings.Count);
                foreach(var value in m.Readings)w.Write(value);
                m.WriteFleet(w);
            }
            // Version 7 appends the two review limits after all version 6 records.
            w.Write(PeakLimit);
            w.Write(QueueLimit);
        }
        internal void Load<T>(T r, bool fleet, bool readLimits=false) where T:IReader
        {
            r.Read(out Price);r.Read(out Review);r.Read(out Hours);r.Read(out Protection);r.Read(out Threshold);r.Read(out Priority);
            r.Read(out Balance);r.Read(out Withdraw);
            r.Read(out int length);
            for(int i=0;i<length;i++)
            {
                r.Read(out Entity key);
                var m=new LineUsage();
                r.Read(out m.Mode);r.Read(out m.Priority);r.Read(out m.Follow);r.Read(out m.OwnPrice);r.Read(out m.LastFare);r.Read(out m.Terminal);r.Read(out m.Age);
                r.Read(out int n);
                for(int j=0;j<n;j++){r.Read(out int v);if(j>=n-896)m.Readings.Enqueue(v);}
                if (fleet) m.ReadFleet(r);
                if(key!=Entity.Null)Lines[key]=m;
            }
            PeakLimit=-1;
            QueueLimit=10;
            if(readLimits)
            {
                r.Read(out int peak);
                r.Read(out int queue);
                if(peak>=-1 && peak<=100) PeakLimit=peak;
                if(queue>=0 && queue<=100) QueueLimit=queue;
            }
            foreach(var line in Lines.Values)
                line.Recheck(Hours,Protection,Threshold,PeakLimit,QueueLimit);
        }
    }
    public partial class PlannerSystem
    {
        private CityOperations _ops=new CityOperations();
    }
}
