$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
function Fail($m){ Write-Host "FAIL: $m" -ForegroundColor Red; exit 1 }
function Ok($m){ Write-Host "PASS: $m" -ForegroundColor Green }

$n = node --version;  if ($n -notmatch '^v(2[2-9]|[3-9]\d)') { Fail "node>=22 ($n)" }; Ok "node $n"
$p = pnpm --version;  if ($p -notmatch '^9\.') { Fail "pnpm 9 ($p)" }; Ok "pnpm $p"
Ok (rustc --version)

$perl = (Get-Command perl -ErrorAction SilentlyContinue).Source
if (-not $perl -or $perl -like "*Git*") { Fail "Strawberry Perl must precede Git in PATH (got: $perl)" }
Ok "perl $perl"

cargo check --manifest-path product/apps/admin/src-tauri/Cargo.toml
if ($LASTEXITCODE) { Fail "cargo check" }; Ok "cargo check"

pnpm -C product --filter @product/admin build
if ($LASTEXITCODE) { Fail "frontend build" }; Ok "frontend build"

cargo run --manifest-path product/spikes/sqlcipher-spike/Cargo.toml
if ($LASTEXITCODE) { Fail "sqlcipher spike" }; Ok "sqlcipher spike"

cargo run --release --manifest-path product/spikes/wasmtime-spike/Cargo.toml
if ($LASTEXITCODE) { Fail "wasmtime spike" }; Ok "wasmtime spike"

$conf = Get-Content product/apps/admin/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
if (-not $conf.app.security.csp) { Fail "shell CSP is null" }
if ($conf.app.security.csp -notmatch "script-src 'self'") { Fail "shell CSP script-src not strict" }
Ok "shell CSP strict"

$rep = "product/spikes/SPIKES.md"
if (-not (Test-Path $rep)) { Fail "SPIKES.md missing" }
if (Select-String -Path $rep -Pattern "PENDING" -Quiet) { Fail "SPIKES.md has PENDING fields" }
if (-not (Select-String -Path $rep -Pattern "custom-protocol" -Quiet)) { Fail "CSP delivery decision not recorded" }
Ok "spike report complete + decision recorded"

Write-Host ""
Write-Host "PHASE 0 ENGINEERING: PASS" -ForegroundColor Green
Write-Host "Procurement gate: code-signing certificates must be ordered (weeks of lead time)." -ForegroundColor Yellow