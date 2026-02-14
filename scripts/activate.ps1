# Activate Wilder World env 'wilderworld' in current shell.
# Run from repo root: .\scripts\activate.ps1
# Prefer venv 'wilderworld'; fall back to conda env if present.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$venvName = "wilderworld"
$venvScript = Join-Path $root "$venvName\Scripts\Activate.ps1"
if (Test-Path $venvScript) {
  & $venvScript
  return
}

if (Get-Command conda -ErrorAction SilentlyContinue) {
  $list = conda env list 2>$null
  if ($list -match $venvName) {
    conda activate $venvName
    return
  }
}

Write-Warning "No venv or conda env '$venvName' found. Run .\scripts\ensure-venv.ps1 first."
