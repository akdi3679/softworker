#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "FAIL: $1"; exit 1; }

echo "== toolchain =="
node --version   | grep -qE '^v2[2-9]' || fail "node >= 22"
pnpm --version   | grep -qE '^9\.' || fail "pnpm >= 9"
rustc --version  | grep -qE '1\.(8[0-9]|9[0-9])' || fail "rust >= 1.80"
docker --version >/dev/null || fail "docker"

echo "== compose =="
docker compose -f platform-cloud/docker-compose.dev.yml ps --status running | grep -q postgres || fail "postgres not running"
docker compose -f platform-cloud/docker-compose.dev.yml ps --status running | grep -q minio    || fail "minio not running"

echo "== cloud health =="
curl -sf http://localhost:8787/health      | grep -q '"ok":true' || fail "/health"
curl -sf http://localhost:8787/health/deep | grep -q '"ok":true' || fail "/health/deep"

echo "== admin build (no window) =="
cd product/apps/admin
cargo check --manifest-path src-tauri/Cargo.toml >/dev/null 2>&1 || fail "cargo check"
cd ../..

echo "PHASE 0: PASS"