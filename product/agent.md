# AGENTS.md — rules for any agent or engineer working in product/

**The doc set wins over code.** If code disagrees with the docs, the code is wrong
until an ADR supersedes it.

## Read first (in order)
1. ../docs/architecture/00-OVERVIEW.md
2. ../docs/architecture/01-PRINCIPLES.md  (14 rules)
3. ../docs/architecture/02-DECISIONS/    (ADR-001…024)
4. ../docs/architecture/SYNC-PROTOCOL.md
5. ../docs/architecture/THREAT-MODEL.md + FAILURE-MATRIX.md
6. ../v1/04-PHASES.md (the only phase map) + ../v1/DEVIATIONS.md

## Hard rules (v1-foodlab)
- Never invent a table, frame, key, endpoint or error name — all are enumerated
  in ADR-012, ADR-022, SYNC-PROTOCOL, 00-OVERVIEW §2.3.
- commands/*.rs is the only writer to business tables; apply_event is the only
  mutator. Every write = data + event + audit + outbox + command_log in ONE
  BEGIN IMMEDIATE transaction. command_log inserted LAST.
- events.sequence: INTEGER PRIMARY KEY, COALESCE(MAX)+1. Never AUTOINCREMENT.
- Audit hash: SHA-256("platform.audit.v1" || prev_hash_hex || JCS(entry without
  audit_seq and hash)). The tag string is frozen.
- The password derives no key. No Argon2(account password) → key material.
  No HKDF with an Ed25519 key as input.
- SQLCipher key passed as x'hex'. VACUUM INTO forbidden. PDFs/logos are BLOBs.
- UUIDv7 ids. JCS canonical JSON. Timestamps ISO-8601 UTC, always Z.
- Module tables: mod_food_lab_* only, no FKs to platform tables, actor fields
  are plain TEXT validated by the host.
- No Docker in dev. New deps must match 03-STACK §I pins.
- Deferred features (v1/DEVIATIONS.md) are not implemented without an ADR amendment.

## Every task ends with
- its test command passing — fix the implementation, never the test
- a commit with the given message