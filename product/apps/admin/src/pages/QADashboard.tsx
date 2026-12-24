import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type QASummary = { total_completed: number; no_results: number; non_compliant: number; compliant: number };
type QASample = {
  id: string;
  sample_code: string;
  product_name: string;
  category_name: string;
  reception_date: string;
  test_count: number;
  compliance_status: string;
  report_id: string | null;
  is_locked: number;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };

const statusColor = (status: string) => {
  if (status === "compliant") return { bg: "#d1fae5", text: "#065f46", label: "Compliant" };
  if (status === "non_compliant") return { bg: "#fee2e2", text: "#991b1b", label: "Non-Compliant" };
  return { bg: "#fef3c7", text: "#92400e", label: "No Results" };
};

export default function QADashboard() {
  const [summary, setSummary] = useState<QASummary | null>(null);
  const [samples, setSamples] = useState<QASample[]>([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [sum, list] = await Promise.all([
        invoke<QASummary>("food_lab_qa_summary"),
        invoke<QASample[]>("food_lab_qa_list", { search }),
      ]);
      setSummary(sum);
      setSamples(list);
    } catch (e) {
      setError(String(e));
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => loadData(), 300); // Debounce search
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleValidate = async (reportId: string) => {
    if (!window.confirm("Are you sure you want to validate and lock this report? This action cannot be undone.")) return;
    
    setValidatingId(reportId);
    try {
      await invoke("food_lab_validate_report", { reportId });
      await loadData();
    } catch (e) {
      setError(String(e));
    } finally {
      setValidatingId(null);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>QA Dashboard</h2>

      {error && <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>{error}</div>}

      {/* Summary Cards */}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
          <div style={{ ...card, background: "#f8fafc" }}>
            <div style={label}>TOTAL COMPLETED</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#0f172a" }}>{summary.total_completed}</div>
          </div>
          <div style={{ ...card, background: "#d1fae5", border: "1px solid #a7f3d0" }}>
            <div style={{ ...label, color: "#065f46" }}>FULLY COMPLIANT</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#065f46" }}>{summary.compliant}</div>
          </div>
          <div style={{ ...card, background: "#fee2e2", border: "1px solid #fecaca" }}>
            <div style={{ ...label, color: "#991b1b" }}>NON-COMPLIANT</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#991b1b" }}>{summary.non_compliant}</div>
          </div>
          <div style={{ ...card, background: "#fef3c7", border: "1px solid #fde68a" }}>
            <div style={{ ...label, color: "#92400e" }}>NO RESULTS YET</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: "#92400e" }}>{summary.no_results}</div>
          </div>
        </div>
      )}

      {/* Search */}
      <div style={{ display: "flex", gap: 10 }}>
        <input
          style={{ ...input, maxWidth: 400 }}
          placeholder="🔍 Search by sample code, product, or category..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Samples List */}
      <div style={card}>
        <div style={label}>COMPLETED SAMPLES ({samples.length})</div>
        {samples.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No completed samples found.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {samples.map((s) => {
              const status = statusColor(s.compliance_status);
              const canValidate = s.report_id !== null && s.is_locked === 0;
              
              return (
                <div
                  key={s.id}
                  style={{
                    padding: 12,
                    border: "1px solid #e2e8f0",
                    borderRadius: 6,
                    background: "#f8fafc",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: 15, fontFamily: "ui-monospace, monospace" }}>
                        {s.sample_code}
                      </span>
                      {s.is_locked === 1 && (
                        <span style={{ padding: "2px 6px", borderRadius: 4, background: "#64748b", color: "#fff", fontSize: 10, fontWeight: 600 }}>
                          🔒 LOCKED
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{s.product_name}</div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                      Category: {s.category_name} · Tests: {s.test_count} · Received: {new Date(s.reception_date).toLocaleDateString()}
                    </div>
                  </div>
                  
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
                    <span style={{
                      padding: "4px 12px",
                      borderRadius: 6,
                      background: status.bg,
                      color: status.text,
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: "uppercase",
                    }}>
                      {status.label}
                    </span>
                    
                    {canValidate ? (
                      <button
                        style={{ ...btn, background: "#059669", padding: "6px 12px", fontSize: 12 }}
                        disabled={validatingId === s.report_id}
                        onClick={() => s.report_id && handleValidate(s.report_id)}
                      >
                        {validatingId === s.report_id ? "Validating..." : "Validate & Lock Report"}
                      </button>
                    ) : s.is_locked === 1 ? (
                      <span style={{ fontSize: 12, color: "#64748b", fontStyle: "italic" }}>Already validated</span>
                    ) : (
                      <span style={{ fontSize: 12, color: "#94a3b8" }}>No report generated yet</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}