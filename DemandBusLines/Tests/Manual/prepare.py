"""Extract the current direct-apply methods into a mock ECS harness for offline testing."""
from pathlib import Path
here = Path(__file__).resolve().parent
def method(file,signature):
    source=(here.parent.parent/'Planning'/('PlannerSystem'+file+'.cs')).read_text(encoding='utf8')
    start=source.index('        '+signature+'(')
    return source[start:source.index('\n        }',start)+10]+'\n'
s=(here/'Harness.txt').read_text(encoding='utf8')
for name in ['private void FinishPreview','internal void ApplyPreview','private void CommitPreview']:
    s+=method('.Preview',name)
s+=method('','private void FinishStopPlacement').split('            using var seen')[0]+'throw new Exception("Unexpected stop audit");}\n'
s+=method('','private void EmitBatch').replace('if(line.FixedHub!=Entity.Null)_ops.For(created).Terminal=true;', '').replace('math.min','Math.Min')
for name in ['private void RecordDirectFailure','private bool DirectStopsAvailable','private void ResolveDirectStops',
             'private void EmitDirectDraft','private void ReportDirectOutcome','private void CommitDirectNetwork']:
    s+=method('.DirectApply',name)
s+=method('','private void CommitNetwork').replace('math.max','Math.Max')
for name in ['internal static string RoadTitle','private string NewRouteRoadTitle']:
    s+=method('.Preview',name)
source=(here.parent.parent/'Planning'/'PlannerSystem.Preview.cs').read_text(encoding='utf8')
offset=source.index('        private bool HasPreviewNames(')
s+=source[offset:source.index(';',offset)+1]+'\n'
s+=method('.Selection','private void AbortPlan')
s+='\n}\n'+(here/'RepairHarness.txt').read_text(encoding='utf8')
for name in ['private static void SelectRepairSite','private static bool MatchRepairChoice','private bool TryPlaceRepair',
             'private void DiscardProvisional','private void RejectCandidate']:
    s+=method('.RepairStops',name)
s+='\n}\n'+(here/'CleanupHarness.txt').read_text(encoding='utf8')
for name in ['internal void CancelCleanup','internal int CityBusLineCount','private HashSet<Entity> ReadCleanupScope',
             'internal void ReviewCleanup','internal void ConfirmCleanup']:
    s+=method('.Cleanup',name)
s+=method('.Service','internal bool IsServiceBus')
s+=method('','private void RetireBatch').replace('math.min','Math.Min')
for name in ['private HashSet<Entity> ReadRebuildStops','private bool MatchesRebuildScope',
             'private void ReportCityRebuild','private void FinishCityRebuild']:
    s+=method('.CityRebuild',name).replace('_writer.Retire(route);','RetireForRebuild(route);')
s+='\n'+'''    private sealed class CityRebuildScope
    {
        public int Confirmation;
        public int UnconfirmedStops;
        public int[] Selected;
        public HashSet<Entity> Routes;
        public HashSet<Entity> Stops;
    }
'''
s+='\n}\n'+(here/'LiveBusHarness.txt').read_text(encoding='utf8')
source=(here.parent.parent/'Planning'/'PlannerSystem.Operations.cs').read_text(encoding='utf8')
start=source.index('        internal enum BusPassengerIssueKind')
end=source.index('        internal bool ReadBusPassengers',start)
s+=source[start:end]
for name in ['internal bool ReadBusPassengers','private void ReadPassengerList',
             'internal void LogBusPassengerIssues','private string PassengerEntityState']:
    s+=method('.Operations',name)
for signature in ['private bool LivePassengerEntity','private static string DiagnosticEntity']:
    start=source.index('        '+signature+'(')
    s+=source[start:source.index(';',start)+1]+'\n'
(here/'Program.g.cs').write_text(s+'\n}',encoding='utf8')
