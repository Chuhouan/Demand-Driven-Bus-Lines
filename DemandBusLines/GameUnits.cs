namespace DemandBusLines
{
    // The simulation clock is not wall-clock time. TimeSystem fixes one in-game day at 262144
    // ticks and counts one tick per simulation frame, so a game minute is 262144/1440 ticks.
    //
    // Routes and pathfinding use a coarser unit on top of that. RouteUtils.CalculateDepartureFrame
    // turns elapsed frames into a headway with /60 and back with *60, and PathfindJobs.CreatePath
    // accumulates length / CarLane.m_SpeedLimit into the very same quantity. So a speed limit is
    // distance per 60 frames, and stop dwell, departure interval, travel time and passenger
    // waiting time are all stored in those units. Nothing here is a real second.
    public static class GameUnits
    {
        public const int TicksPerDay = 262144;
        public const float TicksPerMinute = TicksPerDay / 1440f;
        public const int FramesPerDuration = 60;

        public static float ToMinutes(float duration) => duration * FramesPerDuration / TicksPerMinute;

        public static float ToTicks(float duration) => duration * FramesPerDuration;
    }
}