# Create a unique Ed25519 license keypair for this machine.
# Existing keys are never overwritten unless they are the old shared development keys.
# Cargo is preferred. If crates.io is unreachable, Git's OpenSSL is used instead.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$schoolKeyPath = Join-Path $root "school-app\src-tauri\public.key"
$keysDir = Join-Path $root "keys"
$privatePath = Join-Path $keysDir "private.key"
$publicPath = Join-Path $keysDir "public.key"
$keygenDir = Join-Path $PSScriptRoot "keygen"

New-Item -ItemType Directory -Force -Path $keysDir | Out-Null

$legacyPublic = [byte[]](
    139, 2, 173, 204, 140, 222, 25, 39, 242, 175, 158, 230, 66, 109, 52, 223,
    140, 72, 175, 153, 29, 249, 88, 99, 252, 40, 70, 9, 11, 101, 209, 183
)

function Test-LegacyPublic($path) {
    if (-not (Test-Path $path)) { return $false }
    $bytes = [System.IO.File]::ReadAllBytes($path)
    if ($bytes.Length -ne $legacyPublic.Length) { return $false }
    for ($i = 0; $i -lt $bytes.Length; $i++) {
        if ($bytes[$i] -ne $legacyPublic[$i]) { return $false }
    }
    return $true
}

function Get-ByteSlice([byte[]]$bytes, [int]$start, [int]$length) {
    $out = New-Object byte[] $length
    [Array]::Copy($bytes, $start, $out, 0, $length)
    return ,$out
}

function Get-OpenSsl {
    $cmd = Get-Command openssl -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    foreach ($candidate in @(
        "C:\Program Files\Git\usr\bin\openssl.exe",
        "C:\Program Files (x86)\Git\usr\bin\openssl.exe"
    )) {
        if (Test-Path $candidate) { return $candidate }
    }
    return $null
}

function Get-Ed25519Seed([string]$derPath) {
    $bytes = [System.IO.File]::ReadAllBytes($derPath)
    for ($i = 0; $i -le $bytes.Length - 36; $i++) {
        if ($bytes[$i] -eq 0x04 -and $bytes[$i + 1] -eq 0x22 -and $bytes[$i + 2] -eq 0x04 -and $bytes[$i + 3] -eq 0x20) {
            return Get-ByteSlice $bytes ($i + 4) 32
        }
    }
    for ($i = 0; $i -le $bytes.Length - 34; $i++) {
        if ($bytes[$i] -eq 0x04 -and $bytes[$i + 1] -eq 0x20) {
            return Get-ByteSlice $bytes ($i + 2) 32
        }
    }
    throw "Could not read the 32-byte seed from the OpenSSL private key."
}

function Get-Ed25519Public([string]$derPath) {
    $bytes = [System.IO.File]::ReadAllBytes($derPath)
    for ($i = 0; $i -le $bytes.Length - 35; $i++) {
        if ($bytes[$i] -eq 0x03 -and $bytes[$i + 1] -eq 0x21 -and $bytes[$i + 2] -eq 0x00) {
            return Get-ByteSlice $bytes ($i + 3) 32
        }
    }
    throw "Could not read the 32-byte public key from OpenSSL."
}

function Write-KeyFiles([byte[]]$publicBytes, [byte[]]$privateBytes) {
    if ($publicBytes.Length -ne 32 -or $privateBytes.Length -ne 32) {
        throw "Generated keys must be 32 bytes each."
    }
    [System.IO.File]::WriteAllBytes($schoolKeyPath, $publicBytes)
    [System.IO.File]::WriteAllBytes($publicPath, $publicBytes)
    [System.IO.File]::WriteAllBytes($privatePath, $privateBytes)
    [System.IO.File]::WriteAllText((Join-Path $keysDir "private.key.b64"), [Convert]::ToBase64String($privateBytes))
}

function Invoke-CargoKeygen([bool]$force) {
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
        Write-Host "Cargo is not on PATH. Skipping Rust keygen."
        return $false
    }

    $cargoArgs = @("run", "--release", "--manifest-path", (Join-Path $keygenDir "Cargo.toml"))
    if ($force) {
        $cargoArgs += "--"
        $cargoArgs += "--force"
    }

    Write-Host "Trying cargo keygen..."
    Push-Location $root
    try {
        & cargo @cargoArgs
        return ($LASTEXITCODE -eq 0)
    } catch {
        Write-Host $_.Exception.Message
        return $false
    } finally {
        Pop-Location
    }
}

function Invoke-OpenSslKeygen {
    $openssl = Get-OpenSsl
    if (-not $openssl) { return $false }

    Write-Host "Generating a unique keypair with OpenSSL (no crates.io needed)."
    $tmp = Join-Path ([System.IO.Path]::GetTempPath()) ("lm-keys-" + [guid]::NewGuid().ToString("n"))
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    $pem = Join-Path $tmp "ed25519.pem"
    $privDer = Join-Path $tmp "priv.der"
    $pubDer = Join-Path $tmp "pub.der"

    try {
        & $openssl genpkey -algorithm ED25519 -out $pem
        if ($LASTEXITCODE -ne 0) { return $false }
        & $openssl pkey -in $pem -outform DER -out $privDer
        if ($LASTEXITCODE -ne 0) { return $false }
        & $openssl pkey -in $pem -pubout -outform DER -out $pubDer
        if ($LASTEXITCODE -ne 0) { return $false }

        Write-KeyFiles (Get-Ed25519Public $pubDer) (Get-Ed25519Seed $privDer)
        return $true
    } finally {
        Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
    }
}

$hasKeys = (Test-Path $privatePath) -and (Test-Path $schoolKeyPath)
$isLegacy = (Test-LegacyPublic $publicPath) -or (Test-LegacyPublic $schoolKeyPath)

if ($hasKeys -and -not $isLegacy -and ($args -notcontains "-ForceRotate")) {
    Write-Host "License keys already exist - leaving them in place."
    Write-Host "  $schoolKeyPath"
    Write-Host "  $privatePath"
    Write-Host ""
    Write-Host "To rotate keys: powershell -ExecutionPolicy Bypass -File .\scripts\setup-keys.ps1 -ForceRotate"
    Write-Host "Then rebuild the school app so public.key matches."
    exit 0
}

if ($isLegacy) {
    Write-Host "Replacing known development keys with a unique keypair." -ForegroundColor Yellow
}

$force = $isLegacy -or ($args -contains "-ForceRotate")
$wrote = Invoke-OpenSslKeygen
if (-not $wrote) {
    Write-Host "OpenSSL is not available. Falling back to cargo (needs crates.io)." -ForegroundColor Yellow
    $wrote = Invoke-CargoKeygen -force $force
}

if (-not $wrote -or -not (Test-Path $privatePath) -or -not (Test-Path $schoolKeyPath)) {
    throw "Key generation failed. Connect to the internet and retry, or install Git for Windows (it includes OpenSSL)."
}

if ((Test-LegacyPublic $schoolKeyPath) -or (Test-LegacyPublic $publicPath)) {
    throw "Key generation finished but the development public key is still in place. Delete school-app\src-tauri\public.key and keys\public.key, then run this script again."
}

Write-Host ""
Write-Host "Unique license keys written:"
Write-Host "  $schoolKeyPath"
Write-Host "  $privatePath"
Write-Host ""
Write-Host "Keep private.key on this admin machine only. Never send it to schools."
Write-Host "Rebuild the school installer so the new public.key is inside Setup.exe."
Write-Host "If Admin was already opened, it may still hold the old key in its database. Delete that app data or re-issue codes after a fresh Admin start."
