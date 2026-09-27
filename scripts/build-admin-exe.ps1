# Build Limitless Admin portable exe (and optional Setup).
# Run:
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-admin-exe.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Require-Command($name, $hint) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "$name is not installed. $hint"
    }
}

Require-Command "node" "Install Node.js LTS from https://nodejs.org/"
Require-Command "npm" "Reinstall Node.js LTS from https://nodejs.org/"
Require-Command "cargo" "Install Rust from https://rustup.rs/"

$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
$vcvars = $null
if (Test-Path $vswhere) {
    $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
    if ($vsPath) {
        $candidate = Join-Path $vsPath "VC\Auxiliary\Build\vcvars64.bat"
        if (Test-Path $candidate) { $vcvars = $candidate }
    }
}

$privateKey = Join-Path $root "keys\private.key"
if (-not (Test-Path $privateKey)) {
    Write-Host "=== License keys ===" -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot "setup-keys.ps1")
}

$admin = Join-Path $root "admin-app"
Push-Location $admin
if (-not (Test-Path "node_modules")) { npm install }

Write-Host ""
Write-Host "=== Building Limitless Admin ===" -ForegroundColor Cyan

if ($vcvars) {
    Write-Host "Using MSVC from $vcvars"
    cmd.exe /c "`"$vcvars`" && npm run tauri build -- --bundles nsis"
    if ($LASTEXITCODE -ne 0) {
        throw "Admin build failed with exit code $LASTEXITCODE"
    }
} else {
    if (-not (Get-Command link.exe -ErrorAction SilentlyContinue)) {
        throw "C++ linker (link.exe) not found. Install Visual Studio Desktop C++ tools, or run from a Developer PowerShell."
    }
    npm run tauri build -- --bundles nsis
}

Pop-Location

$out = Join-Path $root "dist-installers"
New-Item -ItemType Directory -Force -Path $out | Out-Null

$searchRoots = @(
    (Join-Path $root "target\release"),
    (Join-Path $root "admin-app\src-tauri\target\release"),
    (Join-Path $root "target\release\bundle\nsis"),
    (Join-Path $root "admin-app\src-tauri\target\release\bundle\nsis")
)
if ($env:CARGO_TARGET_DIR) {
    $searchRoots += $env:CARGO_TARGET_DIR
    $searchRoots += (Join-Path $env:CARGO_TARGET_DIR "release")
    $searchRoots += (Join-Path $env:CARGO_TARGET_DIR "release\bundle\nsis")
}

$exe = $searchRoots | Where-Object { Test-Path $_ } | ForEach-Object {
    Get-ChildItem $_ -Filter "limitless-admin.exe" -Recurse -ErrorAction SilentlyContinue
} | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if (-not $exe) {
    throw "limitless-admin.exe not found after build."
}

$destExe = Join-Path $out "LimitlessAdmin.exe"
Copy-Item $exe.FullName $destExe -Force

$setup = $searchRoots | Where-Object { Test-Path $_ } | ForEach-Object {
    Get-ChildItem $_ -Filter "*setup.exe" -ErrorAction SilentlyContinue
} | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if ($setup) {
    Copy-Item $setup.FullName (Join-Path $out "LimitlessAdmin-Setup.exe") -Force
}

Copy-Item (Join-Path $root "docs\HOW-TO-USE.md") (Join-Path $out "How-to-use.md") -Force

Write-Host ""
Write-Host "Admin build ready:" -ForegroundColor Green
Write-Host "  $destExe"
if ($setup) {
    Write-Host "  $(Join-Path $out 'LimitlessAdmin-Setup.exe')"
}
Write-Host "  $(Join-Path $out 'How-to-use.md')"
Write-Host ""
Write-Host "Keep this on your machine. Do not send Admin or private.key to schools."
