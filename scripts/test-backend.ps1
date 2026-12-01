# Run all backend tests against the H2 test profile.
$ErrorActionPreference = "Continue"
$projectRoot = Split-Path -Parent $PSScriptRoot
$jdk = Join-Path $env:USERPROFILE ".jdks\temurin-21"
if (Test-Path (Join-Path $jdk "bin\java.exe")) {
    $env:JAVA_HOME = $jdk
    $env:Path = "$jdk\bin;$env:Path"
}
Set-Location (Join-Path $projectRoot "backend")
& ".\mvnw.cmd" -B test
$code = $LASTEXITCODE
if ($code -ne 0) {
    Write-Host "Backend tests failed with exit code $code." -ForegroundColor Red
    exit $code
}
Write-Host "Backend tests passed." -ForegroundColor Green
exit 0
