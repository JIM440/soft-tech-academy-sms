param([switch]$InitializeOnly)
$ErrorActionPreference = "Stop"
$platformRoot = Split-Path -Parent $PSScriptRoot
$dbDir = Join-Path $platformRoot ".local-postgres"
$envFile = Join-Path $platformRoot ".env"
$apiEnv = Join-Path $platformRoot "apps\api\.env"
$pgBin = if ($env:POSTGRES_BIN) { $env:POSTGRES_BIN } else { "C:\Program Files\PostgreSQL\18\bin" }

foreach ($tool in @("initdb.exe", "pg_ctl.exe", "createdb.exe")) {
  if (!(Test-Path (Join-Path $pgBin $tool))) { throw "Missing $tool in $pgBin. Install PostgreSQL 18 or set POSTGRES_BIN." }
}

if (!(Test-Path $dbDir)) {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $dbBytes = New-Object byte[] 24
  $jwtBytes = New-Object byte[] 48
  $rng.GetBytes($dbBytes)
  $rng.GetBytes($jwtBytes)
  $rng.Dispose()
  $dbPassword = "softtech_" + [BitConverter]::ToString($dbBytes).Replace("-", "").ToLowerInvariant()
  $jwtSecret = [Convert]::ToBase64String($jwtBytes)
  $passwordFile = Join-Path $env:TEMP ("softtech-pg-" + [guid]::NewGuid().ToString("N") + ".txt")
  try {
    Set-Content -LiteralPath $passwordFile -Value $dbPassword -NoNewline
    & (Join-Path $pgBin "initdb.exe") -D $dbDir -U softtech -A scram-sha-256 --pwfile $passwordFile --encoding=UTF8 --no-locale
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL initialization failed with exit code $LASTEXITCODE." }
  } finally {
    Remove-Item -LiteralPath $passwordFile -Force -ErrorAction SilentlyContinue
  }
  $dbUrl = "postgresql://softtech:$dbPassword@127.0.0.1:5434/softtech_sms?schema=public"
  @"
DATABASE_URL="$dbUrl"
DIRECT_URL="$dbUrl"
PORT=4000
JWT_ACCESS_SECRET="$jwtSecret"
WEB_ORIGINS="http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:8081"
CLOUDINARY_CLOUD_NAME=""
CLOUDINARY_API_KEY=""
CLOUDINARY_API_SECRET=""
DEMO_MODE="false"
SEED_SAMPLE_DATA="true"
BOOTSTRAP_ADMIN_EMAIL=""
BOOTSTRAP_ADMIN_NAME=""
BOOTSTRAP_ADMIN_PASSWORD=""
"@ | Set-Content -LiteralPath $envFile -NoNewline
} elseif (!(Test-Path $envFile)) {
  throw "The local database already exists, but $envFile is missing. Restore its DATABASE_URL before starting."
}

$envLines = Get-Content -LiteralPath $envFile
$dbUrlLine = $envLines | Where-Object { $_ -match '^DIRECT_URL=' } | Select-Object -First 1
if (!$dbUrlLine) { throw "DIRECT_URL is missing from $envFile." }
$dbUrl = $dbUrlLine.Substring("DIRECT_URL=".Length).Trim('"')
$parsedUrl = [Uri]$dbUrl
$dbPassword = [Uri]::UnescapeDataString($parsedUrl.UserInfo.Split(":", 2)[1])
$env:PGPASSWORD = $dbPassword

& (Join-Path $pgBin "pg_ctl.exe") -D $dbDir status *> $null
if ($LASTEXITCODE -ne 0) {
  & (Join-Path $pgBin "pg_ctl.exe") -D $dbDir -l (Join-Path $dbDir "server.log") -o "-h 127.0.0.1 -p 5434" start
  if ($LASTEXITCODE -ne 0) { throw "Could not start local PostgreSQL." }
}

$databaseExists = & (Join-Path $pgBin "psql.exe") -h 127.0.0.1 -p 5434 -U softtech -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'softtech_sms'"
if (!$databaseExists -or $databaseExists.Trim() -ne "1") {
  & (Join-Path $pgBin "createdb.exe") -h 127.0.0.1 -p 5434 -U softtech softtech_sms
  if ($LASTEXITCODE -ne 0) { throw "Could not create the SoftTech local database." }
}

if ($InitializeOnly) { Write-Output "Local database is ready."; exit 0 }

Copy-Item -LiteralPath $envFile -Destination $apiEnv -Force
Push-Location $platformRoot
try {
  pnpm db:generate
  if ($LASTEXITCODE -ne 0) { throw "Prisma client generation failed." }
  pnpm db:migrate
  if ($LASTEXITCODE -ne 0) { throw "Database migration failed." }
  pnpm db:seed
  if ($LASTEXITCODE -ne 0) { throw "Local demo directory seed failed." }
  pnpm dev
} finally {
  Pop-Location
}
