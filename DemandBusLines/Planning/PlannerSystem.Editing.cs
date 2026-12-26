using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using DemandBusLines.Localization;
using DemandBusLines.Network;
using Game.Common;
using Game.SceneFlow;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Unity.Collections;
using Unity.Entities;
using Unity.Mathematics;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private readonly Dictionary<int, PlannedLine> _originalPlans = new Dictionary<int, PlannedLine>();
        private int[] _editOrder;
        private int _editId;
        private string _notice = "";
        internal string NoticeKey { get; private set; }
        internal string Notice
        {
            get => _notice;
            private set { _notice = value; NoticeKey = null; }
        }

        internal void NotifyAction(string key)
        {
            Notice = "";
            NoticeKey = key;
            ModEntry.Log.Info($"Blocked planner action: {key}.");
        }
        private bool _panelOpen;
        internal bool PanelOpen
        {
            get => _panelOpen;
            set
            {
                _panelOpen = value;
                // Keep recommendations private to additions when opening the panel.
                if (!value || !_backgroundPreview || _applyPreview || !_automaticPlan) return;
                if (_automaticPlan && _stage == Stage.PreviewCommit)
                {
                    _manualPreviewIds = null;
                    _stopModels = null;
                    StopSizing();
                    FinishPreview(PlannerStatus.PreviewReady);
                }
                _automaticPlan = false;
                _lastCorridor = default;
                _autoCandidates.Clear();
                _autoTrial = -1;
                Notice = "";
            }
        }
        internal void Notify(string zh, string en, params object[] values)
        {
            string locale = GameManager.instance.localizationManager.activeLocaleId;
            string message = ModLocaleMessages.Translate(locale, zh, en);
            Notice = values.Length == 0 ? message : string.Format(message, values);
            ModEntry.Log.Info(values.Length == 0 ? en : string.Format(en, values));
        }

        internal void EditPreview(int token, int id, int[] indices)
        {
            if (IsBusy || !_previewMode || _previewStale || _previewScenario?.Token != token ||
                !_previewIds.Contains(id) || indices == null || PendingSwap) return;
            PlannedLine line = _allLines[id];
            if (indices.Length == 0 && !_originalPlans.ContainsKey(id)) return;
            if (indices.Length != 0 && !StopOrderRules.Valid(indices, line.StopCount, line.FixedHub != Entity.Null))
            {
                Notify("站序无效。普通线路至少保留三个不同站点，枢纽专线至少保留两个不同站点，并把固定枢纽放在首站。",
                    "Keep at least three distinct stops. A shuttle needs two distinct stops, with the fixed hub first.");
                return;
            }
            _editId = id;
            _editOrder = indices;
            _stage = Stage.Edit;
            Status = PlannerStatus.PreparingPreview;
            _backgroundPreview = false;
            _automaticPlan = false;
        }

        private void ApplyStopEdit()
        {
            int id = _editId;
            var old = _allLines[id];
            bool restore = _editOrder.Length == 0;
            PlannedLine next = restore ? _originalPlans[id] : old;
            int n = restore ? next.StopCount : _editOrder.Length;
            var stops = new RoadsideStop[n];
            for (int i = 0; i < n; i++)
                stops[i] = _allStops[next.FirstStop + (restore ? i : _editOrder[i])];
            var lengths = new float[n];
            float duration = 0f, span = 0f;
            using var path = new NativeList<int>(256, Allocator.Temp);
            for (int i = 0; i < n; i++)
            {
                var stop = stops[i];
                if (!EntityManager.HasComponent<Game.Net.Road>(stop.Road) ||
                    EntityManager.HasComponent<Deleted>(stop.Road) ||
                    !_search.DriveBetweenStops(_graph, stop, stops[(i + 1) % n], path,
                        out lengths[i], out float time) || lengths[i] <= 0)
                {
                    Notify("第 {0} 站到第 {1} 站无法通行，已保留修改前的预览。",
                        "Cannot route from stop {0} to {1}. The previous draft was kept.", i + 1, (i + 1) % n + 1);
                    FinishPreview(PlannerStatus.PreviewReady);
                    return;
                }
                duration += time;
                for (int j = 0; j < i; j++) span = math.max(span, math.distance(stop.Position, stops[j].Position));
            }
            if (restore) _originalPlans.Remove(id);
            else
            {
                if (!_originalPlans.ContainsKey(id)) _originalPlans.Add(id, old);
                next.FirstStop = _allStops.Length;
                foreach (var stop in stops) _allStops.Add(stop);
            }
            next.StopCount = n;
            next.RunningDuration = duration;
            next.CycleMeters = lengths.Sum();
            next.Span = span;
            _allLines[id] = next;
            int measure = _previewMeasures.FindIndex(m => m.Index == id);
            _previewMeasures[measure] = (id, lengths);
            _previewScenarios.Clear();
            StopSizing();
            _mapRoutes.Remove(id);
            PreviewMapJson = BuildPreviewMap();
            _stage = Stage.PreviewEvaluate;
            Notify(restore ? "已恢复原始站序。" : "已更新站序，正在重新计算覆盖。",
                restore ? "Original stop order restored." : "Stop order updated. Recalculating coverage.");
        }

        private float[][] DemandLayer(bool destinations)
        {
            var points = new Dictionary<Entity,(float3 Position,float Weight)>();
            foreach (var pair in _sampler.Od.Pairs)
            {
                float value = destinations ? pair.ObservedDay + pair.ObservedNight : pair.Day + pair.Night;
                if (value <= 0f) continue;
                var point = destinations ? pair.Destination : pair.Origin;
                points.TryGetValue(point.Building, out var old);
                points[point.Building] = (point.Position, old.Weight + value);
            }
            return points.Values.Select(item => new[] { math.round(item.Position.x), math.round(item.Position.z),
                item.Weight }).ToArray();
        }
    }
}
