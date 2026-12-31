# Puts ATS Score Finder on the server, behind the nginx of the hub.
#
#   .\deploy.ps1 -Setup      the first time: also makes the database logins, the keys and the accounts
#   .\deploy.ps1             a new version of the code
#   .\deploy.ps1 -EnvOnly    the same version with new settings from backend\.env
#   .\deploy.ps1 -Accounts   a new version, and sets the passwords of the SEED_ accounts again
#
# Reads backend\.env. Only the settings listed in section 3 are sent, never the whole file: the keys and
# the database passwords of the live app are made on the server and stay there.
# The images are built here, because the server has little memory to spare.
# What happens on the server is in backend\deploy\hub\server.sh.
param([switch]$Setup, [switch]$EnvOnly, [switch]$Accounts, [string]$EnvFile = "$PSScriptRoot\backend\.env", [switch]$SkipGitHubCheck)

Set-StrictMode -Off
$ErrorActionPreference = "Stop"
# Holds the settings for a moment, so it goes whatever happens.
$stage = Join-Path $PSScriptRoot '.deploy'
function Clear-Stage { if (Test-Path $stage) { Remove-Item -Recurse -Force $stage } }
function Stop-Deploy($why) { Clear-Stage; Write-Host "NOT DEPLOYED. $why" -ForegroundColor Red; exit 1 }
function Write-Step($text) { Write-Host $text -ForegroundColor Yellow }
function Write-Ok($text) { Write-Host "   OK $text" -ForegroundColor Gray }

# -- 1. Settings -------------------------------------------------------------------------------------------
if (-not (Test-Path $EnvFile)) { Stop-Deploy "$EnvFile not found." }
$cfg = @{}
Get-Content $EnvFile -Encoding UTF8 | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith('#') -and $line -match '=') {
        $key, $val = $line -split '=', 2
        $cfg[$key.Trim()] = $val.Trim() -replace '^"(.*)"$', '$1' -replace "^'(.*)'$", '$1'
    }
}
foreach ($name in 'DEPLOY_HOST', 'DEPLOY_USERNAME', 'DEPLOY_SSH_KEY', 'DEPLOY_PORT', 'DEPLOY_PROJECT_NAME', 'PUBLIC_URL', 'DB_NAME',
    'SEED_COMPANY_NAME', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM') {
    if (-not $cfg[$name]) { Stop-Deploy "$name must be set in $EnvFile" }
}
$KEY = $cfg['DEPLOY_SSH_KEY']
if (-not (Test-Path -LiteralPath $KEY)) { Stop-Deploy "SSH key not found: $KEY" }
$SSH_PORT = if ($cfg['DEPLOY_SSH_PORT']) { $cfg['DEPLOY_SSH_PORT'] } else { '22' }
$PORT = $cfg['DEPLOY_PORT']
$TARGET = "$($cfg['DEPLOY_USERNAME'])@$($cfg['DEPLOY_HOST'])"
$DIR = "/home/$($cfg['DEPLOY_USERNAME'])/$($cfg['DEPLOY_PROJECT_NAME'])"
$APP_URL = $cfg['PUBLIC_URL'].TrimEnd('/')
$appName = ([Uri]$APP_URL).AbsolutePath.Trim('/')
if ($APP_URL -notmatch '^https://' -or $appName -notmatch '^[a-z0-9-]+$') { Stop-Deploy "PUBLIC_URL must look like https://hub.example.com/ats" }
$DB_CONTAINER = if ($cfg['DEPLOY_DB_CONTAINER']) { $cfg['DEPLOY_DB_CONTAINER'] } else { 'attendance-db' }
$DB_NETWORK = if ($cfg['DEPLOY_DB_NETWORK']) { $cfg['DEPLOY_DB_NETWORK'] } else { 'attendance_db_default' }

# These accounts can be tried by anyone on the internet, so the same rule holds as for everyone who picks a password in the app.
$sendAccounts = $Setup -or $Accounts
if ($sendAccounts) {
    foreach ($name in 'SEED_SUPERADMIN', 'SEED_SUPERADMIN2', 'SEED_HR') {
        if ($cfg["${name}_EMAIL"] -and "$($cfg["${name}_PASSWORD"])".Length -lt 10) { Stop-Deploy "${name}_PASSWORD needs at least 10 characters." }
    }
}

