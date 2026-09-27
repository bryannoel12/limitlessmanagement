# Build the Windows Setup.exe that schools install.
# Run this on the machine that has Visual Studio C++ tools:
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-client-setup.ps1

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
if (-not (Get-Command link.exe -ErrorAction SilentlyContinue)) {
    throw "C++ linker (link.exe) not found. Open a Developer PowerShell, or install Visual Studio Desktop C++ tools."
}

Write-Host "=== License keys ===" -ForegroundColor Cyan
$schoolKey = Join-Path $root "school-app\src-tauri\public.key"
$privateKey = Join-Path $root "keys\private.key"
if (-not (Test-Path $schoolKey) -or -not (Test-Path $privateKey)) {
    & (Join-Path $PSScriptRoot "setup-keys.ps1")
} else {
    Write-Host "Using existing keys (school public.key will be embedded in the installer)."
}
if (-not (Test-Path $schoolKey)) {
    throw "Missing school-app\src-tauri\public.key. Run scripts\setup-keys.ps1 first."
}

$school = Join-Path $root "school-app"
Push-Location $school
if (-not (Test-Path "node_modules")) { npm install }
Write-Host ""
Write-Host "=== Building school Setup.exe (this takes several minutes) ===" -ForegroundColor Cyan
npm run build:setup
Pop-Location

$out = Join-Path $root "dist-installers"
New-Item -ItemType Directory -Force -Path $out | Out-Null

$searchRoots = @(
    (Join-Path $root "target\release\bundle\nsis"),
    (Join-Path $root "school-app\src-tauri\target\release\bundle\nsis")
)
if ($env:CARGO_TARGET_DIR) {
    $searchRoots += Join-Path $env:CARGO_TARGET_DIR "release\bundle\nsis"
}

$setup = $searchRoots | Where-Object { Test-Path $_ } | ForEach-Object {
    Get-ChildItem $_ -Filter "Limitless Management*setup.exe" -ErrorAction SilentlyContinue
} | Sort-Object LastWriteTime -Descending | Select-Object -First 1

if (-not $setup) {
    throw "No school Setup.exe found. Looked in: $($searchRoots -join '; ')"
}

$dest = Join-Path $out "LimitlessManagement-Setup.exe"
Copy-Item $setup.FullName $dest -Force
Copy-Item (Join-Path $PSScriptRoot "FOR-SCHOOLS.txt") (Join-Path $out "How-to-install.txt") -Force

Write-Host ""
Write-Host "Client installer is ready:" -ForegroundColor Green
Write-Host "  $dest"
Write-Host ""
Write-Host "Send that one file to the school."
Write-Host "They double-click it, click Next, then open Limitless Management from the desktop or Start menu."
Write-Host "After install they paste the subscription code you generate in Limitless Admin."
