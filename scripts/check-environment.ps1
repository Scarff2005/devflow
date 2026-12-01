# Verify the local DevFlow toolchain and SQL Server connection.
# This script does not change any settings.
$ErrorActionPreference = "Continue"
$projectRoot = Split-Path -Parent $PSScriptRoot
$jdk = Join-Path $env:USERPROFILE ".jdks\temurin-21"

Write-Host "DevFlow environment check" -ForegroundColor Cyan
Write-Host "-------------------------" -ForegroundColor DarkGray

if (Test-Path (Join-Path $jdk "bin\java.exe")) {
    Write-Host "JDK 21: $(& "$jdk\bin\java.exe" -version 2>&1 | Select-Object -First 1)"
} else {
    Write-Host "JDK 21: NOT FOUND at $jdk" -ForegroundColor Red
}
Write-Host "Node:   $(node -v 2>&1)"
Write-Host "npm:    $(npm -v 2>&1)"
Write-Host "Git:    $(git --version 2>&1)"

$envFile = Join-Path $projectRoot "backend\.env"
if (Test-Path $envFile) {
    $values = @{}
    Get-Content $envFile | Where-Object { $_ -match '=' -and $_ -notmatch '^\s*#' } | ForEach-Object {
        $name, $value = $_ -split '=', 2
        $values[$name.Trim()] = $value
    }
    if ($values.ContainsKey("DB_USERNAME") -and $values.ContainsKey("DB_PASSWORD")) {
        $env:SQLCMDPASSWORD = $values["DB_PASSWORD"]
        $port = if ($values.ContainsKey("DB_PORT")) { $values["DB_PORT"] } else { "1433" }
        $db = if ($values.ContainsKey("DB_NAME")) { $values["DB_NAME"] } else { "DevFlow" }
        $result = "SELECT DB_NAME() AS database_name, SUSER_SNAME() AS login_name" |
            sqlcmd -S "localhost,$port" -U $values["DB_USERNAME"] -d $db -C -W 2>&1
        $env:SQLCMDPASSWORD = $null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "SQL Server: connected" -ForegroundColor Green
            $result | ForEach-Object { Write-Host "  $_" }
        } else {
            Write-Host "SQL Server: connection FAILED" -ForegroundColor Red
            $result | ForEach-Object { Write-Host "  $_" }
        }
    } else {
        Write-Host "SQL Server: backend\.env has no DB credentials" -ForegroundColor Yellow
    }
} else {
    Write-Host "SQL Server: backend\.env is missing" -ForegroundColor Yellow
}
