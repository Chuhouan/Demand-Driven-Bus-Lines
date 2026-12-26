[CmdletBinding()]
param([Parameter(Mandatory)][string] $OutputDirectory)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$outputPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
if (Test-Path -LiteralPath $outputPath) {
    throw 'Select a new output directory to preserve existing release candidates.'
}

function Get-ToolchainPath([string] $Name, [string] $Type) {
    $value = [Environment]::GetEnvironmentVariable($Name)
    if (!$value -or !(Test-Path -LiteralPath $value -PathType $Type)) {
        throw "Toolchain path $Name is missing or invalid. Check Options > Modding in the game."
    }
    return (Resolve-Path -LiteralPath $value).Path
}

$managedPath = Get-ToolchainPath 'CSII_MANAGEDPATH' 'Container'
$unityProject = Get-ToolchainPath 'CSII_UNITYMODPROJECTPATH' 'Container'
$postProcessor = Get-ToolchainPath 'CSII_MODPOSTPROCESSORPATH' 'Leaf'
$null = Get-ToolchainPath 'CSII_MODPUBLISHERPATH' 'Leaf'
$projectFile = Join-Path $projectRoot 'DemandBusLines.csproj'
$configPath = Join-Path $projectRoot 'Properties/PublishConfiguration.xml'
[xml] $config = Get-Content -LiteralPath $configPath -Raw -Encoding UTF8
[xml] $project = Get-Content -LiteralPath $projectFile -Raw
$mod = Get-Content -LiteralPath (Join-Path $projectRoot 'mod.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = $config.Publish.ModVersion.Value
$runtimeFiles = @('DemandBusLines.dll', 'DemandBusLines_win_x86_64.dll', 'DemandBusLines.mjs', 'DemandBusLines.css', 'mod.json')
if ($mod.id -cne 'DemandBusLines' -or $mod.version -cne $version -or $mod.dependencies.Count) {
    throw 'The UI manifest must match the release identity, version and dependencies.'
}
if ($config.Publish.ModId.Value -cne '171883') {
    throw 'Expected the existing Demand-Driven Bus Lines entry 171883. No upload was attempted.'
}
if ($project.SelectSingleNode('/Project/PropertyGroup/Version').InnerText -cne $version) {
    throw 'Project and publisher versions differ.'
}
foreach ($field in @('DisplayName', 'ShortDescription', 'LongDescription', 'GameVersion', 'ChangeLog')) {
    $element = $config.Publish.SelectSingleNode($field)
    if ($null -eq $element -or [string]::IsNullOrWhiteSpace($element.GetAttribute('Value') + $element.InnerText)) {
        throw "Missing publish metadata field $field."
    }
}
$thumbnail = Join-Path $projectRoot 'Properties/Thumbnail.png'
if ($config.Publish.Thumbnail.Value -cne 'Properties/Thumbnail.png' -or !(Test-Path -LiteralPath $thumbnail -PathType Leaf)) {
    throw 'The configured release thumbnail is missing.'
}

$gameAssembly = Join-Path $managedPath 'Game.dll'
$gameBinary = [Text.Encoding]::ASCII.GetString([IO.File]::ReadAllBytes($gameAssembly))
$gameVersion = [regex]::Match($gameBinary, '\b(\d+\.\d+\.\d+f\d+) \([0-9a-f.]+\) \[\d+\.\d+\]').Groups[1].Value
$target = $config.Publish.GameVersion.Value
if (!$gameVersion -or ($target -cne '1.7.*' -and $target -cne $gameVersion) -or $gameVersion -notlike $target) {
    throw "Installed game version ($gameVersion) differs from the release target."
}

& node (Join-Path $projectRoot 'Tests/UI/check-localization.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Localization checks failed.' }

Write-Output "Preparing local build $version for installed game $gameVersion, target $target."

# Unity's Entities post-processor reads the portable PDB. Keep it with the build logs.
$buildPath = Join-Path ([IO.Path]::GetTempPath()) ('DemandBusLines-release-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $buildPath | Out-Null
$buildLog = Join-Path $buildPath 'build.log'
$postProcessLog = Join-Path $buildPath 'postprocess.log'
$compiledPath = Join-Path $buildPath 'compiled'
$assemblyPath = Join-Path $compiledPath 'DemandBusLines.dll'

$buildArguments = @('build', $projectFile, '-c', 'Release', '-t:Rebuild', '-o', $compiledPath,
    "-p:GameManaged=$managedPath", "-p:PathMap=$projectRoot=/_/DemandBusLines", '-p:DebugType=portable', '-p:NuGetAudit=false')
dotnet @buildArguments *> $buildLog
if ($LASTEXITCODE -ne 0) { throw "Release compilation failed. See $buildLog" }

$arguments = @('PostProcess', $assemblyPath, '-u', $unityProject)
foreach ($reference in $project.SelectNodes('/Project/ItemGroup/Reference[HintPath]')) {
    $referencePath = Join-Path $managedPath ($reference.Include + '.dll')
    if (!(Test-Path -LiteralPath $referencePath -PathType Leaf)) { throw "Missing game reference $($reference.Include)." }
    $arguments += @('-r', $referencePath)
}
$arguments += @('-p', 'Windows')
& $postProcessor @arguments *> $postProcessLog
if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $postProcessLog -Pattern '^\s*(fail:|error\b)|has thrown an exception|Failed to compile' -Quiet)) {
    throw "Official post-processing failed. See $postProcessLog"
}
if (!(Select-String -LiteralPath $postProcessLog -Pattern 'DemandBusLines\.dll processing complete' -Quiet)) {
    throw "Official post-processing did not report completion. See $postProcessLog"
}
if ([Reflection.AssemblyName]::GetAssemblyName($assemblyPath).Version -ne [Version] "$version.0") {
    throw 'The managed assembly version does not match the release.'
}

