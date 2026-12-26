using Game.Modding;
using Game.Settings;
using Unity.Mathematics;

namespace DemandBusLines
{
    /// <summary>
    /// Planner tunables, persisted through the game's asset database and surfaced under
    /// Options -> Mod settings. Labels come from Localization.ModLocale at runtime.
    /// </summary>
    [SettingsUIGroupOrder("Actions", "Network", "Demand", "Stops")]
    [SettingsUIShowGroupName("Actions", "Network", "Demand", "Stops")]
    public class PlannerOptions : ModSetting
    {
        public PlannerOptions(IMod mod) : base(mod) { }

        private int _requestedLines;
        [SettingsUIHidden]
        public int RequestedLines
        {
            get => _requestedLines;
            set => _requestedLines = math.max(0, value);
        }

        // ---- demand sampling ----

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float JobWeight { get; set; } = 1f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float SchoolWeight { get; set; } = 0.5f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 100, step = 5)]
        public int ObservedShare { get; set; } = 80;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float ObservedWorkWeight { get; set; } = 1f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float ObservedSchoolWeight { get; set; } = 1f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float ObservedShoppingWeight { get; set; } = 1f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float ObservedLeisureWeight { get; set; } = 1f;

        [SettingsUISection("Demand"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        [SettingsUIHidden]
        public float ObservedHomeWeight { get; set; } = 1f;

        [SettingsUISection("Network"), SettingsUISlider(min = 0, max = 100, step = 5)]
        [SettingsUIHidden]
        public int CoverageTarget { get; set; } = 50;

        [SettingsUISection("Network")]
        public bool ShowTransferForecast { get; set; }

        [SettingsUISection("Network"), SettingsUIHidden]
        public bool UseRoadNames { get; set; } = true;

        // ---- stop placement ----

        [SettingsUISection("Stops"), SettingsUISlider(min = 0.5f, max = 12, step = 0.25f)]
        [SettingsUIHidden]
        public float StopSpacingBlocks { get; set; } = 2f;

        [SettingsUISection("Stops"), SettingsUISlider(min = 0, max = 4, step = 0.25f)]
        public float SpacingSpread { get; set; } = 1.5f;

        [SettingsUIHidden]
        public float MinSpacingFactor { get; set; } = 0.6f;

        [SettingsUIHidden]
        public float MaxSpacingFactor { get; set; } = 4f;

        [SettingsUIHidden]
        public float DeadSpanThreshold { get; set; } = 0.02f;

        [SettingsUISection("Stops"), SettingsUISlider(min = 0.5f, max = 12, step = 0.25f)]
        [SettingsUIHidden]
        public float StopReachBlocks { get; set; } = 4f;

        [SettingsUISection("Stops"), SettingsUISlider(min = 0, max = 1.5f, step = 0.05f)]
        [SettingsUIHidden]
        public float TransferSnapBlocks { get; set; } = 0.3f;

        [SettingsUISection("Stops"), SettingsUISlider(min = 0.25f, max = 6, step = 0.25f)]
        [SettingsUIHidden]
        public float TransferWalkBlocks { get; set; } = 1f;

        // Automatic values preserve existing per-city and global preferences. The old
        // properties above are still deserialized, so each setting can migrate independently.
        [SettingsUISection("Stops"), SettingsUISlider(min = 0, max = 12000, step = 1)]
        public float StopSpacingMeters { get; set; }

        [SettingsUISection("Stops"), SettingsUISlider(min = 0, max = 12000, step = 1)]
        public float StopReachMeters { get; set; }

        [SettingsUISection("Stops"), SettingsUISlider(min = 0, max = 6000, step = 1)]
        public float TransferWalkMeters { get; set; }

        [SettingsUISection("Stops"), SettingsUISlider(min = -1, max = 1500, step = 1)]
        public float TransferSnapMeters { get; set; } = -1f;

        // ---- network design ----

        private int _minStopsPerLine = 5;
        private int _maxStopsPerLine = 20;
        [SettingsUISection("Network"), SettingsUISlider(min = 3, max = 20, step = 1)]
        [SettingsUIHidden]
        public int MinStopsPerLine
        {
            get => _minStopsPerLine;
            set
            {
                _minStopsPerLine = math.clamp(value, 3, 20);
                _maxStopsPerLine = math.max(_maxStopsPerLine, _minStopsPerLine);
            }
        }

        [SettingsUISection("Network"), SettingsUISlider(min = 6, max = 64, step = 1)]
        [SettingsUIHidden]
        public int MaxStopsPerLine
        {
            get => _maxStopsPerLine;
            set
            {
                _maxStopsPerLine = math.clamp(value, 6, 64);
                _minStopsPerLine = math.min(_minStopsPerLine, _maxStopsPerLine);
            }
        }

        [SettingsUIHidden]
        public float BackboneFlowShare { get; set; } = 0.02f;

        [SettingsUISection("Network"), SettingsUISlider(min = 1, max = 64, step = 1)]
        [SettingsUIHidden]
        public int MaxBackboneLines { get; set; } = 24;

        [SettingsUISection("Network")]
        [SettingsUIHidden]
        public bool BuildFeederLines { get; set; } = true;

        [SettingsUISection("Network"), SettingsUISlider(min = 0, max = 64, step = 1)]
        [SettingsUIHidden]
        public int MaxFeederLines { get; set; } = 24;

        [SettingsUISection("Network"), SettingsUISlider(min = 0, max = 24, step = 1)]
        [SettingsUIHidden]
        public int MaxExpressLines { get; set; } = 4;

        [SettingsUISection("Network")]
        public bool ConnectTransitHubs { get; set; } = true;

        [SettingsUISection("Network"), SettingsUISlider(min = 1.1f, max = 4, step = 0.1f)]
        [SettingsUIHidden]
        public float MaxDetourRatio { get; set; } = 1.7f;

        [SettingsUISection("Network"), SettingsUISlider(min = 0.1f, max = 1, step = 0.05f)]
        [SettingsUIHidden]
        public float MaxRouteOverlap { get; set; } = 0.65f;

        [SettingsUIHidden]
        public float FeederDemandThreshold { get; set; } = 0.01f;

        // Read-only so a settings file written by an older version cannot pin the old value.
        [SettingsUIHidden]
        public int FeederMinStops => 6;

        [SettingsUIHidden]
        public float FeederCollectShare { get; set; } = 0.4f;

        // ---- capacity ----

        [SettingsUIHidden]
        public bool TimeOfDayFleet { get; set; } = true;

        [SettingsUIHidden]
        public int TicketPrice { get; set; } = 8;

        // ---- closed-loop feedback ----

        // Retained for older option files. Dispatch now uses the city or line mode.
        [SettingsUIHidden]
        public bool EnableFeedback { get; set; } = true;

        [SettingsUIHidden]
        public float TargetWaitFactor { get; set; } = 0.5f;

        /// <summary>
        /// Stop spacing factor at a world position: dense demand shortens spacing, empty land
        /// lengthens it. Clamped so neither extreme produces unusable stop density.
        /// </summary>
        public float SpacingFactor(float demandWeight)
        {
            // Zero is the player's uniform spacing preset, including dense streets.
            if (SpacingSpread <= 0f) return 1f;
            float factor = math.lerp(1f + math.max(0f, SpacingSpread), math.max(0.1f, MinSpacingFactor), math.saturate(demandWeight));
            return math.clamp(factor, 0.25f, math.max(0.5f, MaxSpacingFactor));
        }

        internal PlannerOptions Snapshot() => (PlannerOptions)MemberwiseClone();

        public override void SetDefaults()
        {
            JobWeight = 1f;
            SchoolWeight = 0.5f;
            ObservedShare = 80;
            ObservedWorkWeight = 1f;
            ObservedSchoolWeight = 1f;
            ObservedShoppingWeight = 1f;
            ObservedLeisureWeight = 1f;
            ObservedHomeWeight = 1f;
            CoverageTarget = 50;
            ShowTransferForecast = false;
            UseRoadNames = true;
            TransferWalkBlocks = 1f;
            StopSpacingBlocks = 2f;
            SpacingSpread = 1.5f;
            MinSpacingFactor = 0.6f;
            MaxSpacingFactor = 4f;
            DeadSpanThreshold = 0.02f;
            MinStopsPerLine = 5;
            MaxStopsPerLine = 20;
            BackboneFlowShare = 0.02f;
            BuildFeederLines = true;
            MaxBackboneLines = 24;
            MaxFeederLines = 24;
            MaxExpressLines = 4;
            ConnectTransitHubs = true;
            MaxDetourRatio = 1.7f;
            MaxRouteOverlap = 0.65f;
            FeederDemandThreshold = 0.01f;
            FeederCollectShare = 0.4f;
            StopReachBlocks = 4f;
            TransferSnapBlocks = 0.3f;
            StopSpacingMeters = StopReachMeters = TransferWalkMeters = 0f;
            TransferSnapMeters = -1f;
            TicketPrice = 8;
            RequestedLines = 0;
            TimeOfDayFleet = true;
            EnableFeedback = true;
            TargetWaitFactor = 0.5f;
        }
    }
}
