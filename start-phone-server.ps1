# 在手机浏览器使用通行页，无需 Android Studio
$ErrorActionPreference = "Stop"
$root = Join-Path $PSScriptRoot "web"
$port = 8765

function Get-LanIp {
  Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.InterfaceAlias -notmatch "Loopback" } |
    Select-Object -First 1 -ExpandProperty IPAddress
}

$ip = Get-LanIp
if (-not $ip) { $ip = "请查看本机 IP" }

Write-Host ""
Write-Host "=== COFFICE 通行（手机浏览器）===" -ForegroundColor Cyan
Write-Host "目录: $root"
Write-Host ""

if (Get-Command python -ErrorAction SilentlyContinue) {
  Write-Host "本机:  http://127.0.0.1:$port/"
  if ($ip -ne "请查看本机 IP") { Write-Host "手机:  http://${ip}:$port/  （同一 WiFi，Chrome 打开）" }
  Write-Host "登录后可「添加到主屏幕」，像 App 一样一点即开。" -ForegroundColor DarkGray
  Write-Host "按 Ctrl+C 结束`n"
  Set-Location $root
  python -m http.server $port --bind 0.0.0.0
  exit
}

Write-Host "未找到 python。可安装 Python，或使用下面管理员命令后重试本脚本。" -ForegroundColor Yellow
Write-Host "  winget install Python.Python.3.12"
exit 1