import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Sample = {
  id: string;
  sample_code: string;
  product_name: string;
  client_name: string;
  category_name: string;
  sample_type: string | null;
  batch_number: string | null;
  lot_size: number | null;
  reception_date: string;
  priority: string;
  status: string;
  notes: string | null;
};

type Parameter = { id: string; name: string; code: string; unit: string };

type Standard = {
  id: string;
  parameter_id: string;
  m_limit: string | null;
  m_upper: string | null;
  sampling_plan: string;
};

type Result = {
  id: string;
  parameter_name: string;
  unit: string;
  result_value: string | null;
  result_type: string;
  verdict: string;
  analyzed_at: string;
  analyzed_by: string;
  method_used: string | null;
  analyst_note: string | null;
};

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

export default function SampleDetail({ sampleId, onBack }: { sampleId: string; onBack: () => void }) {
  const [sample, setSample] = useState<Sample | null>(null);
  const [results, setResults] = useState<Result[]>([]);
  const [parameters, setParameters] = useState<Parameter[]>([]);
  const [standards, setStandards] = useState<Record<string, Standard>>({});
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState({
    parameter_id: "",
    result_value: "",
    result_type: "numeric",
    method_used: "",
    analyst_note: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      console.log("Loading sample details for:", sampleId);
      
      const samp = await invoke<Sample>("food_lab_get_sample_details", { sampleId });
      console.log("Sample loaded:", samp);
      setSample(samp);

      const res = await invoke<Result[]>("food_lab_list_results", { sampleId });
      console.log("Results loaded:", res);
      setResults(res);

      const params = await invoke<Parameter[]>("food_lab_list_parameters");
      console.log("Parameters loaded:", params);
      setParameters(params);

      const stds = await invoke<Standard[]>("food_lab_list_standards");
      console.log("Standards loaded:", stds);

      const stdMap: Record<string, Standard> = {};
      stds.forEach((s) => {
        stdMap[s.parameter_id] = {
          id: s.id,
          parameter_id: s.parameter_id,
          m_limit: s.m_limit,
          m_upper: s.m_upper,
          sampling_plan: s.sampling_plan,
        };
      });
      setStandards(stdMap);
    } catch (e) {
      console.error("Error loading sample details:", e);
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [sampleId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddResult = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    const selectedStd = standards[form.parameter_id];
    if (!selectedStd) {
      setError("No standard found for this parameter. Please create a standard first.");
      setBusy(false);
      return;
    }

    try {
      const status = await invoke<any>("app_status");
      const actorEmail = status.email || "system";
      await invoke("food_lab_record_result", {
        sampleId,
        parameterId: form.parameter_id,
        resultValue: form.result_value || null,
        resultType: form.result_type,
        limitSnapshot: JSON.stringify(selectedStd),
        methodUsed: form.method_used || null,
        analystNote: form.analyst_note || null,
        analyzedBy: actorEmail,
        analyzedAt: new Date().toISOString(),
      });

      setForm({
        parameter_id: "",
        result_value: "",
        result_type: "numeric",
        method_used: "",
        analyst_note: "",
      });
      await loadData();

      if (sample?.status === "received") {
        await invoke("food_lab_update_sample_status", {
          sampleId,
          newStatus: "in_progress",
        });
        await loadData();
      }
    } catch (e) {
      console.error("Error recording result:", e);
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    try {
      await invoke("food_lab_update_sample_status", { sampleId, newStatus });
      await loadData();
    } catch (e) {
      console.error("Error updating status:", e);
      setError(String(e));
    }
  };

  if (loading) {
    return (
      <div style={card}>
        <div style={{ fontSize: 16, color: "#64748b" }}>Loading sample details...</div>
        {error && (
          <div style={{ marginTop: 12, padding: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13, borderRadius: 6 }}>
            <strong>Error:</strong> {error}
          </div>
        )}
        <button style={{ ...btn, marginTop: 12, background: "#64748b" }} onClick={onBack}>
          ← Back to Samples
        </button>
      </div>
    );
  }

  if (!sample) {
    return (
      <div style={card}>
        <div style={{ fontSize: 16, color: "#b91c1c" }}>Sample not found or failed to load.</div>
        {error && (
          <div style={{ marginTop: 12, padding: 12, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13, borderRadius: 6 }}>
            <strong>Error:</strong> {error}
          </div>
        )}
        <button style={{ ...btn, marginTop: 12, background: "#64748b" }} onClick={onBack}>
          ← Back to Samples
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <button
        style={{ ...btn, background: "#64748b", width: "fit-content" }}
        onClick={onBack}
      >
        ← Back to Samples
      </button>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Sample Header */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, fontFamily: "ui-monospace, monospace" }}>
              {sample.sample_code}
            </div>
            <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>{sample.product_name}</div>
            <div style={{ fontSize: 14, color: "#475569", marginTop: 4 }}>
              {sample.client_name} · {sample.category_name}
              {sample.sample_type && <span> · {sample.sample_type}</span>}
            </div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 6 }}>
              {sample.batch_number && <span>Batch: {sample.batch_number} · </span>}
              {sample.lot_size !== null && <span>Lot: {sample.lot_size} · </span>}
              Received: {new Date(sample.reception_date).toLocaleDateString()} · Priority: {sample.priority}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
            <span
              style={{
                padding: "4px 12px",
                borderRadius: 6,
                background:
                  sample.status === "completed"
                    ? "#059669"
                    : sample.status === "in_progress"
                    ? "#f59e0b"
                    : sample.status === "rejected"
                    ? "#b91c1c"
                    : "#0f62fe",
                color: "#fff",
                fontSize: 12,
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              {sample.status.replace("_", " ")}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              {sample.status !== "in_progress" && (
                <button
                  style={{ ...btn, background: "#f59e0b", padding: "6px 12px", fontSize: 12 }}
                  onClick={() => handleStatusChange("in_progress")}
                >
                  Start
                </button>
              )}
              {sample.status !== "completed" && (
                <button
                  style={{ ...btn, background: "#059669", padding: "6px 12px", fontSize: 12 }}
                  onClick={() => handleStatusChange("completed")}
                >
                  Complete
                </button>
              )}
            </div>
          </div>
        </div>
        {sample.notes && (
          <div
            style={{
              marginTop: 12,
              padding: 12,
              background: "#f8fafc",
              borderRadius: 6,
              fontSize: 14,
              color: "#475569",
            }}
          >
            <strong>Notes:</strong> {sample.notes}
          </div>
        )}
      </div>
      {/* Compliance Summary */}
      <div style={card}>
        <div style={sectionTitle}>COMPLIANCE SUMMARY</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, textAlign: "center" }}>
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#0f172a" }}>{results.length}</div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Total Tests</div>
          </div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#059669" }}>{results.filter(r => r.verdict === "compliant").length}</div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Compliant</div>
          </div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#f59e0b" }}>{results.filter(r => r.verdict === "marginal").length}</div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Marginal</div>
          </div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 700, color: "#b91c1c" }}>{results.filter(r => r.verdict === "non_compliant").length}</div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Non-Compliant</div>
          </div>
        </div>
      </div>
      {/* Results List */}
      <div style={card}>
        <div style={sectionTitle}>Test Results ({results.length})</div>
        {results.length === 0 ? (
          <div style={{ color: "#64748b", fontSize: 14 }}>No results recorded yet.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
            {results.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: 12,
                  border: "1px solid #e2e8f0",
                  borderRadius: 6,
                  background: "#f8fafc",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{r.parameter_name}</div>
                  <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                    Value: <strong>{r.result_value || "N/A"}</strong> {r.unit}
                    {r.method_used && <span> · Method: {r.method_used}</span>}
                  </div>
                  {r.analyst_note && (
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 4, fontStyle: "italic" }}>
                      Note: {r.analyst_note}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: "right" }}>
                  <span
                    style={{
                      padding: "4px 8px",
                      borderRadius: 4,
                      background: verdictColor(r.verdict),
                      color: "#fff",
                      fontSize: 12,
                      fontWeight: 700,
                      textTransform: "uppercase",
                    }}
                  >
                    {r.verdict.replace("_", " ")}
                  </span>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                    {new Date(r.analyzed_at).toLocaleDateString()} · {r.analyzed_by}
                  </div>
                                  <div style={{ textAlign: "right" }}>
                 
                  <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
                    <button 
                      style={{ background: "none", border: "none", color: "#b91c1c", cursor: "pointer", fontSize: 11, padding: 0 }}
                      onClick={async () => {
                        if (window.confirm("Deactivate this result? This cannot be undone.")) {
                          await invoke("food_lab_deactivate_result", { id: r.id, version: 1 }); // version 1 is safe for v1 results
                          await loadData();
                        }
                      }}
                    >
                      🗑️ Remove
                    </button>
                  </div>
                </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Result Form */}
      <form onSubmit={handleAddResult} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={sectionTitle}>Add New Result</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.parameter_id}
            onChange={(e) => setForm({ ...form, parameter_id: e.target.value, result_value: "" })}
            required
          >
            <option value="">Select Parameter *</option>
            {parameters.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.unit})
              </option>
            ))}
          </select>

          <select
            style={input}
            value={form.result_type}
            onChange={(e) => setForm({ ...form, result_type: e.target.value })}
          >
            <option value="numeric">Numeric</option>
            <option value="text">Text</option>
            <option value="boolean">Yes/No</option>
          </select>
        </div>

        {form.parameter_id && standards[form.parameter_id] && (
          <div
            style={{
              padding: 12,
              background: "#f0f9ff",
              border: "1px solid #bae6fd",
              borderRadius: 6,
              fontSize: 13,
              color: "#0369a1",
            }}
          >
            <strong>Standard Limits:</strong>
            {standards[form.parameter_id].m_limit && ` m ≤ ${standards[form.parameter_id].m_limit}`}
            {standards[form.parameter_id].m_upper && ` | M ≤ ${standards[form.parameter_id].m_upper}`}
            <span style={{ marginLeft: 8 }}>({standards[form.parameter_id].sampling_plan})</span>
          </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Measured value *"
            value={form.result_value}
            onChange={(e) => setForm({ ...form, result_value: e.target.value })}
            required
          />
          <input
            style={input}
            placeholder="Method used (e.g., ISO 1234)"
            value={form.method_used}
            onChange={(e) => setForm({ ...form, method_used: e.target.value })}
          />
        </div>

        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Analyst notes / observations"
          value={form.analyst_note}
          onChange={(e) => setForm({ ...form, analyst_note: e.target.value })}
        />

        <button style={btn} disabled={busy}>
          {busy ? "Recording..." : "Record Result"}
        </button>
      </form>
    </div>
  );
}