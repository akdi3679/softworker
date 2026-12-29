-- Phase 6a-6: Immutable audit trail for frozen results

-- Add supersedes_result_id to track corrections
ALTER TABLE mod_food_lab_results ADD COLUMN supersedes_result_id TEXT REFERENCES mod_food_lab_results(id);

-- Add rule_version to track which standard version was used
ALTER TABLE mod_food_lab_results ADD COLUMN rule_version INTEGER;

-- Add is_frozen flag to mark results included in signed reports
ALTER TABLE mod_food_lab_results ADD COLUMN is_frozen INTEGER NOT NULL DEFAULT 0;

-- Index for finding correction chains
CREATE INDEX IF NOT EXISTS idx_results_supersedes ON mod_food_lab_results(supersedes_result_id);
CREATE INDEX IF NOT EXISTS idx_results_frozen ON mod_food_lab_results(is_frozen);