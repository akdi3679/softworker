import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Category = { id: string; name: string; code: string };
type Parameter = { id: string; name: string; code: string; unit: string };
type Standard = {
  id: string;
  category_id: string;
  category_name: string;
  parameter_id: string;
  parameter_name: string;
  unit: string;
  standard_version: number;
  sampling_plan: string;
  n_samples: number | null;
  c_max: number | null;
  m_limit: string | null;
  m_upper: string | null;
  expected_result: string | null;
  detection_limit: string | null;
  reference_source: string | null;
  notes: string | null;
  is_active: number;
  version: number;
  created_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };

export default function Standards() {
  const [standards, setStandards] = useState<Standard[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [parameters, setParameters] = useState<Parameter[]>([]);
  const [form, setForm] = useState({
    category_id: "",
    parameter_id: "",
    standard_version: 1,
    sampling_plan: "two_class",
    n_samples: "",
    c_max: "",
    m_limit: "",
    m_upper: "",
    expected_result: "",
    detection_limit: "",
    reference_source: "",
    notes: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [stds, cats, params] = await Promise.all([
        invoke<Standard[]>("food_lab_list_standards"),
        invoke<Category[]>("food_lab_list_categories"),
        invoke<Parameter[]>("food_lab_list_parameters"),
      ]);
      setStandards(stds);
      setCategories(cats);
      setParameters(params);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");

    if (!form.category_id || !form.parameter_id) {
      setError("Please select both a category and a parameter.");
      setBusy(false);
      return;
    }

    try {
      await invoke("food_lab_create_standard", {
        categoryId: form.category_id,
        parameterId: form.parameter_id,
        standardVersion: form.standard_version,
        samplingPlan: form.sampling_plan,
        nSamples: form.n_samples ? parseInt(form.n_samples) : null,
        cMax: form.c_max ? parseInt(form.c_max) : null,
        mLimit: form.m_limit || null,
        mUpper: form.m_upper || null,
        expectedResult: form.expected_result || null,
        detectionLimit: form.detection_limit || null,
        referenceSource: form.reference_source || null,
        notes: form.notes || null,
      });
      setForm({
        category_id: "",
        parameter_id: "",
        standard_version: 1,
        sampling_plan: "two_class",
        n_samples: "",
        c_max: "",
        m_limit: "",
        m_upper: "",
        expected_result: "",
        detection_limit: "",
        reference_source: "",
        notes: "",
      });
      await loadData();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const filteredStandards = standards.filter(s =>
    s.category_name.toLowerCase().includes(search.toLowerCase()) ||
    s.parameter_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Standards</h2>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW STANDARD</div>
        
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Food Category *</div>
            <select
              style={input}
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              required
            >
              <option value="">Select category...</option>
              {categories.map(c => (
                <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
              ))}
            </select>
          </div>
          
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Parameter *</div>
            <select
              style={input}
              value={form.parameter_id}
              onChange={(e) => setForm({ ...form, parameter_id: e.target.value })}
              required
            >
              <option value="">Select parameter...</option>
              {parameters.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Standard Version</div>
            <input
              style={input}
              type="number"
              min="1"
              value={form.standard_version}
              onChange={(e) => setForm({ ...form, standard_version: parseInt(e.target.value) || 1 })}
              required
            />
          </div>
          
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Sampling Plan</div>
            <select
              style={input}
              value={form.sampling_plan}
              onChange={(e) => setForm({ ...form, sampling_plan: e.target.value })}
            >
              <option value="two_class">Two-class (m/M)</option>
              <option value="three_class">Three-class (m/M/c)</option>
              <option value="single_limit">Single Limit</option>
            </select>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>m Limit (Acceptable)</div>
            <input
              style={input}
              placeholder="e.g., 100"
              value={form.m_limit}
              onChange={(e) => setForm({ ...form, m_limit: e.target.value })}
            />
          </div>
          
          <div>
            <div style={{ ...label, marginBottom: 4 }}>M Limit (Maximum)</div>
            <input
              style={input}
              placeholder="e.g., 1000"
              value={form.m_upper}
              onChange={(e) => setForm({ ...form, m_upper: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>n (Number of Samples)</div>
            <input
              style={input}
              type="number"
              min="1"
              placeholder="e.g., 5"
              value={form.n_samples}
              onChange={(e) => setForm({ ...form, n_samples: e.target.value })}
            />
          </div>
          
          <div>
            <div style={{ ...label, marginBottom: 4 }}>c (Max Allowable over m)</div>
            <input
              style={input}
              type="number"
              min="0"
              placeholder="e.g., 2"
              value={form.c_max}
              onChange={(e) => setForm({ ...form, c_max: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Expected result (e.g., Absent, Detected)"
            value={form.expected_result}
            onChange={(e) => setForm({ ...form, expected_result: e.target.value })}
          />
          <input
            style={input}
            placeholder="Detection limit (e.g., 10 CFU/g)"
            value={form.detection_limit}
            onChange={(e) => setForm({ ...form, detection_limit: e.target.value })}
          />
        </div>

        <input
          style={input}
          placeholder="Reference source (e.g., EU 2073/2005, ISO 4833:2003)"
          value={form.reference_source}
          onChange={(e) => setForm({ ...form, reference_source: e.target.value })}
        />

        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Notes / Additional information"
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />

        <button style={btn} disabled={busy}>
          {busy ? "Creating..." : "Create Standard"}
        </button>
      </form>

      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={label}>STANDARDS ({filteredStandards.length})</div>
          <input
            style={{ ...input, width: 250 }}
            placeholder="🔍 Search standards..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredStandards.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No standards found.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredStandards.map((s) => (
              <div
                key={s.id}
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
                      {s.parameter_name} · {s.category_name}
                    </div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                      <strong>Plan:</strong> {s.sampling_plan} · <strong>Version:</strong> {s.standard_version}
                    </div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                      {s.m_limit && <span><strong>m:</strong> {s.m_limit} {s.unit} </span>}
                      {s.m_upper && <span><strong>M:</strong> {s.m_upper} {s.unit} </span>}
                      {s.n_samples !== null && <span><strong>n:</strong> {s.n_samples} </span>}
                      {s.c_max !== null && <span><strong>c:</strong> {s.c_max}</span>}
                    </div>
                    {s.expected_result && (
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                        <strong>Expected:</strong> {s.expected_result}
                      </div>
                    )}
                    {s.detection_limit && (
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>
                        <strong>DL:</strong> {s.detection_limit}
                      </div>
                    )}
                    {s.reference_source && (
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>
                        📜 {s.reference_source}
                      </div>
                    )}
                    {s.notes && (
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4, fontStyle: "italic" }}>
                        📝 {s.notes}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                      Created: {new Date(s.created_at).toLocaleDateString()}
                      {s.is_active === 0 && <span style={{ color: "#b91c1c", marginLeft: 8 }}>• Inactive</span>}
                    </div>
                  </div>
                  <button 
                    style={{ background: "none", border: "1px solid #fecaca", color: "#b91c1c", borderRadius: 4, padding: "4px 8px", fontSize: 12, cursor: "pointer", marginTop: 4 }}
                    onClick={async () => {
                      if (window.confirm(`Deactivate this standard? It will be hidden from the list.`)) {
                        await invoke("food_lab_deactivate_standard", { id: s.id, version: s.version || 1 });
                        await loadData();
                      }
                    }}
                  >
                    Deactivate
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}