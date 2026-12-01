# 推送 GitHub 前：同步网页资源并检查是否具备构建所需文件
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

& (Join-Path $root "sync-web-assets.ps1")

$required = @(
  ".github/workflows/build-apk.yml",
  "android/app/build.gradle",
  "web/index.html",
  "web/app.js"
)
foreach ($rel in $required) {
  if (-not (Test-Path (Join-Path $root $rel))) {
    throw "缺少文件: $rel"
  }
}

Write-Host ""
Write-Host "检查通过。下一步见 BUILD-GITHUB.md" -ForegroundColor Green
Write-Host "  git init -> commit -> push -> GitHub Actions 运行 Build Pass Lite APK"
Write-Host ""

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "未检测到 Git，请先: winget install Git.Git" -ForegroundColor Yellow
}