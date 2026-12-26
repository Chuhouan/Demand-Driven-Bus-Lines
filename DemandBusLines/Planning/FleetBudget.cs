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
        // A deliberate per-line limit replaces the default. Manual fleets bypass dispatch.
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

        internal struct Request
        {
            public int Baseline;
            public int Ceiling;
            public float Pressure, Meters;
            public int Target;
            public int LocalPriority, Actual, Seats, Used, Waiting, Previous, Floor, YesterdayPassengers, Quiet, Desired, QueueChecks;
            public bool HasYesterday;
            public float BusiestVehicleLoad;
            public bool Adjustable, Trim, Coordinated;
            public float Weight;
        }

        // First estimate unconstrained service. Reserve fixed assignments before sharing scarce buses.
        internal static void Assign(Request[] requests) => Assign(requests, int.MaxValue, 1);
        internal static void Assign(Request[] requests, int available, int priority)
        {
            int required=0;
            for (int i=0;i<requests.Length;i++)
            {
                ref Request r=ref requests[i];
                if(r.Baseline<=0)continue;
                int goal = r.Baseline;
                if (r.Adjustable)
                {
                    int prior = r.Previous > 0 ? r.Previous : r.Baseline;
                    int level = r.LocalPriority > 0 ? r.LocalPriority - 1 : priority;
                    float occupancy = level == 0 ? 0.8f : level == 2 ? 0.5f : 0.65f;
                    float averageLoad = r.Seats > 0 ? (float)r.Used / r.Seats : 0;
                    int onboardTarget = r.Seats > 0 && r.Actual > 0
                        ? (int)math.ceil(averageLoad * r.Actual / occupancy) : 0;
                    bool quiet = r.Quiet >= 8 && r.Pressure == 0;
                    if (quiet)
                        goal = r.HasYesterday && r.YesterdayPassengers * (float)r.Actual < r.Seats * 0.25f
                            ? r.Floor : math.max(r.Floor, (int)math.ceil(r.Baseline * 0.75f));
                    if (r.Trim && r.Pressure == 0 && r.Waiting == 0)
                        goal = math.max(r.Floor, (r.Baseline + 1) / 2);
                    goal = math.max(goal, onboardTarget);
                    if (r.HasYesterday && r.Seats > 0 && r.Actual > 0)
                    {
                        float seatsPerVehicle = (float)r.Seats / r.Actual;
                        int forecast = (int)math.ceil(r.YesterdayPassengers / (seatsPerVehicle * occupancy));
                        goal = math.max(goal, (int)math.ceil(0.65f * onboardTarget + 0.35f * forecast));
                    }

                    // A queue is a backlog at a particular time and place. Test extra
                    // service in small batches and wait for the buses to arrive.
                    if (r.QueueChecks >= 3 && r.Waiting > 0 && r.Seats > 0 && r.Actual > 0)
                    {
                        bool crowded = averageLoad >= occupancy * 0.85f || r.BusiestVehicleLoad >= 0.9f;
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
                if(r.Coordinated)required+=r.Desired;
                else available-=r.Desired;
            }
            if(required<=available)return;
            // Never zero out an operating line. Report any infeasible minimum to the player.
            int left=available;
            for(int i=0;i<requests.Length;i++)
            {
                ref Request r=ref requests[i];
                if(!r.Coordinated)continue;
                r.Target=math.min(r.Desired,math.max(1,r.Floor));
                left-=r.Target;
            }
            while(left>0)
            {
                int best=-1;
                float score=-1;
                for(int i=0;i<requests.Length;i++)
                {
                    ref Request r=ref requests[i];
                    if(!r.Coordinated||r.Target>=r.Desired)continue;
                    float gain=r.Weight/(r.Target+1f);
                    if(gain>score){best=i;score=gain;}
                }
                if(best<0)break;
                requests[best].Target++;left--;
            }
        }
    }
}
