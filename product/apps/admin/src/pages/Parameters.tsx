import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Parameter = {
  id: string;
  name: string;
  code: string;
  unit: string;
  value_type: string;
  method: string | null;
  is_active: number;
  created_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };

export default function Parameters() {
  const [parameters, setParameters] = useState<Parameter[]>([]);
  const [form, setForm] = useState({ name: "", code: "", unit: "", value_type: "numeric", method: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const loadParameters = useCallback(async () => {
    try {
      const list = await invoke<Parameter[]>("food_lab_list_parameters");
      setParameters(list);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    loadParameters();
  }, [loadParameters]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    
    // Check for duplicate code
    const duplicateCode = parameters.find(p => p.code === form.code.toUpperCase());
    if (duplicateCode) {
      setError(`Parameter code "${form.code.toUpperCase()}" already exists. Please use a different code.`);
      setBusy(false);
      return;
    }
    
        try {
      await invoke("food_lab_create_parameter", {
        name: form.name,
        code: form.code.toUpperCase(),
        unit: form.unit,
        valueType: form.value_type,      // ← Change from value_type to valueType
        method: form.method || null,
      });
      setForm({ name: "", code: "", unit: "", value_type: "numeric", method: "" });
      await loadParameters();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const filteredParameters = parameters.filter(p =>
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.code.toLowerCase().includes(search.toLowerCase()) ||
    p.unit.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Parameters</h2>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Create Form */}
      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW PARAMETER</div>
        <input
          style={input}
          placeholder="Parameter name *"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <input
          style={input}
          placeholder="Code (e.g., TPC, PH) *"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
          required
        />
        <input
          style={input}
          placeholder="Unit (e.g., CFU/g, %) *"
          value={form.unit}
          onChange={(e) => setForm({ ...form, unit: e.target.value })}
          required
        />
                <select
          style={input}
          value={form.value_type}
          onChange={(e) => setForm({ ...form, value_type: e.target.value })}
        >
          <option value="numeric">Numeric (e.g., 100 CFU/g)</option>
          <option value="less_than">Less Than (e.g., &lt;10)</option>
          <option value="greater_than">Greater Than (e.g., &gt;1000)</option>
          <option value="nd">Not Detected (ND)</option>
          <option value="detected">Detected</option>
          <option value="tntc">Too Numerous To Count (TNTC)</option>
        </select>
        <input
          style={input}
          placeholder="Analysis method"
          value={form.method}
          onChange={(e) => setForm({ ...form, method: e.target.value })}
        />
        <button style={btn} disabled={busy}>
          {busy ? "Creating..." : "Create Parameter"}
        </button>
      </form>

      {/* Parameters List */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={label}>PARAMETERS ({filteredParameters.length})</div>
          <input
            style={{ ...input, width: 250 }}
            placeholder="🔍 Search parameters..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredParameters.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No parameters found.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredParameters.map((p) => (
              <div
                key={p.id}
                style={{
                  padding: 12,
                  border: "1px solid #e2e8f0",
                  borderRadius: 6,
                  background: "#f8fafc",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>
                      {p.name} <span style={{ fontSize: 12, color: "#64748b", fontWeight: 400 }}>({p.code})</span>
                    </div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                      <strong>Unit:</strong> {p.unit} · <strong>Type:</strong> {p.value_type}
                    </div>
                    {p.method && (
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                        <strong>Method:</strong> {p.method}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                      Created: {new Date(p.created_at).toLocaleDateString()}
                      {p.is_active === 0 && <span style={{ color: "#b91c1c", marginLeft: 8 }}>• Inactive</span>}
                    </div>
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