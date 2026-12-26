# Development

The source snapshot is `DemandBusLines/` (0.11.0).

## Build
On Windows, install Cities: Skylines II and its official modding toolchain using the game's modding settings. The project links against local game-managed assemblies; they are not distributed here. Install the .NET SDK (the offline tests target .NET 8), PowerShell and Node.js; Python 3 is needed by the test harness.

From the source directory, provide the path to the installed game's managed assemblies:
```powershell
dotnet build DemandBusLines.csproj -c Release "-p:GameManaged=$env:CSII_MANAGEDPATH"
```
For packaging, configure the official toolchain paths `CSII_MANAGEDPATH`, `CSII_UNITYMODPROJECTPATH`, `CSII_MODPOSTPROCESSORPATH`, and `CSII_MODPUBLISHERPATH`, then run:
```powershell
./Release/Prepare.ps1 -OutputDirectory ../new-release-output
```
This prepares a local release candidate; it does not publish a mod. The packaged source report discusses historical toolchain limitations.

## Offline checks
```powershell
./Tests/run.ps1
node Tests/UI/check-localization.cjs
node Tests/UI/localization-regressions.cjs
```
For UI tests, run `npm ci` in `Tests/UI`, set `DBL_BROWSER` to a local Chromium-compatible executable, and use `./Tests/run.ps1 -UI`. Optional replay checks require your own local replay file. Never commit personal game saves or replay data.

The archived test report is not proof of current in-game compatibility; validate changes on a separate save before releasing them.
