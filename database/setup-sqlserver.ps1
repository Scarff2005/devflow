# ============================================================================
# DevFlow - SQL Server 2025 Express local development setup
# ----------------------------------------------------------------------------
# This script makes only the changes required for a local JDBC application:
#   1. Enables TCP/IP for the SQLEXPRESS instance on port 1433.
#   2. Enables mixed-mode authentication (Windows + SQL logins).
#   3. Restarts the SQL Server instance.
#   4. Creates the DevFlow and DevFlowTest databases.
#   5. Creates a dedicated devflow_app SQL login with a generated password.
#   6. Writes the generated credentials to backend/.env (git-ignored).
#
# It does NOT open firewall ports, change the 'sa' account, or touch other
# databases. TCP stays reachable on the local machine; Windows Firewall still
# blocks inbound port 1433 from the network unless you explicitly allow it.
#
# Run from a normal PowerShell window. The script will request elevation (UAC)
# because registry and service changes require administrator rights.
# ============================================================================

[CmdletBinding()]
param(
    [string]$InstanceName = "SQLEXPRESS",
    [int]$Port = 1433
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$LogPath = Join-Path $PSScriptRoot "setup-sqlserver.log"
$EnvPath = Join-Path $ProjectRoot "backend\.env"

function Write-Step([string]$Message) {
    $line = "[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message
    Write-Host $line
    Add-Content -Path $LogPath -Value $line -Encoding UTF8
}

function Test-IsAdministrator {
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

# --- Elevate once, then continue ------------------------------------------
if (-not (Test-IsAdministrator)) {
    Write-Host ""
    Write-Host "DevFlow SQL Server setup needs administrator rights." -ForegroundColor Yellow
    Write-Host "Windows will show a UAC prompt. Review it and choose Yes." -ForegroundColor Yellow
    Write-Host ""
    $arguments = @(
        "-NoProfile",
        "-ExecutionPolicy", "Bypass",
        "-File", "`"$PSCommandPath`"",
        "-InstanceName", "`"$InstanceName`"",
        "-Port", $Port
    )
    $process = Start-Process -FilePath "powershell.exe" -Verb RunAs -ArgumentList $arguments -Wait -PassThru
    if ($process.ExitCode -ne 0) {
        Write-Host "Elevated setup exited with code $($process.ExitCode). See $LogPath" -ForegroundColor Red
    } else {
        Write-Host "Setup log: $LogPath" -ForegroundColor Green
    }
    exit $process.ExitCode
}

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $EnvPath) | Out-Null

try {
    Write-Step "Starting DevFlow SQL Server setup for instance '$InstanceName'."

    # --- Locate the instance's registry configuration ---------------------
    $instanceNamesKey = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL"
    $instanceId = (Get-ItemProperty -Path $instanceNamesKey -ErrorAction Stop).$InstanceName
    if (-not $instanceId) {
        throw "SQL Server instance '$InstanceName' was not found in the registry. Check the instance name."
    }
    $instanceRoot = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$instanceId\MSSQLServer"
    $serviceName = "MSSQL`$$InstanceName"
    Write-Step "Instance ID: $instanceId. Service: $serviceName."

    $service = Get-Service -Name $serviceName -ErrorAction Stop
    if ($service.Status -ne "Running") {
        Write-Step "Starting SQL Server service..."
        Start-Service -Name $serviceName
        (Get-Service -Name $serviceName).WaitForStatus("Running", [TimeSpan]::FromSeconds(60))
    }

    # --- 1. Enable TCP/IP on a static local port -------------------------
    $tcpKey = Join-Path $instanceRoot "SuperSocketNetLib\Tcp"
    if (-not (Test-Path $tcpKey)) { throw "TCP configuration key not found: $tcpKey" }

    Set-ItemProperty -Path $tcpKey -Name "Enabled" -Value 1
    Set-ItemProperty -Path $tcpKey -Name "ListenOnAllIPs" -Value 1
    Set-ItemProperty -Path (Join-Path $tcpKey "IPAll") -Name "TcpPort" -Value "$Port"
    Set-ItemProperty -Path (Join-Path $tcpKey "IPAll") -Name "TcpDynamicPorts" -Value ""

    # Enable every configured IP address so the listener always starts.
    Get-ChildItem -Path $tcpKey | Where-Object { $_.PSChildName -like "IP*" -and $_.PSChildName -ne "IPAll" } | ForEach-Object {
        Set-ItemProperty -Path $_.PSPath -Name "Enabled" -Value 1
        Set-ItemProperty -Path $_.PSPath -Name "TcpDynamicPorts" -Value ""
        Set-ItemProperty -Path $_.PSPath -Name "TcpPort" -Value "$Port"
    }
    Write-Step "TCP/IP enabled on port $Port."

    # --- 2. Enable mixed-mode authentication -----------------------------
    Set-ItemProperty -Path $instanceRoot -Name "LoginMode" -Value 2
    Write-Step "Mixed-mode authentication enabled (Windows + SQL logins)."

    # --- 3. Restart the instance -----------------------------------------
    Write-Step "Restarting $serviceName (this takes a few seconds)..."
    Restart-Service -Name $serviceName -Force
    (Get-Service -Name $serviceName).WaitForStatus("Running", [TimeSpan]::FromSeconds(90))

    $listening = $false
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $client = New-Object System.Net.Sockets.TcpClient
            $client.Connect("127.0.0.1", $Port)
            $listening = $client.Connected
            $client.Close()
            if ($listening) { break }
        } catch { Start-Sleep -Milliseconds 500 }
    }
    if (-not $listening) { throw "SQL Server did not start listening on port $Port. Check the service and SQL Server error log." }
    Write-Step "SQL Server is listening on 127.0.0.1:$Port."

    # --- 4. Generate the application password ----------------------------
    $alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#%^&*()-_=+"
    $bytes = New-Object byte[] 32
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($bytes)
    $rng.Dispose()
    $passwordChars = for ($i = 0; $i -lt $bytes.Length; $i++) {
        $alphabet[$bytes[$i] % $alphabet.Length]
    }
    $password = -join $passwordChars
    # Guarantee all four complexity classes for SQL Server's password policy.
    $password = "Df7!" + $password
    $escapedPassword = $password.Replace("'", "''")

    # --- 5. Create databases, login and user -----------------------------
    $sql = @"
