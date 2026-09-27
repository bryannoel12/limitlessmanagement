# Limitless Management — Windows installation
# From the project root:
#   powershell -ExecutionPolicy Bypass -File .\scripts\install-windows.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Require-Command($name, $hint) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "$name is not installed. $hint"
    }
}

Write-Host "=== Limitless Management install ===" -ForegroundColor Cyan
Write-Host "Folder: $root"
Write-Host ""

Require-Command "node" "Install Node.js LTS from https://nodejs.org/"
Require-Command "npm" "Reinstall Node.js LTS from https://nodejs.org/"
Require-Command "rustc" "Install Rust from https://rustup.rs/ then open a new PowerShell"
Require-Command "cargo" "Install Rust from https://rustup.rs/ then open a new PowerShell"

Write-Host "Node  $(node -v)"
Write-Host "npm   $(npm -v)"
Write-Host "Rust  $(rustc --version)"
Write-Host ""

$link = Get-Command link.exe -ErrorAction SilentlyContinue
if (-not $link) {
    Write-Host "Visual Studio C++ tools are missing (link.exe not found)." -ForegroundColor Yellow
    Write-Host "Installing Visual Studio 2022 Build Tools (Desktop C++). This takes a while..."
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if ($winget) {
        winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-package-agreements --accept-source-agreements --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
        Write-Host ""
        Write-Host "If the app still cannot compile, restart the PC, then run this script again." -ForegroundColor Yellow
    } else {
        Write-Host "winget not found. Install Build Tools manually:" -ForegroundColor Yellow
        Write-Host "  https://visualstudio.microsoft.com/visual-cpp-build-tools/"
        Write-Host "  Tick: Desktop development with C++"
        Write-Host "Then restart and run this script again."
    }
} else {
    Write-Host "C++ linker found: $($link.Source)"
}

Write-Host ""
Write-Host "=== License keys ===" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "setup-keys.ps1")

Write-Host ""
Write-Host "=== Admin app npm install ===" -ForegroundColor Cyan
Push-Location (Join-Path $root "admin-app")
npm install
Pop-Location

Write-Host ""
Write-Host "=== School app npm install ===" -ForegroundColor Cyan
Push-Location (Join-Path $root "school-app")
npm install
Pop-Location

Write-Host ""
Write-Host "Install finished." -ForegroundColor Green
Write-Host ""
Write-Host "Next:"
Write-Host "  1. Admin (you):"
Write-Host "       cd $root\admin-app"
Write-Host "       npm run tauri dev"
Write-Host "     Add a school, record payment, copy the subscription code."
Write-Host ""
Write-Host "  2. School app (new PowerShell window):"
Write-Host "       cd $root\school-app"
Write-Host "       npm run tauri dev"
Write-Host "     Paste the code, then create the headteacher PIN."
Write-Host ""
Write-Host "Windows installers later:"
Write-Host "       cd $root\admin-app;  npm run tauri build"
Write-Host "       cd $root\school-app; npm run tauri build"
Write-Host "     Bundles: src-tauri\target\release\bundle\"
