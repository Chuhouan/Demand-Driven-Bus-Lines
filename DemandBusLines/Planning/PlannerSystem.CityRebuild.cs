using System;
using System.Collections.Generic;
using System.Linq;
using Colossal.Entities;
using Game.Common;
using Game.Prefabs;
using Game.Routes;
using Unity.Collections;
using Unity.Entities;

namespace DemandBusLines.Planning
{
    public partial class PlannerSystem
    {
        private sealed class CityRebuildScope
        {
            public int Confirmation;
            public int Preview;
            public bool RoadNaming;
            public int[] Selected;
            public HashSet<Entity> Routes;
            public HashSet<Entity> Stops;
            public int UnconfirmedStops;
        }

        private int _cityRebuildSequence;
        private bool _cityRebuildPreview;
        private CityRebuildScope _cityRebuildReview;
        private CityRebuildScope _activeRebuild;
        internal bool CityRebuildPreview => _cityRebuildPreview && _previewMode;
        internal object RebuildReview => _cityRebuildReview == null ? null : new
        {
            token = _cityRebuildReview.Confirmation, preview = _cityRebuildReview.Preview,
            selected = _cityRebuildReview.Selected, routes = _cityRebuildReview.Routes.Count,
            stops = _cityRebuildReview.Stops.Count, roadNaming = _cityRebuildReview.RoadNaming
        };
        internal object RebuildResult { get; private set; }

        internal void BeginCityRebuild(int limit)
        {
            if (limit >= 0 && RequestPreview(limit)) _cityRebuildPreview = true;
        }

        internal void ReviewCityRebuild(int token, int[] selection, bool? roadNaming)
        {
            _cityRebuildReview = null;
            if (IsBusy || PendingSwap || _needsReclaim || !CityRebuildPreview || _previewStale ||
                _previewScenario?.Token != token || selection == null || selection.Length == 0 ||
                selection.Distinct().Count() != selection.Length || selection.Any(id => !_previewIds.Contains(id)) ||
                !HasPreviewNames(selection, roadNaming) || !HasRebuildComparison(token, selection))
            {
                NotifyAction("rebuildReviewBlocked");
                return;
            }
            var routes = ReadCleanupScope("cityBus");
            _cityRebuildReview = new CityRebuildScope
            {
                Confirmation = ++_cityRebuildSequence, Preview = token, Selected = selection,
                RoadNaming = roadNaming ?? _planOptions.UseRoadNames,
                Routes = routes, Stops = ReadRebuildStops(routes)
            };
            RebuildResult = null;
        }

        private HashSet<Entity> ReadRebuildStops(HashSet<Entity> retiring, bool excludeNew = false)
        {
            var stops = ReadCleanupScope("stops");
            stops.RemoveWhere(stop => !EntityManager.TryGetComponent(stop, out PrefabRef prefab) ||
                !EntityManager.TryGetComponent(prefab.m_Prefab, out TransportStopData kind) ||
                kind.m_TransportType != TransportType.Bus || !kind.m_PassengerTransport);
            if (excludeNew) stops.ExceptWith(_stopWriter.ConfirmedStops.Keys);
            using var routes = _allTransportQuery.ToEntityArray(Allocator.Temp);
            foreach (Entity route in routes)
            {
                if (retiring.Contains(route) || !Live(route) ||
                    !EntityManager.TryGetBuffer(route, true, out DynamicBuffer<RouteWaypoint> waypoints)) continue;
                foreach (var waypoint in waypoints)
                    if (EntityManager.TryGetComponent(waypoint.m_Waypoint, out Connected connection))
                        stops.Remove(connection.m_Connected);
            }
            return stops;
        }

        private bool MatchesRebuildScope(CityRebuildScope scope, string phase, bool afterAudit = false)
        {
            var currentRoutes = ReadCleanupScope("cityBus");
            var currentStops = ReadRebuildStops(scope.Routes, excludeNew: afterAudit);
            var addedRoutes = currentRoutes.Except(scope.Routes).ToArray();
            var missingRoutes = scope.Routes.Except(currentRoutes).ToArray();
            var addedStops = currentStops.Except(scope.Stops).ToArray();
            var unavailableStops = scope.Stops.Except(currentStops).ToArray();
            if (addedRoutes.Length + missingRoutes.Length + addedStops.Length + unavailableStops.Length > 0)
            {
                ModEntry.Log.Info($"Rebuild scope {scope.Confirmation} at {phase}: " +
                    $"addedRoutes=[{string.Join(", ", addedRoutes)}]; missingRoutes=[{string.Join(", ", missingRoutes)}]; " +
                    $"unconfirmedStops=[{string.Join(", ", addedStops)}]; confirmedStopsNoLongerEligible=[{string.Join(", ", unavailableStops)}].");
            }

            if (addedRoutes.Length != 0 || missingRoutes.Length != 0) return false;
            if (!afterAudit) return addedStops.Length == 0 && unavailableStops.Length == 0;

            // Stop cleanup can still use the exact confirmed identities. An unconfirmed
            // sign is outside that set; an ineligible sign will be rechecked at deletion.
            scope.UnconfirmedStops = addedStops.Length;
            return true;
        }

