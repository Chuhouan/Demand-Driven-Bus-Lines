using System;
using DemandBusLines.Network;
using DemandBusLines.Planning;
using Unity.Collections;

namespace DemandBusLines.Writing
{
    internal static class StopCallIndex
    {
        public static T[][] Bind<T>(NativeArray<PlannedLine> selected, NativeArray<RoadsideStop> candidates,
            Func<RoadsideStop, T> bind)
        {
            var routes = new T[selected.Length][];
            for (int i = 0; i < routes.Length; i++)
            {
                PlannedLine line = selected[i];
                var calls = new T[line.StopCount];
                for (int j = 0; j < calls.Length; j++)
                    calls[j] = bind(candidates[line.FirstStop + j]);
                routes[i] = calls;
            }
            return routes;
        }
    }
}
