using System.Collections.Generic;
using Colossal.Localization;
using Game.Modding;
using Game.SceneFlow;

namespace DemandBusLines.Localization
{
    /// <summary>
    /// Injects the options-page text at runtime through <see cref="MemorySource"/>, so the mod
    /// needs no locale asset pipeline. Keys come from ModSetting's own helpers, which are the
    /// same ids the settings UI looks up.
    /// </summary>
    internal static class ModLocale
    {
        private static readonly List<KeyValuePair<string, MemorySource>> _sources =
            new List<KeyValuePair<string, MemorySource>>();

        public static void Register(ModSetting setting)
        {
            LocalizationManager manager = GameManager.instance?.localizationManager;
            if (manager == null)
            {
                return;
            }

            var chinese = new Dictionary<string, string>();
            var english = new Dictionary<string, string>();
            Fill(setting, chinese, english);

            Add(manager, "zh-HANS", chinese);
            Add(manager, "zh-HANT", ModLocaleHant.Translate(chinese));
            Add(manager, "en-US", english);
            foreach (string locale in new[] { "de-DE", "ru-RU", "ko-KR", "ja-JP", "pt-BR" })
                Add(manager, locale, ModLocaleTranslations.Translate(locale, english));
        }

        public static void Unregister()
        {
            LocalizationManager manager = GameManager.instance?.localizationManager;
            if (manager != null)
            {
                foreach (KeyValuePair<string, MemorySource> entry in _sources)
                {
                    manager.RemoveSource(entry.Key, entry.Value);
                }
            }
            _sources.Clear();
        }

        private static void Add(LocalizationManager manager, string localeId, Dictionary<string, string> entries)
        {
            var source = new MemorySource(entries);
            manager.AddSource(localeId, source);
            _sources.Add(new KeyValuePair<string, MemorySource>(localeId, source));
        }

