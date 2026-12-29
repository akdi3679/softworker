-- Phase A: Schema Extensions for v1 completion
-- Non-destructive: uses ALTER TABLE ADD COLUMN to preserve existing data

-- ============================================================
-- COMPANIES: Add client_type and registration_number
-- ============================================================
ALTER TABLE mod_food_lab_companies ADD COLUMN client_type TEXT;
ALTER TABLE mod_food_lab_companies ADD COLUMN registration_number TEXT;

-- ============================================================
-- CATEGORIES: Add 6 advanced fields
-- ============================================================
ALTER TABLE mod_food_lab_categories ADD COLUMN category_type TEXT;
ALTER TABLE mod_food_lab_categories ADD COLUMN risk_level TEXT;
ALTER TABLE mod_food_lab_categories ADD COLUMN target_consumer TEXT;
ALTER TABLE mod_food_lab_categories ADD COLUMN storage_requirements TEXT;
ALTER TABLE mod_food_lab_categories ADD COLUMN handling_instructions TEXT;
ALTER TABLE mod_food_lab_categories ADD COLUMN regulatory_references TEXT;

-- ============================================================
-- STANDARDS: Add remaining advanced fields (sample_size and analysis_method already exist)
-- ============================================================
ALTER TABLE mod_food_lab_standards ADD COLUMN expected_result TEXT;
ALTER TABLE mod_food_lab_standards ADD COLUMN detection_limit TEXT;
ALTER TABLE mod_food_lab_standards ADD COLUMN reference_source TEXT;
ALTER TABLE mod_food_lab_standards ADD COLUMN notes TEXT;

-- Add bilingual and extra settings columns to the EXISTING settings table
ALTER TABLE mod_food_lab_settings ADD COLUMN lab_name_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN lab_name_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN address_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN address_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN phone TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN website TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN accreditation_number TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN accreditation_body TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN logo_url TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN report_footer_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_settings ADD COLUMN report_footer_ar TEXT NOT NULL DEFAULT '';

-- ============================================================
-- REPORTS: Add new columns to EXISTING mod_food_lab_reports table
-- (The table already exists from 001.sql with different schema)
-- ============================================================
ALTER TABLE mod_food_lab_reports ADD COLUMN conclusion_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN conclusion_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN recommendations_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN recommendations_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN signatory_name_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN signatory_name_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN signatory_title_fr TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN signatory_title_ar TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN display_style TEXT NOT NULL DEFAULT 'standard';
ALTER TABLE mod_food_lab_reports ADD COLUMN overall_verdict TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE mod_food_lab_reports ADD COLUMN result_ids TEXT NOT NULL DEFAULT '[]';
ALTER TABLE mod_food_lab_reports ADD COLUMN generated_by TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN generated_at TEXT NOT NULL DEFAULT '';
ALTER TABLE mod_food_lab_reports ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0;
ALTER TABLE mod_food_lab_reports ADD COLUMN locked_by TEXT;
ALTER TABLE mod_food_lab_reports ADD COLUMN locked_at TEXT;
ALTER TABLE mod_food_lab_reports ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;

-- Indexes for the new columns
CREATE INDEX IF NOT EXISTS idx_reports_verdict ON mod_food_lab_reports(overall_verdict);
CREATE INDEX IF NOT EXISTS idx_reports_generated ON mod_food_lab_reports(generated_at);
CREATE INDEX IF NOT EXISTS idx_reports_locked ON mod_food_lab_reports(is_locked);