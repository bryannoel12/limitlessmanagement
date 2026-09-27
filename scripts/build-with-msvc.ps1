# Load Visual Studio C++ tools, then build the school Setup.exe.
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vswhere)) {
    throw "Visual Studio / Build Tools not found (vswhere.exe missing)."
}

$vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vsPath) {
    throw "No Visual Studio install with C++ tools. Install the Desktop development with C++ workload."
}

$vcvars = Join-Path $vsPath "VC\Auxiliary\Build\vcvars64.bat"
if (-not (Test-Path $vcvars)) {
    throw "vcvars64.bat not found at $vcvars"
}

Write-Host "Using MSVC from $vsPath"
$buildScript = Join-Path $PSScriptRoot "build-client-setup.ps1"
cmd.exe /c "`"$vcvars`" && powershell -NoProfile -ExecutionPolicy Bypass -File `"$buildScript`""
if ($LASTEXITCODE -ne 0) {
    throw "School installer build failed with exit code $LASTEXITCODE"
}
