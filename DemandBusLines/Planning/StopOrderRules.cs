using System.Collections.Generic;
namespace DemandBusLines.Planning
{
    internal static class StopOrderRules
    {
        internal static bool Valid(int[] order, int previousCount, bool fixedHub)
        {
            if (order == null || order.Length < (fixedHub ? 2 : 3) || order.Length > previousCount ||
                (fixedHub && order[0] != 0)) return false;
            var used = new HashSet<int>();
            foreach (int index in order)
                if (index < 0 || index >= previousCount || !used.Add(index)) return false;
            return true;
        }
    }
}
