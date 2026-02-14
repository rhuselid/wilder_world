# Start the Wilder World FastAPI backend.
# Run from repo root: .\scripts\start-backend.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

# Activate venv first
$venvScript = Join-Path $root "wilderworld\Scripts\Activate.ps1"
if (Test-Path $venvScript) {
  & $venvScript
} else {
  Write-Warning "No venv found. Run .\scripts\ensure-venv.ps1 first."
  exit 1
}

Write-Host "Starting Wilder World backend on http://localhost:8000 ..."
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 --app-dir backend
