# scripts/phase0-accept.ps1 - Phase 0 acceptance (no Docker)
$ErrorActionPreference = 'Continue'

function Fail {
    param([string]$Message)
    Write-Host "FAIL: $Message" -ForegroundColor Red
    exit 1
}
function Ok {
    param([string]$Message)
    Write-Host "PASS: $Message" -ForegroundColor Green
}
function Require-Tool {
    param([string]$Name)
    $cmd = Get-Command $Name -ErrorAction SilentlyContinue
    if ($null -eq $cmd) { Fail "$Name not found on PATH" }
    return $cmd.Source
}

if (-not $PSScriptRoot) { Fail "Run as a file, not pasted into the console." }
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
Write-Host "Root: $root"
Write-Host ""

Require-Tool 'node'  | Out-Null
Require-Tool 'pnpm'  | Out-Null
Require-Tool 'rustc' | Out-Null
Require-Tool 'cargo' | Out-Null

$nodeVersion = & node --version
if ($nodeVersion -notmatch '^v(2[2-9]|[3-9][0-9])') { Fail "Node >= 22 required (found $nodeVersion)" }
Ok "Node $nodeVersion"

$pnpmVersion = & pnpm --version
if ($pnpmVersion -notmatch '^9\.') { Fail "pnpm 9.x required (found $pnpmVersion)" }
Ok "pnpm $pnpmVersion"

$rustVersion = & rustc --version
Ok "$rustVersion"

$perlPath = Require-Tool 'perl'
if ($perlPath -match 'Git') { Fail "Git MSYS Perl is first in PATH; Strawberry must precede it ($perlPath)" }
Ok "Perl $perlPath"

$confPath = Join-Path $root 'product\apps\admin\src-tauri\tauri.conf.json'
if (-not (Test-Path -LiteralPath $confPath)) { Fail "tauri.conf.json missing" }
$conf = Get-Content -LiteralPath $confPath -Raw | ConvertFrom-Json
$csp = $conf.app.security.csp
if ([string]::IsNullOrWhiteSpace($csp)) { Fail "shell CSP is still null" }
if ($csp -notmatch "script-src 'self'") { Fail "shell CSP script-src is not strict" }
Ok "shell CSP strict"

$report = Join-Path $root 'product\spikes\SPIKES.md'
if (-not (Test-Path -LiteralPath $report)) { Fail "SPIKES.md missing" }
if (Select-String -LiteralPath $report -Pattern 'PENDING' -Quiet) { Fail "SPIKES.md still has PENDING fields" }
if (-not (Select-String -LiteralPath $report -Pattern 'custom-protocol' -Quiet)) { Fail "CSP delivery decision not recorded" }
Ok "spike report complete, decision recorded"

$manifest = Join-Path $root 'product\apps\admin\src-tauri\Cargo.toml'
& cargo check --manifest-path $manifest
if ($LASTEXITCODE -ne 0) { Fail "cargo check" }
Ok "cargo check"

& pnpm -C product --filter '@product/admin' build
if ($LASTEXITCODE -ne 0) { Fail "frontend build" }
Ok "frontend build"

$sqlcipher = Join-Path $root 'product\spikes\sqlcipher-spike\Cargo.toml'
& cargo run --manifest-path $sqlcipher
if ($LASTEXITCODE -ne 0) { Fail "SQLCipher spike" }
Ok "SQLCipher spike"

$wasmtime = Join-Path $root 'product\spikes\wasmtime-spike\Cargo.toml'
& cargo run --release --manifest-path $wasmtime
if ($LASTEXITCODE -ne 0) { Fail "Wasmtime spike" }
Ok "Wasmtime spike"

Write-Host ""
Write-Host "PHASE 0 ENGINEERING: PASS" -ForegroundColor Green
Write-Host "Procurement gate open: order the code-signing certificate." -ForegroundColor Yellow
exit 0
