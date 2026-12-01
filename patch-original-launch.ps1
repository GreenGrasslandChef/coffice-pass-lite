# 只改原 APK 启动页为通行二维码（体积不变 ~39MB），自动重签名
# 需要 Java: winget install Microsoft.OpenJDK.17

$ErrorActionPreference = "Stop"
$offices = Split-Path $PSScriptRoot -Parent
$srcApk = Get-ChildItem (Join-Path $offices "*.apk") | Where-Object { $_.Name -notlike "*通行直达*" } | Select-Object -First 1
if (-not $srcApk) { throw "在 $offices 下未找到原 .apk" }

$work = Join-Path $PSScriptRoot "build-patch"
$unsigned = Join-Path $work "COFFICE-通行直达-unsigned.apk"
$signed = Join-Path $offices "COFFICE-通行直达.apk"
$manifestEntry = "assets/apps/H56EA57A8/www/manifest.json"
$newLaunch = "page/main/go_through_QR_code.html"

if (Test-Path $work) { Remove-Item $work -Recurse -Force }
New-Item -ItemType Directory -Path $work | Out-Null

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Update-ZipEntry([string]$zipPath, [string]$entryName, [byte[]]$content) {
  $temp = $zipPath + ".tmp"
  if (Test-Path $temp) { Remove-Item $temp -Force }
  $read = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
  $write = [System.IO.Compression.ZipFile]::Open($temp, [System.IO.Compression.ZipArchiveMode]::Create)
  try {
    foreach ($e in $read.Entries) {
      if ($e.FullName -eq $entryName) { continue }
      $ne = $write.CreateEntry($e.FullName, [System.IO.Compression.CompressionLevel]::Optimal)
      $sIn = $e.Open(); $sOut = $ne.Open()
      try { $sIn.CopyTo($sOut) } finally { $sIn.Close(); $sOut.Close() }
    }
    $ne = $write.CreateEntry($entryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $sOut = $ne.Open()
    try { $sOut.Write($content, 0, $content.Length) } finally { $sOut.Close() }
  } finally {
    $read.Dispose(); $write.Dispose()
  }
  Move-Item -Force $temp $zipPath
}

Copy-Item $srcApk.FullName $unsigned -Force

$zip = [System.IO.Compression.ZipFile]::OpenRead($unsigned)
$entry = $zip.GetEntry($manifestEntry)
if (-not $entry) { throw "未找到 $manifestEntry" }
$ms = New-Object System.IO.MemoryStream
$entry.Open().CopyTo($ms)
$zip.Dispose()
$json = [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
if ($json -notmatch '"launch_path"\s*:\s*"([^"]+)"') { throw "无法解析 manifest.json" }
$old = $Matches[1]
$newJson = $json -replace [regex]::Escape('"launch_path":"' + $old + '"'), ('"launch_path":"' + $newLaunch + '"')
if ($newJson -eq $json) { throw "替换 launch_path 失败" }
$newBytes = [System.Text.Encoding]::UTF8.GetBytes($newJson)
Update-ZipEntry $unsigned $manifestEntry $newBytes
Write-Host "launch_path: $old -> $newLaunch"

$signerJar = Join-Path $work "uber-apk-signer.jar"
if (-not (Test-Path $signerJar)) {
  Write-Host "下载 uber-apk-signer..."
  Invoke-WebRequest -Uri "https://github.com/patrickfav/uber-apk-signer/releases/download/v1.3.0/uber-apk-signer-1.3.0.jar" -OutFile $signerJar -UseBasicParsing
}

$java = Get-Command java -ErrorAction SilentlyContinue
if (-not $java) {
  throw "未找到 Java。请执行: winget install Microsoft.OpenJDK.17"
}

java -jar $signerJar --apks $unsigned --out $work --allowResign --overwrite
$built = Get-ChildItem $work -Filter "*.apk" | Where-Object { $_.Name -match "debugSigned|signed" } | Select-Object -First 1
if (-not $built) {
  $built = Get-ChildItem $work -Filter "*.apk" | Where-Object { $_.FullName -ne $unsigned } | Select-Object -First 1
}
if (-not $built) { throw "签名失败" }

Copy-Item $built.FullName $signed -Force
Write-Host ""
Write-Host "已生成: $signed" -ForegroundColor Green