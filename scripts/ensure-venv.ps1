# Create the 'wilderworld' venv and install all requirements.
# Run from repo root: .\scripts\ensure-venv.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$venvName = "wilderworld"
$venvDir  = Join-Path $root $venvName

if (-not (Test-Path $venvDir)) {
  Write-Host "Creating virtual environment '$venvName'..."
  python -m venv $venvDir
}

# Activate
$activateScript = Join-Path $venvDir "Scripts\Activate.ps1"
& $activateScript

# Install backend requirements
Write-Host "Installing backend requirements..."
pip install -r (Join-Path $root "backend\requirements.txt")

# Install frontend dependencies (if node_modules missing)
$frontendDir = Join-Path $root "frontend"
if ((Test-Path (Join-Path $frontendDir "package.json")) -and -not (Test-Path (Join-Path $frontendDir "node_modules"))) {
  $npmCmd = Get-Command npm -ErrorAction SilentlyContinue
  if ($null -ne $npmCmd) {
    Write-Host "Installing frontend dependencies..."
    Set-Location $frontendDir
    npm install
    Set-Location $root
  } else {
    Write-Host "Node.js/npm not found. Skipping frontend dependency install. Install Node.js from https://nodejs.org/ then run this script again (or run .\scripts\start-frontend.ps1) to install frontend dependencies."
  }
}

Write-Host "`nDone! Environment '$venvName' is active and dependencies are installed."
