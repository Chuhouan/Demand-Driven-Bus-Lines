using Colossal.IO.AssetDatabase;
using Colossal.Logging;
using Game;
using Game.Modding;
using Game.SceneFlow;
using DemandBusLines.Demand;
using DemandBusLines.Evaluation;
using DemandBusLines.Planning;
using Unity.Entities;

namespace DemandBusLines
{
    public class ModEntry : IMod
    {
        public static ILog Log = LogManager.GetLogger("DemandBusLines").SetShowsErrorsInUI(false);
        public static PlannerOptions Options { get; private set; }
        public static PlannerSystem Planner { get; private set; }

        public void OnLoad(UpdateSystem updateSystem)
        {
            Log.Info(nameof(OnLoad));

            Options = new PlannerOptions(this);
            Options.RegisterInOptionsUI();
            Localization.ModLocale.Register(Options);
            AssetDatabase.global.LoadSettings(nameof(DemandBusLines), Options, new PlannerOptions(this));

            updateSystem.UpdateAt<DemandSampler>(SystemUpdatePhase.GameSimulation);
            updateSystem.UpdateAt<RidershipMonitor>(SystemUpdatePhase.GameSimulation);
            updateSystem.UpdateAt<LineVerifier>(SystemUpdatePhase.GameSimulation);
            updateSystem.UpdateBefore<PlannerSystem, Game.Tools.GenerateObjectsSystem>(SystemUpdatePhase.Modification1);
            updateSystem.UpdateAfter<Writing.RouteNamingSystem, AllowBarrier<Game.EndFrameBarrier>>(SystemUpdatePhase.MainLoop);
            updateSystem.UpdateAt<UI.PlannerPanelSystem>(SystemUpdatePhase.UIUpdate);
            Planner = updateSystem.World.GetOrCreateSystemManaged<PlannerSystem>();

            Log.Info($"Demand Bus Lines {typeof(ModEntry).Assembly.GetName().Version} loaded.");
        }

        public void OnDispose()
        {
            Log.Info(nameof(OnDispose));
            if (Options != null)
            {
                Localization.ModLocale.Unregister();
                Options.UnregisterInOptionsUI();
                Options = null;
            }
            UI.ModelArtwork.ClearHosts();
            Planner = null;
        }
    }
}
