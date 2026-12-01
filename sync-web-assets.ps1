$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $root "web"
$dst = Join-Path $root "android\app\src\main\assets\www"
if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
New-Item -ItemType Directory -Path $dst -Force | Out-Null
Copy-Item (Join-Path $src "*") $dst -Recurse
Write-Host "Copied web -> $dst"