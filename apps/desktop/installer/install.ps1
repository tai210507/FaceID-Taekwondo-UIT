# Installs the Taekwondo UIT Face ID desktop app on Windows.
#
#   irm https://faceid.tku.io.vn/install.ps1 | iex
#
# Environment:
#   FACEID_CHANNEL  stable (default) or canary

& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue'

  $channel = if ($env:FACEID_CHANNEL) { $env:FACEID_CHANNEL } else { 'stable' }
  $folder = switch ($channel) {
    'stable' { 'stable' }
    { $_ -in 'canary', 'nightly' } { 'canary' }
    default { throw "FACEID_CHANNEL must be stable or canary, not `"$channel`"" }
  }

  # An x64 PowerShell on an ARM64 machine sees AMD64 here and the real CPU in PROCESSOR_ARCHITEW6432.
  $cpu = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
  $arch = if ($cpu -eq 'ARM64') { 'arm64' } else { 'x64' }

  $file = "win-$arch-Taekwondo-UIT-Face-ID-Setup.exe"
  $out = Join-Path ([IO.Path]::GetTempPath()) $file

  $url = "https://faceid.tku.io.vn/$folder/$file"
  Write-Host "Downloading $file"
  # curl.exe ships with Windows 10 1803 and later and draws a progress bar. Invoke-WebRequest's own bar slows the
  # download badly in Windows PowerShell, so it stays off. Plain `curl` is an alias for Invoke-WebRequest there.
  if (Get-Command curl.exe -ErrorAction SilentlyContinue) {
    curl.exe -fL --progress-bar $url -o $out
    if ($LASTEXITCODE -ne 0) { throw "Could not download $url" }
  } else {
    Invoke-WebRequest $url -OutFile $out -UseBasicParsing
  }
  try {
    Start-Process $out -Wait
  } finally {
    Remove-Item $out -ErrorAction SilentlyContinue
  }

  # The installer runs the uninstallers of the Electrobun app that 0.1.3 and earlier installed. They leave its data
  # behind. A channel still registered was not removed, for example because the installer was cancelled.
  $legacy = Join-Path $env:LOCALAPPDATA 'vn.taekwondouit.faceid'
  foreach ($channel in 'stable', 'canary') {
    $registered = Test-Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\vn.taekwondouit.faceid.$channel"
    if (-not $registered -and (Test-Path "$legacy\$channel")) {
      Remove-Item "$legacy\$channel" -Recurse -Force -ErrorAction SilentlyContinue
      Write-Host "Removed the old version's files at $legacy\$channel"
    }
  }
  # Development runs keep their own folder here.
  if ((Test-Path $legacy) -and -not (Get-ChildItem $legacy -Force)) { Remove-Item $legacy }
}
