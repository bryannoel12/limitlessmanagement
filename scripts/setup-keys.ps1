# Generate or restore development license keys without requiring a full Rust build.
# For production, regenerate keys on your secure admin machine.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$schoolKeyPath = Join-Path $root "school-app\src-tauri\public.key"
$keysDir = Join-Path $root "keys"
$privatePath = Join-Path $keysDir "private.key"
$publicPath = Join-Path $keysDir "public.key"

New-Item -ItemType Directory -Force -Path $keysDir | Out-Null

# Ed25519 development keypair (replace in production)
$privateBytes = [byte[]](
    163, 161, 144, 128, 177, 129, 152, 145, 131, 148, 173, 153, 164, 178, 157, 149,
    182, 183, 165, 179, 166, 187, 170, 191, 174, 195, 172, 199, 174, 203, 178, 207
)
$publicBytes = [byte[]](
    217, 154, 128, 120, 16, 54, 179, 228, 205, 220, 24, 13, 46, 96, 244, 106,
    38, 171, 73, 221, 155, 224, 213, 245, 10, 186, 109, 128, 63, 90, 60, 61
)

[System.IO.File]::WriteAllBytes($privatePath, $privateBytes)
[System.IO.File]::WriteAllBytes($publicPath, $publicBytes)
[System.IO.File]::WriteAllBytes($schoolKeyPath, $publicBytes)

Write-Host "Development keys written:"
Write-Host "  $schoolKeyPath"
Write-Host "  $privatePath"
Write-Host ""
Write-Host "IMPORTANT: Replace these keys before selling to real schools."