        private static void Fill(ModSetting setting, Dictionary<string, string> zh, Dictionary<string, string> en)
        {
            Put(zh, en, setting.GetSettingsLocaleID(), "需求公交线网", "Demand-Driven Bus Lines");

            Group(setting, zh, en, "Actions", "操作", "Actions");
            Group(setting, zh, en, "Demand", "出行需求", "Demand");
            Group(setting, zh, en, "Stops", "站点布设", "Stops");
            Group(setting, zh, en, "Network", "线网结构", "Network");
            Group(setting, zh, en, "Capacity", "运力", "Capacity");
            Group(setting, zh, en, "Feedback", "客流反馈", "Feedback");

            Option(setting, zh, en, nameof(PlannerOptions.JobWeight),
                "岗位权重", "Job weight",
                "按居民住址和工作地点推算上下班。想让规划更重视通勤就调高；填 0 只保留实际采到的上班出行。",
                "Estimates commutes from homes and workplaces. Raise to prioritize them, or set zero to rely on observed work trips.");

            Option(setting, zh, en, nameof(PlannerOptions.SchoolWeight),
                "学校权重", "School weight",
                "按学生住址和学校推算上下学。学校周围缺公交时可以调高；填 0 只保留实际采到的上学出行。",
                "Estimates school trips from homes and school assignments. Raise to prioritize school service, or set zero to rely on observed school trips.");

            Option(setting, zh, en, nameof(PlannerOptions.ObservedShare),
                "实测需求比重（%）", "Observed demand share (%)",
                "调高就更看重游戏里已采到的出行，调低就更依赖住家、工作地和学校的估算。刚读档时，样本少，通勤估算会补位。",
                "Higher values prioritize sampled trips. Lower values rely more on estimated commutes. Estimates fill gaps when a save has just loaded.");
            Option(setting, zh, en, nameof(PlannerOptions.ObservedWorkWeight),
                "实测上班出行权重", "Observed work trip weight", "1 为原权重，0 从规划中排除这类实测出行。",
                "1 preserves the original weight. 0 excludes this observed trip purpose from planning.");
            Option(setting, zh, en, nameof(PlannerOptions.ObservedSchoolWeight),
                "实测上学出行权重", "Observed school trip weight", "调高会优先服务已采到的上学出行。0 从规划中排除。",
                "Raise to prioritize sampled school trips. 0 excludes them from planning.");
            Option(setting, zh, en, nameof(PlannerOptions.ObservedShoppingWeight),
                "实测购物出行权重", "Observed shopping trip weight", "调高会优先服务已采到的购物出行。0 从规划中排除。",
                "Raise to prioritize sampled shopping trips. 0 excludes them from planning.");
            Option(setting, zh, en, nameof(PlannerOptions.ObservedLeisureWeight),
                "实测休闲与观光权重", "Observed leisure and sightseeing weight", "包括休闲、观光和游览景点。0 从规划中排除。",
                "Includes leisure, sightseeing and attraction visits. 0 excludes them from planning.");
            Option(setting, zh, en, nameof(PlannerOptions.ObservedHomeWeight),
                "实测回家出行权重", "Observed trips home weight", "调高会优先服务已采到的回家出行。0 从规划中排除。",
                "Raise to prioritize sampled trips home. 0 excludes them from planning.");
            Option(setting, zh, en, nameof(PlannerOptions.CoverageTarget),
                "自动模式覆盖目标（%）", "Automatic coverage target (%)",
                "只约束自动模式。设 50%，就要求每 100 趟采集到的出行里至少 50 趟有公交可搭，综合需求和主要片区也要达标。填 0 取消百分比门槛，行车审核照常。",
                "Automatic mode only. A 50% target requires serving 50 of every 100 recorded trips, and meeting the target for weighted demand and major road areas. Zero removes the percentage threshold but keeps native route verification.");
            Option(setting, zh, en, nameof(PlannerOptions.DirectOnly),
                "只计算直达出行", "Count only direct journeys",
                "开启后，选线和覆盖统计只计一车直达。关闭后也计一次公交换乘。",
                "When enabled, route selection and coverage count only direct trips. Otherwise one bus transfer is allowed.");
            Option(setting, zh, en, nameof(PlannerOptions.TransferWalkMeters),
                "换乘步行上限（米）", "Transfer walking limit (m)",
                "沿可步行路网计算，同时受到站步行上限限制。0 为按本城路网自动估算。",
                "Follows pedestrian paths and is capped by the walking limit to stops. Set 0 to use an automatic distance.");

            Option(setting, zh, en, nameof(PlannerOptions.StopSpacingMeters),
                "基准站距（米）", "Base stop spacing (m)",
                "客流密集处可加密、低需求路段可拉开。0 为按本城路网自动估算。",
                "Stops can be closer on busy streets and farther apart where demand is low. Set 0 to use automatic spacing.");

            Option(setting, zh, en, nameof(PlannerOptions.SpacingSpread),
                "站距拉伸幅度", "Spacing spread",
                "零需求区域额外拉大的倍数，0 表示全网等距设站。",
                "Extra spacing applied in zero-demand land. 0 gives uniform spacing everywhere.");

            Option(setting, zh, en, nameof(PlannerOptions.StopReachMeters),
                "到站步行上限（米）", "Walking limit to stops (m)",
                "用于估算上车前和下车后的步行距离。0 为按本城路网自动估算。",
                "Applies to walks before boarding and after alighting. Set 0 to use an automatic distance.");

            Option(setting, zh, en, nameof(PlannerOptions.TransferSnapMeters),
                "换乘站台共用距离（米）", "Shared stop range (m)",
                "同向站台在该距离内可尝试共用。0 关闭共用，-1 为按本城路网自动估算。",
                "Same-direction stops within this distance can share a location. Set 0 to disable sharing or -1 for an automatic distance.");

            Option(setting, zh, en, nameof(PlannerOptions.MinStopsPerLine),
                "单线最少站点", "Minimum stops per line",
                "低于此站点数的走廊不会成线。站点数按整条环线计，含往返两侧。",
                "Corridors with fewer stops than this are not turned into lines. Counts the whole loop, both directions.");

            Option(setting, zh, en, nameof(PlannerOptions.MaxStopsPerLine),
                "单线最多站点", "Maximum stops per line",
                "限制整条线路的停靠次数，含往返两侧。",
                "Limits stop calls on the whole route, including both directions.");

            Option(setting, zh, en, nameof(PlannerOptions.MaxBackboneLines),
                "每批干线数", "Trunks per batch",
                "首批优先选择的干线数，也决定继续搜索的批次大小。",
                "Initial trunk target. This also controls the size of additional searches.");

            Option(setting, zh, en, nameof(PlannerOptions.BuildFeederLines),
                "生成支线", "Build feeder lines",
                "把干线覆盖不到的社区收集起来，接到最近的干线站点。",
                "Collect neighbourhoods the backbone misses and bring them to a trunk stop.");

            Option(setting, zh, en, nameof(PlannerOptions.MaxFeederLines),
                "每批支线数", "Feeders per batch",
                "每一批次最多补充的支线数，设为 0 关闭支线。",
                "Additional feeders per batch. Zero disables them.");

            Option(setting, zh, en, nameof(PlannerOptions.MaxExpressLines),
                "每批快线数", "Express routes per batch", "在繁忙干线中比较少停站的方案。设为 0 可关闭快线。",
                "Consider limited-stop variants of busy trunk routes. Set to zero to disable express service.");
            Option(setting, zh, en, nameof(PlannerOptions.ConnectTransitHubs),
                "接驳其他交通枢纽", "Connect other transit modes", "在轨道、渡轮等客运站点附近安排公交换乘。",
                "Use roadside stops near stations for rail, ferries, and other passenger modes.");
            Option(setting, zh, en, nameof(PlannerOptions.MaxDetourRatio),
                "最大绕行倍数", "Maximum detour ratio", "例如最短车程为 1 公里，1.7 倍允许公交最多绕到约 1.7 公里。数值越小，允许绕行越少。",
                "For a shortest drive of 1 km, 1.7 allows about 1.7 km by bus. Lower values favor direct paths.");
            Option(setting, zh, en, nameof(PlannerOptions.MaxRouteOverlap),
                "线路重叠上限", "Route overlap limit", "限制两条线路共用道路长度占较短线路的比例。快线可与普通干线并行。",
                "Limit shared street length as a fraction of the shorter route. Limited-stop and local trunk services can run in parallel.");

            Option(setting, zh, en, nameof(PlannerOptions.RequestedLines),
                "生成线路数", "Routes to generate",
                "0 按需求自动决定。填写具体数量时，优先生成补足最多出行需求且通过游戏寻路审核的线路。",
                "0 selects routes automatically. Enter a number to prioritize verified routes with the greatest added journey coverage.");

            Option(setting, zh, en, nameof(PlannerOptions.TimeOfDayFleet),
                "按昼夜需求配车", "Day and night fleet", "按市民工作班次和上下学时间分别分配昼夜车辆，两时段都受运力上限约束。",
                "Assign day and night vehicles from work shifts and school times, respecting the fleet limit in both periods.");

            Option(setting, zh, en, nameof(PlannerOptions.TicketPrice),
                "票价", "Ticket price",
                "生成线路的默认票价。",
                "Default ticket price on generated lines.");

            Option(setting, zh, en, nameof(PlannerOptions.EnableFeedback),
                "按实际客流调整发车", "Adjust service from ridership",
                "按当前排队人数和等候时长，在可用运力内为拥挤线路调整配车。",
                "Use current queues and waiting times to assign available buses to busy lines.");

            Option(setting, zh, en, nameof(PlannerOptions.TargetWaitFactor),
                "目标候车比例", "Target wait factor",
                "反馈调节希望达到的平均候车时间，按游戏默认发车间隔的比例计。0.5 表示希望候车不超过半个发车间隔。",
                "Average stop wait the feedback loop aims for, as a fraction of the game's default departure interval. 0.5 means waiting no longer than half a headway.");
        }

        private static void Group(ModSetting setting, Dictionary<string, string> zh, Dictionary<string, string> en,
            string group, string chinese, string english)
        {
            Put(zh, en, setting.GetOptionGroupLocaleID(group), chinese, english);
        }

        private static void Option(ModSetting setting, Dictionary<string, string> zh, Dictionary<string, string> en,
            string option, string labelZh, string labelEn, string descZh, string descEn)
        {
            Put(zh, en, setting.GetOptionLabelLocaleID(option), labelZh, labelEn);
            Put(zh, en, setting.GetOptionDescLocaleID(option), descZh, descEn);
        }

        private static void Put(Dictionary<string, string> zh, Dictionary<string, string> en,
            string key, string chinese, string english)
        {
            zh[key] = chinese;
            en[key] = english;
        }
    }
}
