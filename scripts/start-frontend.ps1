# Start the Wilder World frontend dev server.
# Run from repo root: .\scripts\start-frontend.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root "frontend")

$npmCmd = Get-Command npm -ErrorAction SilentlyContinue
if ($null -eq $npmCmd) {
  Write-Host "Node.js/npm not found. Install Node.js from https://nodejs.org/ and ensure it is on your PATH, then run this script again."
  exit 1
}

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing frontend dependencies..."
  npm install
}

Write-Host "Starting Wilder World frontend on http://localhost:5173 ..."
npm run dev
