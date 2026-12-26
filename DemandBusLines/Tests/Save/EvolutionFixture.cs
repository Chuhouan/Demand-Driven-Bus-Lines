using Unity.Entities;
using Unity.Mathematics;
using Game.Routes;
using Game.Common;
using R = DemandBusLines.Planning.EvolutionRules;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private static void CheckEvolution(uint profile)
        {
            static Entity[] E(params int[] ids)=>ids.Select(i=>new Entity(i)).ToArray();
            var combined=R.Combine(E(1,2,3,4,5),E(3,4,6,5,1));
            if(combined==null || !combined.SequenceEqual(E(1,2,3,4,6,5)) ||
               R.Combine(E(1,2,3,4),E(4,3,2,1))!=null ||
               R.Combine(E(1,2,3,4),E(1,7,3,4))!=null)throw new Exception("merge order");
            var loop=E(1,2,3,4,5,6,7,8,9,10,11,12);
            var x=Enumerable.Range(0,12).Select(i=>new float3(i*600,0,0)).ToArray();
            if(R.Divide(loop,x,new int[12])!=null)throw new Exception("long split closure");
            x[6]=new(60,0,0);x[7]=new(0,0,90);
            var halves=R.Divide(loop,x,new int[12]);
            if(halves.Length!=2||halves[0][0]!=halves[1][0]||!halves.SelectMany(a=>a).Distinct().OrderBy(a=>a.Index).SequenceEqual(loop))
                throw new Exception("wrong split");
            var coords=new float3[]{new(0,0,0),new(0,0,120),new(300,0,0),new(1500,0,0),new(2000,0,0)};
            if(R.Redundant(coords,new int[5],new int[5])!=1||R.Redundant(coords,new int[5],new[]{0,1,0,0,0})!=-1)
                throw new Exception("demand removal");
            Console.WriteLine("PASS directed merge, incompatible branches, split interchange, unchanged stop set and demand veto");

            R.Metrics M(int wait,int queue,int riders,int vehicles,int samples=12) {
                R.Metrics m=new();
                for(int i=0;i<samples;i++){m.Add(new OperationSample{Waiting=queue,Wait=wait,Aboard=riders,Vehicles=vehicles});m.Samples++;}
                return m;
            }
            var before=M(9,20,40,7);
            if(R.Verdict(before,M(4,8,44,7),false)!=1 || R.Verdict(before,M(19,29,42,7),false)!=-1 ||
                R.Verdict(before,M(2,1,0,6),false)!=-1 || R.Verdict(before,before,false)!=0 ||
                R.Verdict(before,M(1,2,45,7,11),false)!=0 || R.Verdict(default,before,false)!=0 ||
                R.Verdict(default,before,true)!=1 || R.Verdict(default,M(0,0,0,4),true)!=0)
                throw new Exception("trial comparisons");
            Console.WriteLine("PASS trial guardrails: wait, queue, lost riders, warm-up, insufficient baseline and repaired service");

            if(!R.CanDecide(1,false,true,true,false,false,false,false) ||
               R.CanDecide(1,false,false,true,false,false,false,false) ||
               R.CanDecide(1,false,true,false,false,false,false,false) ||
               R.CanDecide(-1,false,true,true,true,false,false,false) ||
               R.CanDecide(1,true,true,true,false,false,false,false) ||
               R.CanDecide(1,false,true,true,false,true,false,false) ||
               R.CanDecide(-1,false,true,true,false,false,true,false) ||
               R.CanDecide(1,false,true,true,false,false,false,true) ||
               R.CanRestore(R.Repair,true) || R.CanRestore(R.Merge,false) || !R.CanRestore(R.Split,true))
                throw new Exception("automation consent or broken rollback");
            Console.WriteLine("PASS manual control, pause, active review, separate category permissions and unsafe rollback");
            var city=new PlannerSystem();
            city.EntityManager.Points.AddRange(E(10,11,12).Select(e=>new RouteWaypoint(e)));
            var old=new Entity(1);var untouched=new Entity(2);var fresh=new Entity(5);
            city._emitted.AddRange(new[]{old,untouched});
            foreach(var e in city._emitted){city._servicePlans[e]=profile;city.TrackGeneratedRoute(e);}
            foreach(string option in new[]{"autoImprove","autoStructure","autoRelocate","autoJudge"})
                if(!city.SetAutomation(option,1))throw new Exception(option);
            city._servicePlans[fresh]=profile;
            city.InstallBatch(city._emitted.ToArray(),new(){fresh},true,new(),new(){old});
            city._trialKind=R.Improve;city._trialOldCount=city._trialNewCount=1;
            city._beforeTrial=before;city._afterTrial=M(9,4,0,2,5);
            if(city._swapOld.Count!=1||!city._emitted.Contains(untouched))throw new Exception("unrelated service paused");
            var v3=new Buffer();
            v3.Write(3);v3.Write(1);v3.Write(old);v3.Write(profile);v3.Write(0);
            v3.Write(AdaptiveFleet);v3.Write(false);v3.Write(true);v3.Write(false);v3.Write(1);
            v3.Write(old);v3.Write(-1);v3.Write(false);v3.Write(false);v3.Write(false);v3.Write(true);
            v3.Write(0u);v3.Write(0u);v3.Write(2);v3.Write(new Entity(10));v3.Write(new Entity(12));v3.Write(0);
            for(int i=0;i<5;i++)v3.Write(0);
            var migrated=new PlannerSystem();migrated.Deserialize(v3);v3.Done();
            if(!migrated.AutoRepair||migrated._autoJudge||migrated._autoRelocate||migrated._autoImprove||migrated._autoStructure||
                migrated._controls[new(101)].Calls[1].Index!=112)throw new Exception("v3 migration");
            Console.WriteLine("PASS v3 migration to v4 with no new automatic permissions granted");
            var saved=new Buffer();city.Serialize(saved);
            var reload=new PlannerSystem();reload.Deserialize(saved);saved.Done();
            if(!reload._autoStructure||!reload._autoImprove||!reload._autoJudge||!reload._autoRelocate||
                reload._beforeTrial.Wait!=9||reload._afterTrial.Samples!=5||reload._trialKind!=R.Improve||
                reload._trialHold||reload._controls[new(101)].Anchors[0].x!=10)throw new Exception("trial reload");
            city.ResolveSwap(false);
            if(!city.Live(old)||city.Live(fresh)||!city.Live(untouched)||city._controls[old].TrialCooldown==0)
                throw new Exception("selective rollback");
            reload.SetDefaults(new());
            if(reload._autoRelocate||reload._autoImprove||reload._autoJudge||reload._autoStructure||reload._trialKind!=0)
                throw new Exception("city contamination");
            Console.WriteLine("PASS selective trial, rollback, cooldown, remapped measurements, independent permissions and city isolation");

            city.EntityManager.Points.RemoveAt(1);
            if(city.RepairableLoss(old))throw new Exception("player edit seen as damage");
            city.EntityManager.AddComponent<Deleted>(new Entity(11));
            if(!city.RepairableLoss(old)||!city.IsProtectedRoute(old))throw new Exception("single loss detection");
            city.SetRouteControl(1,1,"locked",1);
            if(city.RepairableLoss(old))throw new Exception("lock bypass");
            Console.WriteLine("PASS missing platform versus player removal and locked line");
        }
    }
}
