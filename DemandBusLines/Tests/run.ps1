param([switch]$UI, [string]$Replay)
$ErrorActionPreference = 'Stop'
function Invoke-OfflineCheck {
    param([string]$Executable, [string[]]$Arguments)
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Executable check failed with code $LASTEXITCODE" }
}
Invoke-OfflineCheck python @("$PSScriptRoot/Manual/prepare.py")
foreach ($suite in 'Save','Manual','Recovery','Assets','Flow') {
    Invoke-OfflineCheck dotnet @('run','--project',"$PSScriptRoot/$suite/Checks.csproj",'-c','Release','-p:NuGetAudit=false')
}
if ($Replay) {
    Invoke-OfflineCheck dotnet @('run','--project',"$PSScriptRoot/Flow/Checks.csproj",'-c','Release','--no-build','--',$Replay,'--generate',"$PSScriptRoot/Flow/bin/replay",'{"Count":0}')
}
if ($UI) {
    Invoke-OfflineCheck node @('--check',"$PSScriptRoot/../UI/DemandBusLines.mjs")
    Invoke-OfflineCheck node @("$PSScriptRoot/UI/check-localization.cjs")
    Invoke-OfflineCheck node @("$PSScriptRoot/UI/localization-regressions.cjs")
    Invoke-OfflineCheck node @("$PSScriptRoot/UI/check.cjs")
}
