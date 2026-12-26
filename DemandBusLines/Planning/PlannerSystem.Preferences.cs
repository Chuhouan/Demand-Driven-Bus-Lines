using System;
using System.Reflection;
using Colossal.Serialization.Entities;
using Game.Settings;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        // No overrides means the latest game-wide settings still apply.
        private PlannerOptions _cityOptions;
        internal PlannerOptions CityPreferences => _cityOptions ?? ModEntry.Options;
        internal float PreferenceRoadScale { get; private set; }

        private void ResetCityPreferences()
        {
            _cityOptions = null;
            PreferenceRoadScale = 0f;
        }

        private static readonly PropertyInfo[] LegacyDistanceOptions =
        {
            typeof(PlannerOptions).GetProperty(nameof(PlannerOptions.StopSpacingBlocks)),
            typeof(PlannerOptions).GetProperty(nameof(PlannerOptions.StopReachBlocks)),
            typeof(PlannerOptions).GetProperty(nameof(PlannerOptions.TransferWalkBlocks)),
            typeof(PlannerOptions).GetProperty(nameof(PlannerOptions.TransferSnapBlocks))
        };
        internal void ApplyCityPreferences(PlannerOptions draft)
        {
            _cityOptions = draft;
            _lastCorridor = default;
            InvalidatePreview();
            Notify(draft == null ? "本城已恢复游戏选项中的默认设置。" : "本城偏好已更新。重新预览后生效。",
                draft == null ? "Using game-wide preferences." : "City preferences updated. Preview again to apply.");
        }

        // Use stable IDs rather than reflection order. Unknown options can be skipped.
        private static int OptionId(string name)
        {
            unchecked
            {
                int hash = 17;
                foreach (char c in name) hash = hash * 31 + c;
                return hash;
            }
        }

        private void SaveCityPreferences<T>(T writer) where T : IWriter
        {
            var properties = UI.PlannerPanelSystem.Options;
            writer.Write(_cityOptions == null ? 0 : properties.Length + LegacyDistanceOptions.Length);
            if (_cityOptions == null) return;
            foreach (var prop in properties) WritePreference(writer, prop);
            foreach (var prop in LegacyDistanceOptions) WritePreference(writer, prop);
        }

        private void WritePreference<T>(T writer, PropertyInfo prop) where T : IWriter
        {
            writer.Write(OptionId(prop.Name));
            writer.Write(Convert.ToSingle(prop.GetValue(_cityOptions)));
        }

        private void LoadCityPreferences<T>(T reader) where T : IReader
        {
            reader.Read(out int count);
            _cityOptions = count > 0 ? ModEntry.Options.Snapshot() : null;
            for (int i = 0; i < count; i++)
            {
                reader.Read(out int id);
                reader.Read(out float value);
                var prop = Array.Find(UI.PlannerPanelSystem.Options, p => OptionId(p.Name) == id) ??
                    Array.Find(LegacyDistanceOptions, p => OptionId(p.Name) == id);
                if (prop == null || !math.isfinite(value)) continue;
                if (prop.PropertyType == typeof(bool)) prop.SetValue(_cityOptions, value >= 0.5f);
                else
                {
                    var slider = prop.GetCustomAttribute<SettingsUISliderAttribute>();
                    if (slider == null) continue;
                    value = math.clamp(value, slider.min, slider.max);
                    prop.SetValue(_cityOptions, prop.PropertyType == typeof(int) ? (object)(int)math.round(value) : value);
                }
            }
        }
    }
}