# -- 2. Only code that is on GitHub's main reaches the server ------------------------------------------------
if (-not $EnvOnly) {
    $ErrorActionPreference = "Continue"   # PowerShell 5.1 stops at anything a program writes to stderr. The exit code decides.
    $commit = (& git -C $PSScriptRoot rev-parse HEAD | Out-String).Trim()
    $dirty = (& git -C $PSScriptRoot status --porcelain | Out-String).Trim()
    $why = if ($dirty) { "There are changes that are not committed:`n$dirty" }
    if (-not $why -and -not $SkipGitHubCheck) {
        & git -C $PSScriptRoot fetch --quiet origin main
        $fetched = $LASTEXITCODE -eq 0
        $branch = (& git -C $PSScriptRoot rev-parse --abbrev-ref HEAD | Out-String).Trim()
        $remote = (& git -C $PSScriptRoot rev-parse origin/main | Out-String).Trim()
        $why = if (-not $fetched) { "GitHub could not be reached, so main cannot be checked." }
            elseif ($branch -ne 'main') { "You are on '$branch'. Merge it into main first, then: git switch main; git pull" }
            elseif ($commit -ne $remote) { "Your main differs from GitHub's. Run git pull or git push first." }
    }
    $ErrorActionPreference = "Stop"
    if ($why) { Stop-Deploy $why }
    $TAG = $commit.Substring(0, 12)
}

Write-Host "`nATS Score Finder -> $APP_URL  ($TARGET, $DIR)" -ForegroundColor Cyan
Write-Host "Database: $($cfg['DB_NAME']) in $DB_CONTAINER`n" -ForegroundColor Cyan

# A stalled connection must fail, not hang.
$SSH_OPTS = @('-i', $KEY, '-o', 'IdentitiesOnly=yes', '-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=accept-new',
    '-o', 'ConnectTimeout=15', '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=6')

# ssh ends with 255 only when the connection failed, so a command that failed by itself is not run again.
# -n: without it ssh waits for ever on the input of this window. Not in $SSH_OPTS, because `scp -n` sends nothing.
function Invoke-Server($cmd, [switch]$Show, [switch]$MayFail) {
    $ErrorActionPreference = "Continue"
    for ($try = 1; $try -le 3; $try++) {
        if ($Show) { & ssh -n @SSH_OPTS -p $SSH_PORT $TARGET $cmd 2>&1 | ForEach-Object { Write-Host "   $_" }; $out = '' }
        else { $out = (& ssh -n @SSH_OPTS -p $SSH_PORT $TARGET $cmd 2>&1 | Out-String).Trim() }
        if ($LASTEXITCODE -ne 255) { break }
        if ($try -lt 3) { Write-Host "   connection failed, trying again ($try/3)..." -ForegroundColor Yellow; Start-Sleep -Seconds 10 }
    }
    if ($LASTEXITCODE -ne 0 -and -not $MayFail) { Stop-Deploy $(if ($Show) { "What went wrong is in the lines above." } else { "The server said: $out" }) }
    return $out
}
# From inside the folder, so that scp does not take the D of D:\ for a server. -O: this server has no sftp.
function Send-File($name, $to) {
    $ErrorActionPreference = "Continue"
    Push-Location $stage
    try {
        for ($try = 1; $try -le 3; $try++) {
            $out = & scp -O @SSH_OPTS -P $SSH_PORT -q $name "${TARGET}:$to" 2>&1
            if ($LASTEXITCODE -eq 0) { return }
            if ($try -lt 3) { Write-Host "   sending $name failed, trying again ($try/3)..." -ForegroundColor Yellow; Start-Sleep -Seconds 10 }
        }
    } finally { Pop-Location }
    Stop-Deploy "Sending $name failed: $out"
}
function Write-Unix($name, $lines) { [IO.File]::WriteAllText((Join-Path $stage $name), (($lines -join "`n") -replace "`r", '') + "`n") }

# -- Is everything there? ----------------------------------------------------------------------------------
Write-Step "Checking the server..."
$state = Invoke-Server "docker inspect -f '{{.State.Status}}' $DB_CONTAINER && docker network inspect -f found $DB_NETWORK" -MayFail
if ($state -notmatch 'running' -or $state -notmatch 'found') { Stop-Deploy "The database container $DB_CONTAINER or its network $DB_NETWORK is not running: $state" }
Write-Ok "$DB_CONTAINER is running"
$isSetUp = (Invoke-Server "test -f $DIR/env/keys.env && echo yes || echo no") -eq 'yes'
if (-not $isSetUp -and -not $Setup) { Stop-Deploy "The app is not set up on this server yet. The first time, run: .\deploy.ps1 -Setup" }
if (-not $isSetUp -and (Invoke-Server "ss -ltnH | grep -q ':$PORT ' && echo used || echo free") -ne 'free') { Stop-Deploy "Port $PORT is used by another app on the server." }

