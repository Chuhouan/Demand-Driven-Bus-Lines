namespace Game.Settings
{
    class SettingsUISliderAttribute : Attribute
    {
        public float min, max;
    }
}

namespace Unity.Mathematics
{
    #pragma warning disable CS8981
    partial class math
    {
        public static bool isfinite(float v) => float.IsFinite(v);
        public static float round(float v) => MathF.Round(v);
        public static float clamp(float v, float min, float max) => Math.Clamp(v, min, max);
    }
}

namespace DemandBusLines
{
    public class PlannerOptions
    {
        [Game.Settings.SettingsUISlider(min = 0, max = 100)]
        public int ObservedShare { get; set; } = 80;
        [Game.Settings.SettingsUISlider(min = 1, max = 4)]
        public float MaxDetourRatio { get; set; } = 1.7f;
        public bool ShowTransferForecast { get; set; }
        public bool UseRoadNames { get; set; } = true;
        [Game.Settings.SettingsUISlider(min = 0.5f, max = 12)]
        public float StopSpacingBlocks { get; set; } = 2f;
        [Game.Settings.SettingsUISlider(min = 0.5f, max = 12)]
        public float StopReachBlocks { get; set; } = 4f;
        [Game.Settings.SettingsUISlider(min = 0.25f, max = 6)]
        public float TransferWalkBlocks { get; set; } = 1f;
        [Game.Settings.SettingsUISlider(min = 0, max = 1.5f)]
        public float TransferSnapBlocks { get; set; } = 0.3f;
        [Game.Settings.SettingsUISlider(min = 0, max = 12000)]
        public float StopSpacingMeters { get; set; }
        [Game.Settings.SettingsUISlider(min = 0, max = 12000)]
        public float StopReachMeters { get; set; }
        [Game.Settings.SettingsUISlider(min = 0, max = 6000)]
        public float TransferWalkMeters { get; set; }
        [Game.Settings.SettingsUISlider(min = -1, max = 1500)]
        public float TransferSnapMeters { get; set; } = -1f;
        internal PlannerOptions Snapshot() => (PlannerOptions)MemberwiseClone();
    }
}

namespace DemandBusLines.Network
{
    public class RoadGraph
    {
        public float BlockLength { get; set; }
    }
}

namespace DemandBusLines.UI
{
    static class PlannerPanelSystem
    {
        internal static readonly System.Reflection.PropertyInfo[] Options = typeof(PlannerOptions).GetProperties().Where(p => !p.Name.EndsWith("Blocks")).ToArray();
    }
}

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private (Unity.Entities.Entity, Unity.Entities.Entity) _lastCorridor;
        private void InvalidatePreview() { }

        private static void CheckPreferences()
        {
            var city = new PlannerSystem();
            city._lastCorridor = (new(8), new(10));
            city.ApplyCityPreferences(new PlannerOptions { ObservedShare = 43, MaxDetourRatio = 2.25f, ShowTransferForecast = true, UseRoadNames = false, StopReachMeters = 437f, TransferSnapMeters = 0f });
            if (city._lastCorridor != default || ModEntry.Options.ObservedShare != 80)
                throw new Exception("city setting leaked globally or left stale auto-expansion");
            var buffer = new Buffer();
            city.Serialize(buffer);
            var restored = new PlannerSystem();
            Array.Reverse(UI.PlannerPanelSystem.Options);
            restored.Deserialize(buffer);
            buffer.Done();
            if (restored.CityPreferences.ObservedShare != 43 || !restored.CityPreferences.ShowTransferForecast || restored.CityPreferences.UseRoadNames ||
                restored.CityPreferences.MaxDetourRatio != 2.25f ||
                restored.CityPreferences.StopReachMeters != 437f || restored.CityPreferences.TransferSnapMeters != 0f) throw new Exception("city settings failed to round trip");
            var fixedScale = NetworkScale.Measure(137f, restored.CityPreferences);
            if (fixedScale.Reach != 437f || fixedScale.TransferSnap != 0f || fixedScale.StopSpacing != 274f)
                throw new Exception("fixed metres must override only the settings the player changed");

            buffer.Write(7);
            buffer.Write(OptionId("StopSpacingBlocks")); buffer.Write(3f);
            buffer.Write(OptionId("StopReachBlocks")); buffer.Write(5.5f);
            buffer.Write(OptionId("TransferWalkBlocks")); buffer.Write(0.5f);
            buffer.Write(OptionId("TransferSnapBlocks")); buffer.Write(0f);
            buffer.Write(OptionId("oldOption")); buffer.Write(40f);
            buffer.Write(OptionId("MaxDetourRatio")); buffer.Write(float.NaN);
            buffer.Write(OptionId("ObservedShare")); buffer.Write(101f);
            restored.LoadCityPreferences(buffer);
            buffer.Done();
            if (restored.CityPreferences.MaxDetourRatio != 1.7f || restored.CityPreferences.ObservedShare != 100)
                throw new Exception("legacy option migration or normalization");
            var migrated = NetworkScale.Measure(120f, restored.CityPreferences);
            if (migrated.StopSpacing != 360f || migrated.Reach != 660f ||
                migrated.TransferWalk != 60f || migrated.TransferSnap != 0f)
                throw new Exception("old saves must preserve their effective distance and disabled sharing");

            restored.SetDefaults(new());
            if (!ReferenceEquals(restored.CityPreferences, ModEntry.Options))
                throw new Exception("city overrides leaked to another game");
            Console.WriteLine("PASS city preferences, option reordering, unknown keys, invalid values and reset");
        }
    }
}
