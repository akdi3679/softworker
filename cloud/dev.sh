#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "[dev] starting postgres + minio"
docker compose -f docker-compose.dev.yml up -d
docker compose -f docker-compose.dev.yml ps

echo "[dev] waiting for health/deep..."
for i in {1..30}; do
  if curl -sf http://localhost:8787/health/deep >/dev/null 2>&1; then
    echo "[dev] cloud healthy"; break
  fi
  sleep 1
done

echo "[dev] cloud dev server (Ctrl-C to stop)"
pnpm dev