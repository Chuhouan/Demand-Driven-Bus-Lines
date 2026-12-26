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
for name in ['private void ResolveDirectStops','private void CommitDirectNetwork']:
    s+=method('.DirectApply',name)
s+=method('','private void CommitNetwork').replace('math.max','Math.Max')
s+=method('.Selection','private void AbortPlan')
s+='\n}\n'+(here/'RepairHarness.txt').read_text(encoding='utf8')
for name in ['private static void SelectRepairSite','private static bool MatchRepairChoice','private bool TryPlaceRepair',
             'private void DiscardProvisional','private void RejectCandidate']:
    s+=method('.RepairStops',name)
(here/'Program.g.cs').write_text(s+'\n}',encoding='utf8')