Clear-Stage
New-Item -ItemType Directory $stage | Out-Null
try {
    # -- 3. Build ------------------------------------------------------------------------------------------
    if (-not $EnvOnly) {
        Write-Step "Building version $TAG here (a few minutes the first time)..."
        $ErrorActionPreference = "Continue"
        # From the commit, not from the folder: nothing that is only on this computer can slip in.
        & git -C $PSScriptRoot archive -o "$stage\code.tar" $commit backend frontend
        # The tar of Windows. The one that comes with Git takes D: for a server.
        & "$env:SystemRoot\System32\tar.exe" -xf "$stage\code.tar" -C $stage
        if ($LASTEXITCODE -ne 0) { Stop-Deploy "The code could not be unpacked." }
        foreach ($image in @(@('ats-app', 'backend', @()), @('ats-web', 'frontend', @('--build-arg', "BASE_PATH=/$appName/", '--build-arg', 'FRONT=hub.conf')))) {
            $extra = $image[2]
            $out = & docker build -q --platform linux/amd64 --provenance=false -t "$($image[0]):$TAG" @extra -f "$stage\$($image[1])\deploy\Dockerfile" "$stage\$($image[1])" 2>&1
            if ($LASTEXITCODE -ne 0) { Stop-Deploy "Building $($image[0]) failed. Is Docker Desktop running?`n$($out | Out-String)" }
            Write-Ok $image[0]
        }
        & docker save -o "$stage\images.tar" "ats-app:$TAG" "ats-web:$TAG"
        if ($LASTEXITCODE -ne 0) { Stop-Deploy "The images could not be saved." }
        $ErrorActionPreference = "Stop"
    }

    # -- 4. Send -------------------------------------------------------------------------------------------
    Write-Step "Sending settings..."
    # The app's own emails (invitations, password resets) leave through the same mail server as the company's.
    Write-Unix 'app.env' @(
        'NODE_ENV=production', 'LOG_LEVEL=info', "APP_URL=$APP_URL", 'API_PORT=3000', 'STORAGE_PATH=/storage', 'WORKER_MAX_PARALLEL=1',
        "SEED_COMPANY_NAME=$($cfg['SEED_COMPANY_NAME'])",
        "SMTP_HOST=$($cfg['SMTP_HOST'])", "SMTP_PORT=$($cfg['SMTP_PORT'])", "SMTP_USER=$($cfg['SMTP_USER'])", "SMTP_PASS=$($cfg['SMTP_PASS'])", "SMTP_FROM=$($cfg['SMTP_FROM'])",
        "PLATFORM_SMTP_HOST=$($cfg['SMTP_HOST'])", "PLATFORM_SMTP_PORT=$($cfg['SMTP_PORT'])", "PLATFORM_SMTP_USER=$($cfg['SMTP_USER'])", "PLATFORM_SMTP_PASSWORD=$($cfg['SMTP_PASS'])", "PLATFORM_MAIL_FROM=$($cfg['SMTP_FROM'])"
    )
    Write-Unix 'server.env' @("PORT=$PORT", "DB_CONTAINER=$DB_CONTAINER", "DB_NETWORK=$DB_NETWORK", "DB_NAME=$($cfg['DB_NAME'])")
    foreach ($name in 'docker-compose.yml', 'server.sh') { Write-Unix $name ([IO.File]::ReadAllText("$PSScriptRoot\backend\deploy\hub\$name").TrimEnd()) }
    Invoke-Server "umask 077; mkdir -p $DIR/env && chmod 700 $DIR $DIR/env" | Out-Null
    foreach ($name in 'docker-compose.yml', 'server.sh', 'server.env') { Send-File $name "$DIR/$name" }
    Send-File 'app.env' "$DIR/env/app.env"
    if ($sendAccounts) {
        Write-Unix 'accounts.env' ($cfg.Keys | Where-Object { $_ -match '^SEED_.*_(EMAIL|PASSWORD)$' } | ForEach-Object { "$_=$($cfg[$_])" })
        Send-File 'accounts.env' "$DIR/env/accounts.env"
    }
    Invoke-Server "chmod 600 $DIR/env/*.env" | Out-Null
    Write-Ok "settings"
    if (-not $EnvOnly) {
        Write-Step "Sending the app ($([math]::Round((Get-Item "$stage\images.tar").Length / 1MB)) MB, this can take a while)..."
        Send-File 'images.tar' "$DIR/images.tar"
        Invoke-Server "cd $DIR && docker load -q -i images.tar; r=`$?; rm -f images.tar; exit `$r" | Out-Null
        Write-Ok "app"
    }

    # -- 5. Start ------------------------------------------------------------------------------------------
    if ($Setup) { Write-Step "Setting up the database logins and keys..."; Invoke-Server "bash $DIR/server.sh setup" -Show }
    Write-Step "Starting..."
    Invoke-Server "bash $DIR/server.sh $(if ($EnvOnly) { 'restart' } else { "start $TAG" })" -Show

    # -- 6. Link to the hub --------------------------------------------------------------------------------
    # One file per app in apps/, which the hub's https server includes. Only the reload needs sudo.
    $hubDir = '/etc/nginx/satyahq-hub'
    $conf = "$hubDir/apps/$appName.conf"
    Write-Unix 'hub.conf' @"
# $APP_URL  ->  127.0.0.1:$PORT   (written by the deploy.ps1 of ATS Score Finder)
location = /$appName { return 301 /$appName/; }
location ^~ /$appName/ {
    proxy_pass http://127.0.0.1:$PORT/;   # the slash at the end takes /$appName off before the app sees it
    proxy_http_version 1.1;
    proxy_set_header Host `$host;
    proxy_set_header Connection '';
    proxy_set_header X-Real-IP `$remote_addr;
    access_log off;                       # links in emails hold a token. The app keeps a log without it
    client_max_body_size 210m;            # a ZIP of resumes. The app has its own, smaller limits
    proxy_request_buffering off;
    proxy_buffering off;
    proxy_read_timeout 1h;                # the connection that tells open pages what changed
}
"@
    $sha = (Get-FileHash "$stage\hub.conf" -Algorithm SHA256).Hash.ToLower()
    if ((Invoke-Server "sha256sum $conf 2>/dev/null" -MayFail) -match $sha) { Write-Ok "$APP_URL is linked" }
    else {
        Write-Step "Linking $APP_URL..."
        if ((Invoke-Server "grep -qF 'include $hubDir/apps/*.conf;' $hubDir/$(([Uri]$APP_URL).Host).conf && echo yes || echo no") -ne 'yes') { Stop-Deploy "The hub's nginx does not include $hubDir/apps. The app runs on port $PORT of the server, but has no public address." }
        Invoke-Server "if [ -f $conf ]; then cp $conf $DIR/hub.conf.before; else rm -f $DIR/hub.conf.before; fi" | Out-Null
        Send-File 'hub.conf' $conf
        Write-Host "   The server may ask for your password now, to reload nginx." -ForegroundColor Yellow
        $ErrorActionPreference = "Continue"
        & ssh -t @SSH_OPTS -p $SSH_PORT $TARGET "sudo nginx -t && sudo systemctl reload nginx"
        $linked = $LASTEXITCODE -eq 0
        $ErrorActionPreference = "Stop"
        if (-not $linked) {
            Invoke-Server "if [ -f $DIR/hub.conf.before ]; then cat $DIR/hub.conf.before > $conf; else rm -f $conf; fi" | Out-Null
            Stop-Deploy "nginx was not reloaded, so the link was taken back. The app itself runs on port $PORT of the server. Run this again to link it."
        }
    }
} finally { Clear-Stage }

# -- 7. Does it answer for everyone? -------------------------------------------------------------------------
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
try {
    $health = Invoke-WebRequest -Uri "$APP_URL/api/v1/health" -UseBasicParsing -TimeoutSec 15
    $page = Invoke-WebRequest -Uri "$APP_URL/login" -UseBasicParsing -TimeoutSec 15
    if ($health.Content -notmatch '"db":"ok"' -or $page.Content -notmatch 'id="root"') { throw "another app answered" }
} catch { Write-Host "It runs on the server, but $APP_URL does not answer as it should: $($_.Exception.Message)" -ForegroundColor Red; exit 1 }
Write-Host "`nLIVE: $APP_URL" -ForegroundColor Green
if ($Setup) { Write-Host "Now copy the folder $DIR/env from the server into your password manager. Without the keys in it, stored resumes can never be read again." -ForegroundColor Yellow }
