import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type Company = { id: string; name: string };
type Category = { id: string; name: string; code: string };
type Sample = {
  id: string;
  sample_code: string;
  product_name: string;
  client_id: string;
  client_name: string;
  category_id: string;
  category_name: string;
  sample_type: string | null;
  batch_number: string | null;
  lot_size: number | null;
  reception_date: string;
  priority: string;
  status: string;
  created_by: string;
  created_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };
const sectionTitle: CSSProperties = { fontSize: 14, fontWeight: 700, color: "#0f172a", marginTop: 12, marginBottom: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 4 };

export default function Samples({ onViewSample }: { onViewSample: (id: string) => void }) {
  const [samples, setSamples] = useState<Sample[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState({
    sample_code: "",
    product_name: "",
    client_id: "",
    category_id: "",
    sample_type: "routine",
    client_reference: "",
    batch_number: "",
    lot_size: "",
    quantity_received: "",
    collection_date: "",
    production_date: "",
    expiry_date: "",
    reception_date: new Date().toISOString().split("T")[0],
    sampling_location: "",
    sampling_method: "",
    sample_weight_volume: "",
    chain_of_custody_intact: true,
    temperature_on_receipt: "",
    storage_conditions: "",
    priority: "normal",
    status: "received",
    notes: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const loadData = useCallback(async () => {
    try {
      const [samps, comps, cats] = await Promise.all([
        invoke<Sample[]>("food_lab_list_samples"),
        invoke<Company[]>("food_lab_list_companies"),
        invoke<Category[]>("food_lab_list_categories"),
      ]);
      setSamples(samps);
      setCompanies(comps);
      setCategories(cats);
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

    if (!form.client_id || !form.category_id) {
      setError("Please select both a client and a category.");
      setBusy(false);
      return;
    }

    try {
      const actorEmail = (await invoke<any>("app_status")).email || "system";
      await invoke("food_lab_create_sample", {
        sampleCode: form.sample_code,
        productName: form.product_name,
        clientId: form.client_id,
        categoryId: form.category_id,
        sampleType: form.sample_type || null,
        clientReference: form.client_reference || null,
        batchNumber: form.batch_number || null,
        lotSize: form.lot_size ? parseInt(form.lot_size) : null,
        quantityReceived: form.quantity_received ? parseFloat(form.quantity_received) : null,
        collectionDate: form.collection_date || null,
        productionDate: form.production_date || null,
        expiryDate: form.expiry_date || null,
        receptionDate: form.reception_date ? new Date(form.reception_date).toISOString() : new Date().toISOString(),
        samplingLocation: form.sampling_location || null,
        samplingMethod: form.sampling_method || null,
        sampleWeightVolume: form.sample_weight_volume || null,
        chainOfCustodyIntact: form.chain_of_custody_intact,
        temperatureOnReceipt: form.temperature_on_receipt || null,
        storageConditions: form.storage_conditions || null,
        priority: form.priority,
        status: form.status,
        notes: form.notes || null,
        createdBy: actorEmail,
      });
      
      setForm({
        sample_code: "", product_name: "", client_id: "", category_id: "",
        sample_type: "routine", client_reference: "", batch_number: "",
        lot_size: "", quantity_received: "", collection_date: "",
        production_date: "", expiry_date: "",
        reception_date: new Date().toISOString().split("T")[0],
        sampling_location: "", sampling_method: "", sample_weight_volume: "",
        chain_of_custody_intact: true, temperature_on_receipt: "",
        storage_conditions: "", priority: "normal", status: "received", notes: "",
      });
      await loadData();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const filteredSamples = samples.filter(s => {
    const matchesSearch = 
      s.sample_code.toLowerCase().includes(search.toLowerCase()) ||
      s.product_name.toLowerCase().includes(search.toLowerCase()) ||
      s.client_name.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const statusColor = (status: string) => {
    switch (status) {
      case "received": return "#0f62fe";
      case "in_progress": return "#f59e0b";
      case "completed": return "#059669";
      case "rejected": return "#b91c1c";
      default: return "#64748b";
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Samples</h2>

      {error && (
        <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Create Form */}
      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW SAMPLE</div>

        <div style={sectionTitle}>Basic Information</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Sample code *"
            value={form.sample_code}
            onChange={(e) => setForm({ ...form, sample_code: e.target.value })}
            required
          />
          <input
            style={input}
            placeholder="Product name *"
            value={form.product_name}
            onChange={(e) => setForm({ ...form, product_name: e.target.value })}
            required
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.client_id}
            onChange={(e) => setForm({ ...form, client_id: e.target.value })}
            required
          >
            <option value="">Select client *</option>
            {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select
            style={input}
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            required
          >
            <option value="">Select category *</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.sample_type}
            onChange={(e) => setForm({ ...form, sample_type: e.target.value })}
          >
            <option value="routine">Routine</option>
            <option value="urgent">Urgent</option>
            <option value="research">Research</option>
            <option value="control">Control</option>
          </select>
          <input
            style={input}
            placeholder="Client reference"
            value={form.client_reference}
            onChange={(e) => setForm({ ...form, client_reference: e.target.value })}
          />
          <input
            style={input}
            placeholder="Batch number"
            value={form.batch_number}
            onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
          />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            type="number"
            placeholder="Lot size"
            value={form.lot_size}
            onChange={(e) => setForm({ ...form, lot_size: e.target.value })}
          />
          <input
            style={input}
            type="number"
            step="0.01"
            placeholder="Quantity received"
            value={form.quantity_received}
            onChange={(e) => setForm({ ...form, quantity_received: e.target.value })}
          />
        </div>

        <div style={sectionTitle}>Dates</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, fontSize: 11, marginBottom: 2 }}>Reception *</div>
            <input
              style={input}
              type="date"
              value={form.reception_date}
              onChange={(e) => setForm({ ...form, reception_date: e.target.value })}
              required
            />
          </div>
          <div>
            <div style={{ ...label, fontSize: 11, marginBottom: 2 }}>Collection</div>
            <input
              style={input}
              type="date"
              value={form.collection_date}
              onChange={(e) => setForm({ ...form, collection_date: e.target.value })}
            />
          </div>
          <div>
            <div style={{ ...label, fontSize: 11, marginBottom: 2 }}>Production</div>
            <input
              style={input}
              type="date"
              value={form.production_date}
              onChange={(e) => setForm({ ...form, production_date: e.target.value })}
            />
          </div>
          <div>
            <div style={{ ...label, fontSize: 11, marginBottom: 2 }}>Expiry</div>
            <input
              style={input}
              type="date"
              value={form.expiry_date}
              onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
            />
          </div>
        </div>

        <div style={sectionTitle}>Sampling Details</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Sampling location"
            value={form.sampling_location}
            onChange={(e) => setForm({ ...form, sampling_location: e.target.value })}
          />
          <input
            style={input}
            placeholder="Sampling method"
            value={form.sampling_method}
            onChange={(e) => setForm({ ...form, sampling_method: e.target.value })}
          />
        </div>
        <input
          style={input}
          placeholder="Sample weight/volume (e.g., 500g, 1L)"
          value={form.sample_weight_volume}
          onChange={(e) => setForm({ ...form, sample_weight_volume: e.target.value })}
        />

        <div style={sectionTitle}>Storage & Reception</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input
            style={input}
            placeholder="Temperature on receipt (e.g., 4°C)"
            value={form.temperature_on_receipt}
            onChange={(e) => setForm({ ...form, temperature_on_receipt: e.target.value })}
          />
          <input
            style={input}
            placeholder="Required storage conditions"
            value={form.storage_conditions}
            onChange={(e) => setForm({ ...form, storage_conditions: e.target.value })}
          />
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
          <input
            type="checkbox"
            checked={form.chain_of_custody_intact}
            onChange={(e) => setForm({ ...form, chain_of_custody_intact: e.target.checked })}
          />
          Chain of custody intact
        </label>

        <div style={sectionTitle}>Priority & Status</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <select
            style={input}
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          >
            <option value="normal">Normal</option>
            <option value="urgent">Urgent</option>
            <option value="critical">Critical</option>
          </select>
          <select
            style={input}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            <option value="received">Received</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        <textarea
          style={{ ...input, minHeight: 80, resize: "vertical" }}
          placeholder="Notes / Observations"
          value={form.notes}
          onChange={(e) => setForm({ ...form, notes: e.target.value })}
        />

        <button style={btn} disabled={busy}>
          {busy ? "Creating..." : "Create Sample"}
        </button>
      </form>

      {/* Samples List */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 10 }}>
          <div style={label}>SAMPLES ({filteredSamples.length})</div>
          <div style={{ display: "flex", gap: 8 }}>
            <select
              style={{ ...input, width: 150 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Status</option>
              <option value="received">Received</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="rejected">Rejected</option>
            </select>
            <input
              style={{ ...input, width: 250 }}
              placeholder="🔍 Search samples..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {filteredSamples.length === 0 ? (
          <div style={{ marginTop: 12, color: "#64748b", fontSize: 14 }}>No samples found.</div>
        ) : (
          <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            {filteredSamples.map((s) => (
              <div
                key={s.id}
                style={{
                  padding: 12,
                  border: "1px solid #e2e8f0",
                  borderRadius: 6,
                  background: "#f8fafc",
                  cursor: "pointer",
                  transition: "background 0.2s",
                }}
                onClick={() => onViewSample(s.id)}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#e2e8f0")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "#f8fafc")}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontWeight: 700, fontSize: 15, fontFamily: "ui-monospace, monospace" }}>
                        {s.sample_code}
                      </span>
                      <span style={{
                        padding: "2px 8px",
                        borderRadius: 4,
                        background: statusColor(s.status),
                        color: "#fff",
                        fontSize: 11,
                        fontWeight: 600,
                        textTransform: "uppercase",
                      }}>
                        {s.status}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 4 }}>
                      {s.product_name}
                    </div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                      <strong>Client:</strong> {s.client_name} · <strong>Category:</strong> {s.category_name}
                    </div>
                    <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>
                      {s.batch_number && <span><strong>Batch:</strong> {s.batch_number} · </span>}
                      {s.lot_size !== null && <span><strong>Lot:</strong> {s.lot_size} · </span>}
                      <strong>Received:</strong> {new Date(s.reception_date).toLocaleDateString()}
                    </div>
                    <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6 }}>
                      Priority: <strong>{s.priority}</strong> · Created by: {s.created_by}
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