SET NOCOUNT ON;
IF DB_ID(N'DevFlow') IS NULL
BEGIN
    CREATE DATABASE [DevFlow];
END
IF DB_ID(N'DevFlowTest') IS NULL
BEGIN
    CREATE DATABASE [DevFlowTest];
END
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'devflow_app')
BEGIN
    CREATE LOGIN [devflow_app] WITH PASSWORD = N'$escapedPassword', CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
END
ELSE
BEGIN
    ALTER LOGIN [devflow_app] WITH PASSWORD = N'$escapedPassword', CHECK_POLICY = ON, CHECK_EXPIRATION = OFF;
    ALTER LOGIN [devflow_app] ENABLE;
END
"@
    Write-Step "Creating databases and the devflow_app login..."
    $sql | sqlcmd -S "localhost,$Port" -E -C -b | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to create databases/login (sqlcmd exit $LASTEXITCODE)." }

    foreach ($db in @("DevFlow", "DevFlowTest")) {
        $dbSql = @"
SET NOCOUNT ON;
USE [$db];
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'devflow_app')
BEGIN
    CREATE USER [devflow_app] FOR LOGIN [devflow_app];
END
IF IS_ROLEMEMBER('db_owner', 'devflow_app') = 0
BEGIN
    ALTER ROLE [db_owner] ADD MEMBER [devflow_app];
END
"@
        $dbSql | sqlcmd -S "localhost,$Port" -E -C -b | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Failed to configure database user in $db." }
        Write-Step "Granted devflow_app db_owner on $db."
    }

    # --- 6. Verify the SQL login over TCP --------------------------------
    $env:SQLCMDPASSWORD = $password
    $verify = "SELECT DB_NAME() AS db, SUSER_SNAME() AS login_name, @@VERSION AS version" |
        sqlcmd -S "localhost,$Port" -U "devflow_app" -d "DevFlow" -C -b -W
    $env:SQLCMDPASSWORD = $null
    if ($LASTEXITCODE -ne 0) { throw "SQL login verification failed." }
    Write-Step "SQL login verified over TCP."
    Add-Content -Path $LogPath -Value $verify -Encoding UTF8

    # --- 7. Write credentials to backend/.env ---------------------------
    $envLines = @()
    if (Test-Path $EnvPath) {
        $envLines = Get-Content -Path $EnvPath | Where-Object {
            $_ -notmatch '^(DB_HOST|DB_PORT|DB_NAME|DB_USERNAME|DB_PASSWORD)='
        }
    }
    $envLines += "DB_HOST=localhost"
    $envLines += "DB_PORT=$Port"
    $envLines += "DB_NAME=DevFlow"
    $envLines += "DB_USERNAME=devflow_app"
    $envLines += "DB_PASSWORD=$password"
    [System.IO.File]::WriteAllLines($EnvPath, $envLines, (New-Object System.Text.UTF8Encoding($false)))
    Write-Step "Credentials written to backend\.env (git-ignored)."

    Write-Step "Setup completed successfully."
    Write-Host ""
    Write-Host "Next: start the backend with scripts\start-backend.ps1" -ForegroundColor Green
    exit 0
}
catch {
    Write-Step "ERROR: $($_.Exception.Message)"
    Write-Host ""
    Write-Host "Setup failed: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "See $LogPath for details." -ForegroundColor Red
    exit 1
}
