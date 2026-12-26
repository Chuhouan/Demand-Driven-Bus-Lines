namespace DemandBusLines.Planning
{
    // Timing uses simulation frames, including wraparound. Never treat a restored snapshot
    // or a second scan of the same journey as new evidence for an expansion.
    internal static class AutomationRules
    {
        internal const int RecommendationLimit = 5;

        internal static bool CanPlan(bool suggest, bool expand, bool panelOpen, bool manualDraft,
            uint elapsed, uint day, int observedCount, ulong added, ulong lastAdded) =>
            (suggest || expand) && !panelOpen && !manualDraft && elapsed >= day / 4 &&
            observedCount > 0 && added > lastAdded;

        internal static bool CanRepair(uint age, bool hasAttempt, uint elapsed, uint day, int attempts) =>
            age >= 4096 && (!hasAttempt || elapsed >= day / 8) && attempts < 2;

        internal static bool MatchesTrial(int trial, int count, int selected, bool replace,
            int token, int expectedToken, bool busy) => trial >= 0 && count == 1 &&
            selected == trial && !replace && token == expectedToken && !busy;
    }
}
