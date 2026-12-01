# DevFlow backend launcher (Windows PowerShell)
# Loads backend\.env into the process environment, then runs Spring Boot.
# Nothing is installed system-wide and no secret is printed.

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $projectRoot "backend"
$envFile = Join-Path $backend ".env"

$jdk = Join-Path $env:USERPROFILE ".jdks\temurin-21"
if (Test-Path (Join-Path $jdk "bin\java.exe")) {
    $env:JAVA_HOME = $jdk
    $env:Path = "$jdk\bin;$env:Path"
} elseif (-not $env:JAVA_HOME) {
    throw "Java 21 was not found. Install Temurin 21 or set JAVA_HOME."
}

if (-not (Test-Path $envFile)) {
    throw "backend\.env is missing. Run database\setup-sqlserver.ps1 first."
}
Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*#' -or $_ -notmatch '=') { return }
    $name, $value = $_ -split '=', 2
    [Environment]::SetEnvironmentVariable($name.Trim(), $value, 'Process')
}

# The packaged application defaults to no demo seed. This local launcher keeps
# the demo experience unless backend\.env explicitly disables it. The seeder
# refuses to run outside localhost unless ALLOW_REMOTE_DEMO_SEED=true.
if ([string]::IsNullOrWhiteSpace($env:SEED_DEMO_DATA)) {
    $env:SEED_DEMO_DATA = "true"
}

$javaVersion = cmd.exe /c "java -version 2>&1"
Write-Host "Java: $($javaVersion -split "`r?`n" | Select-Object -First 1)" -ForegroundColor DarkGray
Write-Host "Starting DevFlow backend on http://localhost:8080" -ForegroundColor Green
Write-Host "API docs: http://localhost:8080/swagger-ui.html" -ForegroundColor DarkGray
Write-Host "Health:   http://localhost:8080/actuator/health" -ForegroundColor DarkGray
Write-Host ""

Set-Location $backend
& ".\mvnw.cmd" spring-boot:run
