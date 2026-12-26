using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    // Sizes the fleet on the game's own clock. TransportLineSystem.CalculateVehicleCount is
    // round(stableDuration / interval), where stableDuration is the pathfound travel time plus
    // one prefab stop dwell per waypoint. Both sides are in the game's route duration unit, so
    // the estimate here reproduces that formula instead of inventing one in real-world seconds.
    public static class FleetBudget
    {
        public static float CycleDuration(PlannedLine line, float stopDuration)
        {
            return line.RunningDuration + line.StopCount * math.max(0f, stopDuration);
        }

        public static int EstimateVehicles(PlannedLine line, float interval, float stopDuration)
        {
            float cycle = CycleDuration(line, stopDuration);
            return math.clamp((int)math.round(cycle / math.max(1f, interval)), 1, DefaultLimit(line.CycleMeters));
        }

        // Full loop distance, never journey time: congestion must not increase the limit.
        // This is the initial budget. Manual fleets bypass dispatch.
        internal static int DefaultLimit(float meters)
        {
            if (!(meters > 0f) || float.IsInfinity(meters)) return 4;
            return math.clamp((int)math.ceil(math.min(24000f, meters) / 750f), 2, 32);
        }

        internal static int Maximum(float cycle, int playerLimit, float meters)
        {
            int nativeMaximum = math.max(1, (int)math.round(cycle));
            return math.min(nativeMaximum, playerLimit > 0 ? playerLimit : DefaultLimit(meters));
        }

        private static int LoadPercent(int priority) => priority==2 ? 50 : priority==0 ? 80 : 65;

        private static int Required(int aboard,int capacity,int buses,int priority)
        {
            if(aboard<=0 || capacity<=0 || buses<=0) return 0;
            return (int)System.Math.Ceiling(100d*aboard*buses/(capacity*(double)LoadPercent(priority)));
        }

        // A full vehicle or a long queue does not prove a route-wide shortage.
        // Only the smallest load-backed target over three adjacent samples can
        // lift the distance budget. Allow previously supported service to taper.
        internal static int AdaptiveLimit(float cycle,int cap,float meters,int aboard,int capacity,
            int buses,int priority,int previous,bool adjacent,ref int last,ref int older,ref int proven)
        {
            int need=Required(aboard,capacity,buses,priority);
            if(!adjacent || need==0) last=older=0;
            int sustained=math.min(need,math.min(last,older));
            older=last;
            last=need;
            int prior=math.min(proven,previous);
            int step=buses+math.max(1,(int)math.ceil(buses*0.12f));
            proven=math.max(prior-math.max(1,prior/10),math.min(step,sustained));
            int limit=math.max(DefaultLimit(meters),proven);
            return Maximum(cycle,cap>0?math.min(limit,cap):limit,meters);
        }

        internal struct Request
        {
            public int Baseline;
            public int Ceiling;
            public float Pressure, Meters;
            public int Target;
            public int LocalPriority, Actual, Seats, Used, Waiting, Previous, Floor, YesterdayPassengers, Quiet, Desired, QueueChecks;
            public bool HasYesterday;
            public bool Adjustable, Trim, Coordinated;
            public float Weight;
        }

        // Fixed schedules are commitments. For adaptive lines the depot budget always
        // applies, independently of the opt-in passenger-weighted balancing setting.
        // First estimate unconstrained service. Reserve fixed assignments before sharing scarce buses.
        internal static void Assign(Request[] requests) => Assign(requests, int.MaxValue, 1);
        internal static void Assign(Request[] requests, int available, int priority)
        {
            int required=0;
            var adaptive=new System.Collections.Generic.List<int>();
            for (int i=0;i<requests.Length;i++)
            {
                ref Request r=ref requests[i];
                r.Desired=r.Target=0;
                if(r.Baseline<=0)continue;
                int goal = r.Baseline;
                if (r.Adjustable)
                {
                    int prior = r.Previous > 0 ? r.Previous : r.Baseline;
                    int level = r.LocalPriority > 0 ? r.LocalPriority - 1 : priority;
                    float occupancy=LoadPercent(level)/100f;
                    float averageLoad = r.Seats > 0 ? (float)r.Used / r.Seats : 0;
                    int onboardTarget=Required(r.Used,r.Seats,r.Actual,level);
                    bool quiet = r.Quiet >= 8 && r.Pressure == 0;
                    if (quiet)
                        goal = r.HasYesterday && r.YesterdayPassengers * (float)r.Actual < r.Seats * 0.25f
                            ? r.Floor : math.max(r.Floor, (int)math.ceil(r.Baseline * 0.75f));
                    if (r.Trim && r.Pressure == 0 && r.Waiting == 0)
                        goal = math.max(r.Floor, (r.Baseline + 1) / 2);
                    goal = math.max(goal, onboardTarget);
                    if (!quiet && r.HasYesterday && r.Seats > 0 && r.Actual > 0)
                    {
                        float seatsPerVehicle = (float)r.Seats / r.Actual;
                        int forecast = (int)math.ceil(r.YesterdayPassengers / (seatsPerVehicle * occupancy));
                        int expected=(int)math.ceil(0.65f*onboardTarget+0.35f*forecast);
                        int headroom=math.max(1,(int)math.ceil(r.Baseline*0.12f));
                        goal=math.max(goal,math.min(expected,math.max(onboardTarget,r.Baseline)+headroom));
                    }

                    // A queue is a backlog at a particular time and place. Test extra
                    // service in small batches and wait for the buses to arrive.
                    if (r.QueueChecks >= 3 && r.Waiting > 0 && r.Seats > 0 && r.Actual > 0)
                    {
                        bool crowded = averageLoad >= occupancy * 0.85f;
                        if (crowded)
                        {
                            int batch = math.max(1, (int)math.ceil(r.Actual * 0.12f));
                            goal = math.max(goal, r.Actual + batch);
                        }
                    }
                    int reference = math.max(r.Baseline, r.Actual);
                    int growth = math.max(1, (int)math.ceil(reference * 0.12f));
                    goal = math.min(goal, reference + growth);
                    // Hysteresis: never shed more than a tenth of the last target in one reading.
                    goal=math.max(goal,prior-math.max(1,prior/10));
                    r.Weight=(level==2?1.25f:level==0?0.85f:1f)*math.max(1,goal)*(1+math.min(6f,r.Pressure)*0.25f+
                        (r.Seats>0?math.min(1f,(float)r.Used/r.Seats):0));
                }
                r.Desired=r.Target=math.clamp(goal,1,math.max(1,r.Ceiling));
                if(r.Adjustable)
                {
                    adaptive.Add(i);
                    required+=r.Desired;
                }
                else available-=r.Desired;
            }
            if(required<=available)return;
            foreach(int i in adaptive) requests[i].Target=0;
            if(available<=0)return;

            // Prefer routes already carrying people, then those in service. Stable
            // ties keep two quiet lines from taking each other's last bus every tick.
            adaptive.Sort((a,b)=>{
                Request x=requests[a], y=requests[b];
                int order=(y.Used>0).CompareTo(x.Used>0);
                if(order==0)order=(y.Actual>0||y.Previous>0).CompareTo(x.Actual>0||x.Previous>0);
                if(order==0)order=(y.Coordinated?y.Weight:y.Desired).CompareTo(x.Coordinated?x.Weight:x.Desired);
                return order!=0?order:a.CompareTo(b);
            });
            foreach(int i in adaptive)
            {
                requests[i].Target=1;
                if(--available==0)return;
            }

            // A floor is a preference, never permission to overspend. First fund
            // minimum service, then divide the remaining slots up to each ceiling.
            for(int pass=0;pass<2;pass++)
            {
                while(available>0)
                {
                    int best=-1;
                    float score=-1;
                    foreach(int i in adaptive)
                    {
                        ref Request r=ref requests[i];
                        int limit=pass==0?math.min(r.Desired,math.max(1,r.Floor)):r.Desired;
                        if(r.Target>=limit)continue;
                        float weight=r.Coordinated?r.Weight:r.Desired;
                        float gain=weight/(r.Target+1f);
                        if(gain>score){best=i;score=gain;}
                    }
                    if(best<0)break;
                    requests[best].Target++;
                    available--;
                }
            }
        }
    }
}
