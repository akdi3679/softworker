import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Company = {
  id: string;
  name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  client_type: string | null;
  registration_number: string | null;
  is_active: number;
    version: number; 
  created_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };

export default function Companies() {
  const [companies, setCompanies] = useState<Company[]>([]);
const [form, setForm] = useState({ 
  name: "", contact_name: "", email: "", phone: "", address: "", 
  notes: "", client_type: "", registration_number: "" 
});

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadCompanies = useCallback(async () => {
    try {
      const list = await invoke<Company[]>("food_lab_list_companies");
      setCompanies(list);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await invoke("food_lab_create_company", {
  name: form.name,
  contactName: form.contact_name || null,
  email: form.email || null,
  phone: form.phone || null,
  address: form.address || null,
  notes: form.notes || null,
  clientType: form.client_type || null,
  registrationNumber: form.registration_number || null,
});
      setForm({ 
  name: "", contact_name: "", email: "", phone: "", address: "", 
  notes: "", client_type: "", registration_number: "" 
});
      await loadCompanies();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Companies</h2>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Create Form */}
      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW COMPANY</div>
        <input
          style={input}
          placeholder="Company name *"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          required
        />
        <input
          style={input}
          placeholder="Contact name"
          value={form.contact_name}
          onChange={(e) => setForm({ ...form, contact_name: e.target.value })}
        />
        <input
          style={input}
          placeholder="Email"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
        <input
          style={input}
          placeholder="Phone"
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
        />
        <input
          style={input}
          placeholder="Address"
          value={form.address}
          onChange={(e) => setForm({ ...form, address: e.target.value })}
        />
        <select
  style={input}
  value={form.client_type}
  onChange={(e) => setForm({ ...form, client_type: e.target.value })}
>
  <option value="">Client type (optional)</option>
  <option value="restaurant">Restaurant</option>
  <option value="factory">Factory</option>
  <option value="retail">Retail</option>
  <option value="distributor">Distributor</option>
  <option value="other">Other</option>
</select>
<input
  style={input}
  placeholder="Registration number"
  value={form.registration_number}
  onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
/>
<textarea
  style={{ ...input, minHeight: 60, resize: "vertical" }}
  placeholder="Notes"
  value={form.notes}
  onChange={(e) => setForm({ ...form, notes: e.target.value })}
/>
        <button style={btn} disabled={busy}>
          {busy ? "Creating..." : "Create Company"}
        </button>
      </form>

      {/* Companies List */}
      <div style={card}>
        <div style={label}>COMPANIES ({companies.length})</div>
        {companies.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No companies yet. Create one above.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {companies.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: 12,
                  border: "1px solid #e2e8f0",
                  borderRadius: 6,
                  background: "#f8fafc",
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>{c.name}</div>
                {c.contact_name && <div style={{ fontSize: 13, color: "#475569" }}>👤 {c.contact_name}</div>}
                {c.email && <div style={{ fontSize: 13, color: "#475569" }}>📧 {c.email}</div>}
                {c.phone && <div style={{ fontSize: 13, color: "#475569" }}>📞 {c.phone}</div>}
                {c.address && <div style={{ fontSize: 13, color: "#475569" }}>📍 {c.address}</div>}
               {c.client_type && <div style={{ fontSize: 13, color: "#475569" }}>🏢 Type: {c.client_type}</div>}
{c.registration_number && <div style={{ fontSize: 13, color: "#475569" }}>📋 Reg#: {c.registration_number}</div>}
                <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                  Created: {new Date(c.created_at).toLocaleDateString()}
                </div>
                  <button 
    style={{ background: "none", border: "1px solid #fecaca", color: "#b91c1c", borderRadius: 4, padding: "4px 8px", fontSize: 12, cursor: "pointer" }}
    onClick={async () => {
      if (window.confirm(`Deactivate ${c.name}? It will be hidden from the list.`)) {
        await invoke("food_lab_deactivate_company", { id: c.id, version: c.version || 1 });
        await loadCompanies();
      }
    }}
  >
    Deactivate
  </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}