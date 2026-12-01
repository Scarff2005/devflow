# Build production artefacts for backend and frontend.
$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$jdk = Join-Path $env:USERPROFILE ".jdks\temurin-21"
if (Test-Path (Join-Path $jdk "bin\java.exe")) {
    $env:JAVA_HOME = $jdk
    $env:Path = "$jdk\bin;$env:Path"
}

Push-Location (Join-Path $projectRoot "backend")
& ".\mvnw.cmd" -B clean package
Pop-Location

Push-Location (Join-Path $projectRoot "frontend")
npm ci
npm run build
Pop-Location

Write-Host ""
Write-Host "Backend jar: backend\target\devflow-backend-0.1.0-SNAPSHOT.jar" -ForegroundColor Green
Write-Host "Frontend:    frontend\dist" -ForegroundColor Green
