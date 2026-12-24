# Phase 0 Spike Report - FoodLab v1
Completed 2026-11-25 · Windows / WebView2

## Spike A - SQLCipher (ADR-005)
| Item | Result |
|---|---|
| Version | SQLCipher 4.20.0 community (SQLite 3.54.1) · libsqlite3-sys 0.40.0 · rusqlite 0.43.0 |
| Key format | PRAGMA key = "x'hex'" confirmed |
| Correct-key reopen | PASS |
| Wrong-key open | PASS - refused (hmac check failed pgno=1 is the expected log) |
| Keyless open | PASS - refused |
| Ciphertext header | PASS - no plaintext SQLite marker |
| VACUUM INTO | Succeeded, output CIPHERTEXT on 4.20.0. Historical plaintext risk did not reproduce. Ban + assertion test retained. |
| sqlcipher_export | PASS - ciphertext, readable with key |
| Windows build requirement | bundled-sqlcipher-vendored-openssl + Strawberry Perl 5.42.3 ahead of Git in PATH. Git MSYS perl lacks Locale::Maketext::Simple. CI inherits this. |

## Spike B - Wasmtime (ADR-006)
| Item | Result |
|---|---|
| Version | 51.0.0 |
| Engine / compile | 0.78 ms / 8.92 ms |
| Cold instantiate+call | 0.261 ms |
| Warm median / p95 | 0.005 ms / 0.010 ms (n=1000) |
| Memory footprint | Deferred to Phase 6a - a trivial add-module RSS is not representative of the real food-lab component. Timing baseline is the Phase 0 deliverable. |

## Spike C - CSP inheritance (ADR-011 §4) - DECISION
Relaxed parent: nonce EXECUTED, localStorage blocked, parent DOM blocked, inline style applied, fetch blocked, rogue blocked.
STRICT parent (script-src none): nonce BLOCKED, rogue blocked.
Finding: WebView2 inherits the parent CSP into about:srcdoc.
DECISION: custom-protocol delivery (ADR-011 §3.2). srcdoc rejected.
Frame stays sandbox="allow-scripts" WITHOUT allow-same-origin, so opaque origin and all isolation are unchanged. Handler serves only hash-verified bundle bytes, no query parameters, no filesystem path resolution, registered per module load.

## Spike D - Radix under style CSP (ADR-011 §3.1)
Dropdown, Dialog, Tooltip all render and position correctly under style-src-attr unsafe-inline. Re-verified inside the real frame at Phase 6b.

## Shell CSP
script-src self, style-src-attr unsafe-inline, connect-src self ipc: http://ipc.localhost ws://localhost:1420, frame-src none until Phase 6b registers the module scheme. Spike harness gated to import.meta.env.DEV.

## Pins
Node 24.13.0 · pnpm 9.12.0 · Rust/Cargo 1.98.1 · rusqlite 0.43.0 · libsqlite3-sys 0.40.0 · SQLCipher 4.20.0 / SQLite 3.54.1 · Wasmtime 51.0.0 · Strawberry Perl 5.42.3 · React 19 · Vite 8 · TypeScript 6 · Radix primitives (lockfile-pinned).

## Open procurement item
Code-signing certificates NOT yet ordered. Windows Authenticode EV, org validation lead time in weeks.
