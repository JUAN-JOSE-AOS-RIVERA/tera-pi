<#
.SYNOPSIS
  Compila el frontend Angular y lo despliega en la VPS Hostinger (https://tera-pi.pygmalion.cloud).
.EXAMPLE
  .\deploy\deploy-frontend.ps1
  .\deploy\deploy-frontend.ps1 -SshHost terapi -SkipBuild
#>
[CmdletBinding()]
param(
  [string]$SshHost = 'terapi',
  [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$RepoRoot = Split-Path -Parent $PSScriptRoot
$FrontendDir = Join-Path $RepoRoot 'frontend'
$DistBrowser = Join-Path $FrontendDir 'dist\epictenes-web\browser'
$ArchivePath = Join-Path $env:TEMP 'epictenes-frontend.tar.gz'

if (-not $SkipBuild) {
  Write-Host '==> Compilando Angular en modo producción...' -ForegroundColor Cyan
  $env:PATH = "C:\Program Files\nodejs;$env:PATH"
  Push-Location $FrontendDir
  try {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw 'Falló npm.cmd run build' }
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path (Join-Path $DistBrowser 'index.html'))) {
  throw "No se encontró index.html en $DistBrowser"
}

if (Test-Path $ArchivePath) { Remove-Item -Force $ArchivePath }

Write-Host '==> Empaquetando dist/epictenes-web/browser...' -ForegroundColor Cyan
tar -czf $ArchivePath -C $DistBrowser .
if ($LASTEXITCODE -ne 0) { throw 'Falló tar' }

Write-Host "==> Subiendo archivo y script a ${SshHost}..." -ForegroundColor Cyan
scp $ArchivePath "${SshHost}:/tmp/epictenes-frontend.tar.gz"
if ($LASTEXITCODE -ne 0) { throw 'Falló scp del archivo frontend' }

scp (Join-Path $PSScriptRoot 'deploy-frontend.sh') "${SshHost}:/tmp/deploy-frontend.sh"
if ($LASTEXITCODE -ne 0) { throw 'Falló scp de deploy-frontend.sh' }

Write-Host "==> Publicando en ${SshHost} (pedirá contraseña sudo)..." -ForegroundColor Cyan
ssh -t $SshHost "sed -i 's/\r$//' /tmp/deploy-frontend.sh && sudo bash /tmp/deploy-frontend.sh /tmp/epictenes-frontend.tar.gz && rm -f /tmp/deploy-frontend.sh"
if ($LASTEXITCODE -ne 0) { throw 'Falló el despliegue remoto del frontend' }

Remove-Item -Force $ArchivePath -ErrorAction SilentlyContinue
Write-Host '==> Frontend desplegado en https://tera-pi.pygmalion.cloud' -ForegroundColor Green
