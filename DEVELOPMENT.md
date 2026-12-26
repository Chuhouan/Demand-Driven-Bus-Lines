# Development

The project in `DemandBusLines/` uses internal version **0.11.28**. It corresponds to the **0.11.0** release of [Paradox Mods 171883](https://mods.paradoxplaza.com/mods/171883/Windows), revision **5**. The earlier snapshot in commit `4daf40b` and its archived test report predate this release.

## Source and build verification

The original portable PDB matched the archived 0.11.28 DLL. Its SHA-256 document checksums matched all 72 C# source files. The UI module, stylesheet, manifest and packaging metadata came from the archived 0.11.28 release. The project version was restored from 0.11.0 to 0.11.28. The test and localization tooling came from the corresponding development tree. The listing drafts in `Release/` describe the public version.

A clean source export built with the official Windows toolchain reproduced the archived managed DLL, UI module, stylesheet and manifest byte for byte. The native Burst library differed only in its PE timestamp. All 1,967 managed method bodies matched the archived Windows build and the installed Paradox revision 5 package. The public package carries its own version metadata.

| Archived artifact | SHA-256 |
| --- | --- |
| Windows ZIP | `21d6b7fe1eaa2939fcb1a444d7f495b9b1c46c93fc0b06407b0b3cab13c430b4` |
| DemandBusLines.dll | `8b5e8be425b866dfadae42fc77a1dcc6b573804cdba5fbd3be7f718de157fe90` |

For that comparison, export the source with `git archive --format=zip --output=source.zip HEAD DemandBusLines` and extract it outside a Git working tree. Building in a checkout can add a commit ID to the assembly's informational version. ZIP timestamps can also vary.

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
