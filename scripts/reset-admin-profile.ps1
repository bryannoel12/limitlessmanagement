# Fresh Limitless Admin profile so codes are signed with keys\private.key
# (not an old key cached in admin.db).

$ErrorActionPreference = "Stop"

Get-Process | Where-Object {
    $_.ProcessName -match "limitless|Limitless"
} | ForEach-Object {
    Write-Host "Stopping $($_.ProcessName) (PID $($_.Id))"
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
}

$targets = @(
    (Join-Path $env:APPDATA "com.limitless.admin"),
    (Join-Path $env:LOCALAPPDATA "com.limitless.admin"),
    (Join-Path $env:APPDATA "Limitless Admin"),
    (Join-Path $env:LOCALAPPDATA "Limitless Admin")
)

$removed = $false
foreach ($path in $targets) {
    if (Test-Path $path) {
        Write-Host "Removing $path"
        Remove-Item -Recurse -Force $path
        $removed = $true
    }
}

if ($removed) {
    Write-Host "Admin profile cleared. Next launch will load keys\private.key and ask for a new PIN."
} else {
    Write-Host "No Admin app data found. Next launch will use keys\private.key."
}
