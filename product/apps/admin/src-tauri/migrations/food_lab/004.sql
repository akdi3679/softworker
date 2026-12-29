-- 004.sql — Verdict vocabulary enforcement (F7)
-- Forward-only, non-destructive. SQLite cannot ADD CHECK to an existing table;
-- BEFORE triggers enforce the same rule without touching customer rows.
-- Vocabulary locked 2026-12-29:
--   result / report : pending | compliant | marginal | non_compliant
--   sample_set      : plan-decided (n/c_max), CHECK already in 001 — untouched

-- Repair legacy vocabulary written before unification.
UPDATE mod_food_lab_results SET verdict         = 'marginal' WHERE verdict         = 'compliant_marginal';
UPDATE mod_food_lab_reports SET overall_verdict = 'marginal' WHERE overall_verdict = 'compliant_marginal';

DROP TRIGGER IF EXISTS trg_results_verdict_insert;
CREATE TRIGGER trg_results_verdict_insert
BEFORE INSERT ON mod_food_lab_results
FOR EACH ROW
WHEN NEW.verdict NOT IN ('pending','compliant','marginal','non_compliant')
BEGIN
  SELECT RAISE(ABORT, 'ValidationError: invalid result verdict vocabulary');
END;

DROP TRIGGER IF EXISTS trg_results_verdict_update;
CREATE TRIGGER trg_results_verdict_update
BEFORE UPDATE OF verdict ON mod_food_lab_results
FOR EACH ROW
WHEN NEW.verdict NOT IN ('pending','compliant','marginal','non_compliant')
BEGIN
  SELECT RAISE(ABORT, 'ValidationError: invalid result verdict vocabulary');
END;

DROP TRIGGER IF EXISTS trg_reports_verdict_insert;
CREATE TRIGGER trg_reports_verdict_insert
BEFORE INSERT ON mod_food_lab_reports
FOR EACH ROW
WHEN NEW.overall_verdict NOT IN ('pending','compliant','marginal','non_compliant')
BEGIN
  SELECT RAISE(ABORT, 'ValidationError: invalid report verdict vocabulary');
END;

DROP TRIGGER IF EXISTS trg_reports_verdict_update;
CREATE TRIGGER trg_reports_verdict_update
BEFORE UPDATE OF overall_verdict ON mod_food_lab_reports
FOR EACH ROW
WHEN NEW.overall_verdict NOT IN ('pending','compliant','marginal','non_compliant')
BEGIN
  SELECT RAISE(ABORT, 'ValidationError: invalid report verdict vocabulary');
END;