$privatePattern = '(?i)[A-Z]:[\\/](Users|Documents and Settings|SteamLibrary|Codex|Program Files(?: \(x86\))?)[\\/]|/(?:home|Users)/[^/]+/|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_[a-z0-9]{30,}|github_pat_[a-z0-9_]{40,}|sk-(?:proj-)?[a-z0-9_-]{25,}|AKIA[A-Z0-9]{16})'
function Assert-PublicFile([string] $File) {
    $bytes = [IO.File]::ReadAllBytes($File)
    $views = @([Text.Encoding]::UTF8.GetString($bytes), [Text.Encoding]::Unicode.GetString($bytes))
    if ($bytes.Length -gt 1) { $views += [Text.Encoding]::Unicode.GetString($bytes, 1, $bytes.Length - 1) }
    foreach ($view in $views) {
        if ($view -match $privatePattern) { throw "Potential private path or credential in $(Split-Path -Leaf $File)." }
    }
}

foreach ($name in $runtimeFiles) {
    $runtimeFile = Join-Path $compiledPath $name
    if (!(Test-Path -LiteralPath $runtimeFile -PathType Leaf)) { throw "Release artifact missing $name." }
    Assert-PublicFile $runtimeFile
}
Assert-PublicFile $configPath
Assert-PublicFile $thumbnail
$screenshots = @()
foreach ($entry in $config.Publish.SelectNodes('Screenshot')) {
    $relative = $entry.GetAttribute('Value')
    if ($relative -cnotmatch '^Properties/Screenshots/[a-zA-Z0-9-]+\.png$' -or $screenshots -contains $relative) {
        throw "Invalid or duplicate screenshot path: $relative"
    }
    $asset = Join-Path $projectRoot $relative
    if (!(Test-Path -LiteralPath $asset -PathType Leaf)) {
        throw "Screenshot not found: $relative"
    }
    Assert-PublicFile $asset
    $screenshots += $relative
}


$contentPath = Join-Path $outputPath 'Content'
$propertiesPath = Join-Path $outputPath 'Properties'
New-Item -ItemType Directory -Path $contentPath,$propertiesPath | Out-Null
foreach ($name in $runtimeFiles) {
    Copy-Item -LiteralPath (Join-Path $compiledPath $name) -Destination $contentPath
}
Copy-Item -LiteralPath $configPath,$thumbnail -Destination $propertiesPath
foreach ($relative in $screenshots) {
    $destination = Join-Path $outputPath $relative
    New-Item -ItemType Directory -Path (Split-Path -Parent $destination) -Force | Out-Null
    Copy-Item -LiteralPath (Join-Path $projectRoot $relative) -Destination $destination
}
$zipPath = Join-Path $outputPath "DemandBusLines-$version-windows.zip"
Compress-Archive -LiteralPath ($runtimeFiles | ForEach-Object { Join-Path $contentPath $_ }) -DestinationPath $zipPath

$relativeFiles = @($runtimeFiles | ForEach-Object { "Content/$_" }) + @('Properties/PublishConfiguration.xml', 'Properties/Thumbnail.png', (Split-Path -Leaf $zipPath)) + $screenshots
$manifest = foreach ($relative in $relativeFiles) {
    $hash = Get-FileHash -Algorithm SHA256 -LiteralPath (Join-Path $outputPath $relative)
    "$($hash.Hash.ToLowerInvariant())  $relative"
}
$manifest | Set-Content -LiteralPath (Join-Path $outputPath 'SHA256SUMS.txt') -Encoding ascii
Write-Output "Prepared files in $outputPath"
Write-Output "Build and post-processing logs are in $buildPath"
