# Run frontend component tests once.
$ErrorActionPreference = "Continue"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $projectRoot "frontend")
npm test -- --run
$code = $LASTEXITCODE
if ($code -ne 0) {
    Write-Host "Frontend tests failed with exit code $code." -ForegroundColor Red
    exit $code
}
Write-Host "Frontend tests passed." -ForegroundColor Green
exit 0