        internal void ConfirmCityRebuild(int confirmation, int token, int[] selection, string[] stops, string[] vehicles, bool? roadNaming)
        {
            var review = _cityRebuildReview;
            if (IsBusy || PendingSwap || !CityRebuildPreview || review == null ||
                review.Confirmation != confirmation || review.Preview != token || _previewScenario?.Token != token ||
                selection == null || !review.Selected.SequenceEqual(selection) ||
                review.RoadNaming != (roadNaming ?? _planOptions.UseRoadNames) ||
                !HasPreviewNames(selection, roadNaming) || !HasRebuildComparison(token, selection))
            {
                NotifyAction("rebuildConfirmBlocked");
                return;
            }
            _cityRebuildReview = null;
            if (!MatchesRebuildScope(review, "confirmation"))
            {
                ReportCityRebuild(review, "rebuildScopeChanged");
                return;
            }

            _activeRebuild = review;
            ApplyPreview(token, selection, stops, vehicleModels: vehicles, roadNaming: review.RoadNaming);
            if (!IsBusy) FailCityRebuild("rebuildStopped");
        }

        private bool HasRebuildComparison(int token, int[] selection) =>
            _selectionWork == null && _sizingImpact != null && _sizingToken == token && _sizingReplace &&
            _sizingIds != null && _sizingIds.SequenceEqual(selection);

        private void ResetCityRebuild()
        {
            _cityRebuildPreview = false;
            _cityRebuildReview = null;
            _activeRebuild = null;
            RebuildResult = null;
        }

        private void FailCityRebuild(string reason)
        {
            if (_activeRebuild == null) return;
            ReportCityRebuild(_activeRebuild, reason);
            _activeRebuild = null;
            _passengerDrafts.Clear();
        }

        private void ReportCityRebuild(CityRebuildScope scope, string reason, int built = 0, int routes = 0, int stops = 0,
            int alreadyAbsent = 0)
        {
            RebuildResult = new
            {
                reason, built, requested = scope.Selected.Length, routes, oldRoutes = scope.Routes.Count,
                stops, oldStops = scope.Stops.Count, unconfirmedStops = scope.UnconfirmedStops, alreadyAbsent
            };
            ModEntry.Log.Info($"City bus rebuild: {reason}; built {built}/{scope.Selected.Length}; " +
                $"removed {routes}/{scope.Routes.Count} old lines and {stops}/{scope.Stops.Count} roadside stops. " +
                $"Already absent: {alreadyAbsent}; unconfirmed stops left outside cleanup: {scope.UnconfirmedStops}.");
        }

        private void FinishCityRebuild(int built)
        {
            var scope = _activeRebuild;
            _activeRebuild = null;
            int lines = 0, stops = 0, alreadyAbsent = 0;
            foreach (Entity route in scope.Routes)
            {
                try
                {
                    _writer.Retire(route);
                    lines++;
                    ForgetGeneratedRoute(route);
                }
                catch (Exception ex) { ModEntry.Log.Error($"Could not retire confirmed bus line {route}: {ex}"); }
            }

            // Include every line that actually survived retirement before deleting signs.
            HashSet<Entity> removable;
            try { removable = ReadRebuildStops(new HashSet<Entity>()); }
            catch (Exception ex)
            {
                ReportCityRebuild(scope, "rebuildIncomplete", built, lines);
                ModEntry.Log.Error($"Could not validate the remaining roadside signs: {ex}");
                return;
            }
            foreach (Entity stop in scope.Stops)
            {
                if (!removable.Contains(stop))
                {
                    bool absent = !EntityManager.Exists(stop) || EntityManager.HasComponent<Deleted>(stop);
                    if (absent) alreadyAbsent++;
                    ModEntry.Log.Info($"Rebuild scope {scope.Confirmation}: confirmed stop {stop} " +
                        (absent ? "was already absent." : "was kept because it is shared or no longer standalone."));
                    continue;
                }
                try
                {
                    EntityManager.AddComponent<Deleted>(stop);
                    stops++;
                }
                catch (Exception ex) { ModEntry.Log.Error($"Could not retire confirmed roadside sign {stop}: {ex}"); }
            }
            PruneDeleted();
            ReportCityRebuild(scope, lines == scope.Routes.Count && stops + alreadyAbsent == scope.Stops.Count
                ? "rebuildComplete" : "rebuildIncomplete", built, lines, stops, alreadyAbsent);
        }
    }
}
