import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";
import { HostClient } from "../lib/hostClient";
type Report = {
  id: string;
  report_number: string;
  sample_id: string;
  sample_code: string;
  product_name: string;
  overall_verdict: string;
  display_style: string;
  generated_by: string;
  generated_at: string;
  is_locked: number;
};

type CompletedSample = { id: string; sample_code: string; product_name: string };

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };
const sectionTitle: CSSProperties = { fontSize: 14, fontWeight: 700, color: "#0f172a", marginTop: 12, marginBottom: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 4 };

const verdictColor = (v: string) => {
  if (v === "compliant") return "#059669";
  if (v === "marginal") return "#f59e0b";
  if (v === "non_compliant") return "#b91c1c";
  return "#64748b";
};

export default function Reports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [completedSamples, setCompletedSamples] = useState<CompletedSample[]>([]);
  const [form, setForm] = useState({
    sample_id: "",
    report_number: "",
    conclusion_fr: "",
    conclusion_ar: "",
    recommendations_fr: "",
    recommendations_ar: "",
    signatory_name_fr: "",
    signatory_name_ar: "",
    signatory_title_fr: "",
    signatory_title_ar: "",
    display_style: "standard",
  });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [reps, samples] = await Promise.all([
        invoke<Report[]>("food_lab_list_reports"),
        invoke<CompletedSample[]>("food_lab_list_completed_samples"),
      ]);
      setReports(reps);
      setCompletedSamples(samples);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");

    if (!form.sample_id) {
      setError("Please select a completed sample.");
      setBusy(false);
      return;
    }

    try {
      const status = await invoke<any>("app_status");
      const actorEmail = status.email || "system";
      const result = await invoke<any>("food_lab_create_report", {
        sampleId: form.sample_id,
        reportNumber: form.report_number,
        conclusionFr: form.conclusion_fr,
        conclusionAr: form.conclusion_ar,
        recommendationsFr: form.recommendations_fr,
        recommendationsAr: form.recommendations_ar,
        signatoryNameFr: form.signatory_name_fr,
        signatoryNameAr: form.signatory_name_ar,
        signatoryTitleFr: form.signatory_title_fr,
        signatoryTitleAr: form.signatory_title_ar,
        displayStyle: form.display_style,
        generatedBy: actorEmail,
      });
      setSuccess(`✅ Report generated! Overall verdict: ${result.overall_verdict}`);
      setForm({
        sample_id: "", report_number: "",
        conclusion_fr: "", conclusion_ar: "",
        recommendations_fr: "", recommendations_ar: "",
        signatory_name_fr: "", signatory_name_ar: "",
        signatory_title_fr: "", signatory_title_ar: "",
        display_style: "standard",
      });
      await loadData();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const filteredReports = reports.filter(r =>
    r.report_number.toLowerCase().includes(search.toLowerCase()) ||
    r.sample_code.toLowerCase().includes(search.toLowerCase()) ||
    r.product_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Reports</h2>

      {error && <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>{error}</div>}
      {success && <div style={{ ...card, background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", fontSize: 13 }}>{success}</div>}

      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>GENERATE NEW REPORT</div>

        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.sample_id}
            onChange={(e) => setForm({ ...form, sample_id: e.target.value })}
            required
          >
            <option value="">Select completed sample *</option>
            {completedSamples.map(s => (
              <option key={s.id} value={s.id}>{s.sample_code} — {s.product_name}</option>
            ))}
          </select>
          <input
            style={input}
            placeholder="Report Number (e.g., RPT-2026-001) *"
            value={form.report_number}
            onChange={(e) => setForm({ ...form, report_number: e.target.value })}
            required
          />
        </div>

        <div style={sectionTitle}>CONCLUSION</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Conclusion (French)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical" }} value={form.conclusion_fr} onChange={(e) => setForm({ ...form, conclusion_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Conclusion (Arabic)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical", direction: "rtl" }} value={form.conclusion_ar} onChange={(e) => setForm({ ...form, conclusion_ar: e.target.value })} />
          </div>
        </div>

        <div style={sectionTitle}>RECOMMENDATIONS</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Recommendations (French)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical" }} value={form.recommendations_fr} onChange={(e) => setForm({ ...form, recommendations_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Recommendations (Arabic)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical", direction: "rtl" }} value={form.recommendations_ar} onChange={(e) => setForm({ ...form, recommendations_ar: e.target.value })} />
          </div>
        </div>

        <div style={sectionTitle}>SIGNATORY</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Name (French)</div>
            <input style={input} value={form.signatory_name_fr} onChange={(e) => setForm({ ...form, signatory_name_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Name (Arabic)</div>
            <input style={input} dir="rtl" value={form.signatory_name_ar} onChange={(e) => setForm({ ...form, signatory_name_ar: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Title (French)</div>
            <input style={input} placeholder="e.g., Laboratory Director" value={form.signatory_title_fr} onChange={(e) => setForm({ ...form, signatory_title_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Title (Arabic)</div>
            <input style={input} dir="rtl" value={form.signatory_title_ar} onChange={(e) => setForm({ ...form, signatory_title_ar: e.target.value })} />
          </div>
        </div>

        <div style={sectionTitle}>DISPLAY</div>
        <select
          style={{ ...input, maxWidth: 300 }}
          value={form.display_style}
          onChange={(e) => setForm({ ...form, display_style: e.target.value })}
        >
          <option value="standard">Standard</option>
          <option value="detailed">Detailed</option>
          <option value="summary">Summary</option>
        </select>

        <button style={btn} disabled={busy}>
          {busy ? "Generating..." : "Generate Report"}
        </button>
      </form>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={label}>REPORTS ({filteredReports.length})</div>
          <input
            style={{ ...input, width: 250 }}
            placeholder="🔍 Search reports..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredReports.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No reports yet. Generate one above.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredReports.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: 12,
                  border: "1px solid #e2e8f0",
                  borderRadius: 6,
                  background: "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "start",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, fontFamily: "ui-monospace, monospace" }}>
                      {r.report_number}
                    </span>
                    {r.is_locked === 1 && (
                      <span style={{ padding: "2px 6px", borderRadius: 4, background: "#64748b", color: "#fff", fontSize: 10, fontWeight: 600 }}>
                        🔒 LOCKED
                      </span>
                    )}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{r.product_name}</div>
                  <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                    Sample: <strong>{r.sample_code}</strong> · Style: {r.display_style}
                  </div>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                    Generated: {new Date(r.generated_at).toLocaleDateString()} · By: {r.generated_by}
                  </div>
                </div>
                             <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                  <span style={{
                    padding: "6px 12px",
                    borderRadius: 6,
                    background: verdictColor(r.overall_verdict),
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 700,
                    textTransform: "uppercase",
                  }}>
                    {r.overall_verdict.replace("_", " ")}
                  </span>
                  
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <button
                      style={{ ...btn, background: "#7c3aed", padding: "4px 10px", fontSize: 11 }}
                      onClick={async () => {
  try {
    const result = await HostClient.generatePdf(r.id);
    alert(`✅ PDF Generated!\n\nSize: ${(result.pdf_size / 1024).toFixed(1)} KB\nPDF SHA256: ${result.pdf_sha256.substring(0, 16)}...`);
    await loadData();
  } catch (e) {
    alert("❌ Error: " + String(e));
  }
}}
                    >
                      📄 Generate PDF
                    </button>
                    <button
                      style={{ ...btn, background: "#059669", padding: "4px 10px", fontSize: 11 }}
                      disabled={r.is_locked !== 1}
                     onClick={async () => {
  if (!window.confirm("Sign this report with your device key? This is a legally binding action.")) return;
  try {
    const result = await HostClient.signReport(r.id);
    alert(`✅ Report Signed!\n\nSigned by: ${result.signed_by}\nAt: ${result.signed_at}`);
    await loadData();
  } catch (e) {
    alert("❌ Error: " + String(e));
  }
}}
                    >
                      ✍️ Sign
                    </button>
                    <button
                      style={{ ...btn, background: "#64748b", padding: "4px 10px", fontSize: 11 }}
                      onClick={async () => {
  try {
    const result = await HostClient.verifyReport(r.id);
    alert(`🔍 Verification Report\n\nStatus: ${result.status}\nPDF Integrity: ${result.pdf_integrity ? "✅ OK" : "❌ FAIL"}\nSigned: ${result.is_signed ? "✅ Yes" : "❌ No"}\nSigned by: ${result.signed_by || "N/A"}`);
  } catch (e) {
    alert("❌ Error: " + String(e));
  }
}}
                    >
                      🔍 Verify
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}