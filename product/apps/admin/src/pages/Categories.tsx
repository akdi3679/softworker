import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Category = {
  id: string;
  name: string;
  code: string;
  description: string | null;
  category_type: string | null;
  risk_level: string | null;
  target_consumer: string | null;
  storage_requirements: string | null;
  handling_instructions: string | null;
  regulatory_references: string | null;
  is_active: number;
   version: number;
  created_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };

export default function Categories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState({ 
  name: "", code: "", description: "",
  category_type: "", risk_level: "", target_consumer: "",
  storage_requirements: "", handling_instructions: "", regulatory_references: ""
});
  
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const loadCategories = useCallback(async () => {
    try {
      const list = await invoke<Category[]>("food_lab_list_categories");
      setCategories(list);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

    const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    
    // Check for duplicate code
    const duplicateCode = categories.find(c => c.code === form.code.toUpperCase());
    if (duplicateCode) {
      setError(`Category code "${form.code.toUpperCase()}" already exists. Please use a different code.`);
      setBusy(false);
      return;
    }
    
    try {
     await invoke("food_lab_create_category", {
  name: form.name,
  code: form.code.toUpperCase(),
  description: form.description || null,
  categoryType: form.category_type || null,
  riskLevel: form.risk_level || null,
  targetConsumer: form.target_consumer || null,
  storageRequirements: form.storage_requirements || null,
  handlingInstructions: form.handling_instructions || null,
  regulatoryReferences: form.regulatory_references || null,
});
  setForm({ 
  name: "", code: "", description: "",
  category_type: "", risk_level: "", target_consumer: "",
  storage_requirements: "", handling_instructions: "", regulatory_references: ""
});
      await loadCategories();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const filteredCategories = categories.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.code.toLowerCase().includes(search.toLowerCase()) ||
    (c.description && c.description.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Categories</h2>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Create Form */}
          <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW CATEGORY</div>
        
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Category name *"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            required
          />
          <input
            style={input}
            placeholder="Code (e.g., MIC, CHEM) *"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            required
          />
        </div>
        
        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.category_type}
            onChange={(e) => setForm({ ...form, category_type: e.target.value })}
          >
            <option value="">Category type (optional)</option>
            <option value="microbiology">Microbiology</option>
            <option value="chemistry">Chemistry</option>
            <option value="physical">Physical</option>
            <option value="allergens">Allergens</option>
            <option value="additives">Additives</option>
          </select>
          
          <select
            style={input}
            value={form.risk_level}
            onChange={(e) => setForm({ ...form, risk_level: e.target.value })}
          >
            <option value="">Risk level (optional)</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>

        <input
          style={input}
          placeholder="Target consumer (e.g., general population, infants, elderly)"
          value={form.target_consumer}
          onChange={(e) => setForm({ ...form, target_consumer: e.target.value })}
        />

        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Storage requirements (e.g., Keep refrigerated at 4°C)"
          value={form.storage_requirements}
          onChange={(e) => setForm({ ...form, storage_requirements: e.target.value })}
        />

        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Handling instructions"
          value={form.handling_instructions}
          onChange={(e) => setForm({ ...form, handling_instructions: e.target.value })}
        />

        <textarea
          style={{ ...input, minHeight: 60, resize: "vertical" }}
          placeholder="Regulatory references (e.g., EU 2073/2005, FDA BAM)"
          value={form.regulatory_references}
          onChange={(e) => setForm({ ...form, regulatory_references: e.target.value })}
        />

        <button style={btn} disabled={busy}>
          {busy ? "Creating..." : "Create Category"}
        </button>
      </form>

      {/* Categories List */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={label}>CATEGORIES ({filteredCategories.length})</div>
          <input
            style={{ ...input, width: 250 }}
            placeholder="🔍 Search categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {filteredCategories.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No categories found.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
                       {filteredCategories.map((c) => (
              <div
                key={c.id}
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
                      {c.name} <span style={{ fontSize: 12, color: "#64748b", fontWeight: 400 }}>({c.code})</span>
                    </div>
                    {c.description && (
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>{c.description}</div>
                    )}
                    <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                      {c.category_type && (
                        <span style={{ padding: "2px 8px", borderRadius: 4, background: "#dbeafe", color: "#1e40af", fontSize: 11, fontWeight: 600 }}>
                          {c.category_type}
                        </span>
                      )}
                      {c.risk_level && (
                        <span style={{ 
                          padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 600,
                          background: c.risk_level === "critical" ? "#fee2e2" : c.risk_level === "high" ? "#fed7aa" : c.risk_level === "medium" ? "#fef3c7" : "#d1fae5",
                          color: c.risk_level === "critical" ? "#991b1b" : c.risk_level === "high" ? "#9a3412" : c.risk_level === "medium" ? "#92400e" : "#065f46",
                        }}>
                          ⚠ {c.risk_level}
                        </span>
                      )}
                    </div>
                    {c.target_consumer && (
                      <div style={{ fontSize: 12, color: "#475569", marginTop: 6 }}>
                        👥 Target: {c.target_consumer}
                      </div>
                    )}
                    {c.storage_requirements && (
                      <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                        🌡️ Storage: {c.storage_requirements}
                      </div>
                    )}
                    {c.regulatory_references && (
                      <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
                        📜 Refs: {c.regulatory_references}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                      Created: {new Date(c.created_at).toLocaleDateString()}
                      {c.is_active === 0 && <span style={{ color: "#b91c1c", marginLeft: 8 }}>• Inactive</span>}
                    </div>
                     <button 
    style={{ background: "none", border: "1px solid #fecaca", color: "#b91c1c", borderRadius: 4, padding: "4px 8px", fontSize: 12, cursor: "pointer" }}
    onClick={async () => {
      if (window.confirm(`Deactivate ${c.name}? It will be hidden from the list.`)) {
        await invoke("food_lab_deactivate_category", { id: c.id, version: c.version || 1 });
        await loadCategories();
      }
    }}
  >
    Deactivate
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