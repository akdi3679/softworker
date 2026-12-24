/**
 * HostClient — Abstraction layer for blob storage and report operations.
 * 
 * This interface allows the UI to call blob operations without knowing
 * whether the backend is Tauri (local-first) or a future cloud API.
 * 
 * Phase 5 DoD: "HostClient interface + Tauri adapter (openBlob/uploadBlob from day one)"
 */

import { invoke } from "@tauri-apps/api/core";

// ============================================================
// Types
// ============================================================

export type PdfGenerationResult = {
  report_id: string;
  pdf_sha256: string;
  content_sha256: string;
  pdf_size: number;
};

export type SignReportResult = {
  report_id: string;
  signed_by: string;
  signed_at: string;
};

export type VerifyReportResult = {
  report_id: string;
  status: string;
  signed_by: string | null;
  signed_at: string | null;
  content_sha256: string;
  pdf_sha256: string;
  pdf_integrity: boolean;
  is_signed: boolean;
};

export type BlobBytes = Uint8Array;

// ============================================================
// HostClient Interface (Tauri Adapter)
// ============================================================

export const HostClient = {
  /**
   * Generate a PDF for a report and store it as a BLOB.
   * Enforces 10 MB cap. Computes pdf_sha256 + content_sha256.
   */
  async generatePdf(reportId: string): Promise<PdfGenerationResult> {
    return await invoke<PdfGenerationResult>("food_lab_generate_report_pdf", {
      reportId,
    });
  },

  /**
   * Open a PDF blob for a report (returns raw bytes).
   * Future use: download to disk, preview, attach to email.
   */
  async openBlob(reportId: string): Promise<BlobBytes> {
    // Note: Tauri's invoke can return Vec<u8> as Uint8Array.
    // For v1, we expose this as a no-op placeholder since we
    // don't yet have a UI action that needs the raw bytes.
    // The PDF is already stored in the DB and verified via verifyReport.
    return await invoke<BlobBytes>("food_lab_open_blob", { reportId });
  },

  /**
   * Upload blob to cloud control plane.
   * v1: no-op (local-first). v1.1: sync to cloud.
   */
  async uploadBlob(reportId: string): Promise<void> {
    await invoke("food_lab_upload_blob", { reportId });
  },

  /**
   * Cryptographically sign a report with the device's Ed25519 key.
   * Requires: PDF must be generated first (content_sha256 must exist).
   */
  async signReport(reportId: string): Promise<SignReportResult> {
    return await invoke<SignReportResult>("food_lab_sign_report", {
      reportId,
    });
  },

  /**
   * Verify a report's integrity and signature.
   * Returns: PDF hash matches stored blob, signature status.
   */
  async verifyReport(reportId: string): Promise<VerifyReportResult> {
    return await invoke<VerifyReportResult>("food_lab_verify_report", {
      reportId,
    });
  },
};