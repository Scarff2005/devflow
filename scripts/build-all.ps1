# Build production artefacts for backend and frontend.
$ErrorActionPreference = "Continue"
$projectRoot = Split-Path -Parent $PSScriptRoot
$jdk = Join-Path $env:USERPROFILE ".jdks\temurin-21"
if (Test-Path (Join-Path $jdk "bin\java.exe")) {
    $env:JAVA_HOME = $jdk
    $env:Path = "$jdk\bin;$env:Path"
}

Push-Location (Join-Path $projectRoot "backend")
& ".\mvnw.cmd" -B clean package
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Write-Host "Backend build failed." -ForegroundColor Red
    exit $LASTEXITCODE
}
Pop-Location

Push-Location (Join-Path $projectRoot "frontend")
if (-not (Test-Path "node_modules")) {
    Write-Host "Installing frontend dependencies..." -ForegroundColor Yellow
    npm ci
    if ($LASTEXITCODE -ne 0) {
        Pop-Location
        Write-Host "Frontend dependency install failed." -ForegroundColor Red
        exit $LASTEXITCODE
    }
} else {
    Write-Host "Using existing frontend dependencies (run npm ci manually for a clean install)." -ForegroundColor DarkGray
}
npm run build
if ($LASTEXITCODE -ne 0) {
    Pop-Location
    Write-Host "Frontend build failed." -ForegroundColor Red
    exit $LASTEXITCODE
}
Pop-Location

Write-Host ""
Write-Host "Backend jar: backend\target\devflow-backend-0.1.0-SNAPSHOT.jar" -ForegroundColor Green
Write-Host "Frontend:    frontend\dist" -ForegroundColor Green
