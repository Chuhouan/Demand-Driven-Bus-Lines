using System;
using System.Collections.Generic;
using System.Linq;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    // Directed, circular calls. Do not reverse streets or drop distinct stops in a merge.
    internal static class EvolutionRules
    {
        internal const int Improve = 1, Merge = 2, Split = 3, Repair = 4;
        internal const int Window = 12;
        internal static float Distance(float3 a, float3 b) =>
            (float)Math.Sqrt((a.x-b.x)*(a.x-b.x)+(a.z-b.z)*(a.z-b.z));

        internal static Entity[] Combine(Entity[] a, Entity[] b)
        {
            if (a.Length < 3 || b.Length < 3 || a.Distinct().Count()!=a.Length || b.Distinct().Count()!=b.Length) return null;
            var shared = new HashSet<Entity>(a);
            shared.IntersectWith(b);
            if (shared.Count < 3 || shared.Count*5 < Math.Max(a.Length,b.Length)*3) return null;
            int first = Array.FindIndex(a,shared.Contains), j=Array.IndexOf(b,a[first]);
            var merged = new List<Entity>();
            for (int n=0; n<a.Length; n++)
            {
                var stop = a[(first+n)%a.Length];
                merged.Add(stop);
                if (!shared.Contains(stop)) continue;
                if (stop != b[j]) return null;
                j=(j+1)%b.Length;
                // Avoid guessing the order of two different branches in the same gap.
                if (!shared.Contains(b[j]) && !shared.Contains(a[(first+n+1)%a.Length])) return null;
                while (!shared.Contains(b[j])) { merged.Add(b[j]); j=(j+1)%b.Length; }
            }
            return merged.ToArray();
        }

        internal static Entity[][] Divide(Entity[] stops, float3[] pos, int[] queues)
        {
            int n=stops.Length;
            if (n<12 || stops.Distinct().Count()!=n) return null;
            float score=float.MaxValue;
            int pivot=-1, size=0;
            // Two closed loops with one shared interchange. New closing links must be short.
            for(int i=0;i<n;i++)
                for(int k=Math.Max(5,n/3);k<=Math.Min(n-5,n*2/3);k++)
                {
                    float d1=Distance(pos[(i+k)%n],pos[i]), d2=Distance(pos[i],pos[(i+k+1)%n]);
                    if (Math.Max(d1,d2)>500) continue;
                    float cost=d1+d2+Math.Abs(n-2*k)*30-Math.Min(100,queues[i]*4);
                    if (cost<score) {score=cost;pivot=i;size=k;}
                }
            if (pivot<0) return null;
            var rotated=Enumerable.Range(0,n).Select(i=>stops[(pivot+i)%n]).ToArray();
            return new[]{rotated.Take(size+1).ToArray(),new[]{rotated[0]}.Concat(rotated.Skip(size+1)).ToArray()};
        }

        internal static int Redundant(float3[] pos, int[] queue, int[] demand)
        {
            int best=-1;
            float saved=40;
            for (int i=1;i<pos.Length && pos.Length>4;i++)
            {
                if(queue[i]!=0 || demand[i]!=0)continue;
                float3 a=pos[i-1], b=pos[i], c=pos[(i+1)%pos.Length];
                float left=Distance(a,b),right=Distance(b,c),direct=Distance(a,c);
                float saving=left+right-direct;
                if(Math.Min(left,right)<=140 && direct<=550 && saving>saved) {best=i;saved=saving;}
            }
            return best;
        }

        // Ratios are computed on per-observation sums across the whole affected group.
        internal struct Metrics
        {
            internal int Samples;
            internal float Queue, Aboard, Vehicles, PassengerMinutes;
            internal float Wait => Queue>0 ? PassengerMinutes/Queue : 0;
            internal float Average(float total) => Samples>0 ? total/Samples : 0;
            internal void Add(OperationSample s)
            {
                Queue+=s.Waiting; Aboard+=s.Aboard; Vehicles+=s.Vehicles;
                PassengerMinutes+=s.Wait*s.Waiting;
            }
            internal object View() => new { samples=Samples, waiting=Average(Queue), aboard=Average(Aboard),
                vehicles=Average(Vehicles), wait=Wait };
        }

        internal static bool CanDecide(int result,bool checking,bool judge,bool category,bool manual,bool open,bool paused,bool hold)
            => result!=0 && !checking && judge && category && !manual && !open && !paused && !hold;
        internal static bool CanRestore(int kind,bool oldHealthy) => oldHealthy && kind!=Repair;

        // -1 restore, +1 keep, 0 no safe automatic decision.
        internal static int Verdict(Metrics prior, Metrics next, bool repaired)
        {
            if(next.Samples<Window)return 0;
            if(repaired)return next.Vehicles>0 && next.Aboard>0 ? 1 : 0;
            if(prior.Samples<Window || prior.Vehicles<=0)return 0;
            float oldLoad=prior.Average(prior.Aboard), load=next.Average(next.Aboard);
            float oldQueue=prior.Average(prior.Queue), queue=next.Average(next.Queue);
            float oldFleet=prior.Average(prior.Vehicles), fleet=next.Average(next.Vehicles);
            bool longer=next.Wait>prior.Wait*1.25f+3f && queue>=3;
            bool crowd=queue>oldQueue*1.30f+4;
            if(fleet==0 || longer || crowd || (oldLoad>=5 && load<oldLoad*0.65f))return -1;
            if(oldLoad+oldQueue<3 || load<oldLoad*0.9f || queue>oldQueue*1.1f+1 ||
                next.Wait>prior.Wait*1.1f+1)return 0;
            if ((oldQueue>=4 && queue<=oldQueue*0.8f) || (prior.Wait>=5 && next.Wait<=prior.Wait*0.8f)
                || (load>=oldLoad*1.15f+2 && fleet<=oldFleet*1.15f) || (fleet<=oldFleet*0.85f && load>=oldLoad))return 1;
            return 0;
        }
    }
}
