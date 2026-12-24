import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";

type LabSettings = {
  lab_name_fr: string;
  lab_name_ar: string;
  address_fr: string;
  address_ar: string;
  phone: string;
  email: string;
  website: string;
  accreditation_number: string;
  accreditation_body: string;
  logo_url: string;
  report_footer_fr: string;
  report_footer_ar: string;
  updated_at: string;
};

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };
const sectionTitle: CSSProperties = { fontSize: 14, fontWeight: 700, color: "#0f172a", marginTop: 12, marginBottom: 8, borderBottom: "1px solid #e2e8f0", paddingBottom: 4 };

export default function LabSettings() {
  const [form, setForm] = useState({
    lab_name_fr: "", lab_name_ar: "", address_fr: "", address_ar: "",
    phone: "", email: "", website: "", accreditation_number: "",
    accreditation_body: "", logo_url: "", report_footer_fr: "", report_footer_ar: "",
  });
  const [existing, setExisting] = useState<LabSettings | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const data = await invoke<LabSettings | null>("food_lab_get_lab_settings");
      if (data) {
        setExisting(data);
        setForm({
          lab_name_fr: data.lab_name_fr, lab_name_ar: data.lab_name_ar,
          address_fr: data.address_fr, address_ar: data.address_ar,
          phone: data.phone, email: data.email, website: data.website,
          accreditation_number: data.accreditation_number,
          accreditation_body: data.accreditation_body,
          logo_url: data.logo_url,
          report_footer_fr: data.report_footer_fr, report_footer_ar: data.report_footer_ar,
        });
      }
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => { loadSettings(); }, [loadSettings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await invoke("food_lab_save_lab_settings", {
        labNameFr: form.lab_name_fr, labNameAr: form.lab_name_ar,
        addressFr: form.address_fr, addressAr: form.address_ar,
        phone: form.phone, email: form.email, website: form.website,
        accreditationNumber: form.accreditation_number,
        accreditationBody: form.accreditation_body,
        logoUrl: form.logo_url,
        reportFooterFr: form.report_footer_fr, reportFooterAr: form.report_footer_ar,
      });
      setSuccess("✅ Laboratory settings saved successfully!");
      await loadSettings();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <h2 style={{ margin: 0 }}>Laboratory Settings</h2>

      {error && <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>{error}</div>}
      {success && <div style={{ ...card, background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#047857", fontSize: 13 }}>{success}</div>}

      <form onSubmit={handleSubmit} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>LABORATORY IDENTIFICATION</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Lab Name (French) *</div>
            <input style={input} value={form.lab_name_fr} onChange={(e) => setForm({ ...form, lab_name_fr: e.target.value })} required />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Lab Name (Arabic) *</div>
            <input style={input} dir="rtl" value={form.lab_name_ar} onChange={(e) => setForm({ ...form, lab_name_ar: e.target.value })} required />
          </div>
        </div>

        <div style={sectionTitle}>ADDRESS</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Address (French)</div>
            <textarea style={{ ...input, minHeight: 60, resize: "vertical" }} value={form.address_fr} onChange={(e) => setForm({ ...form, address_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Address (Arabic)</div>
            <textarea style={{ ...input, minHeight: 60, resize: "vertical", direction: "rtl" }} value={form.address_ar} onChange={(e) => setForm({ ...form, address_ar: e.target.value })} />
          </div>
        </div>

        <div style={sectionTitle}>CONTACT</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <input style={input} placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input style={input} placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input style={input} placeholder="Website" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
        </div>

        <div style={sectionTitle}>ACCREDITATION</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input style={input} placeholder="Accreditation Number" value={form.accreditation_number} onChange={(e) => setForm({ ...form, accreditation_number: e.target.value })} />
          <input style={input} placeholder="Accreditation Body" value={form.accreditation_body} onChange={(e) => setForm({ ...form, accreditation_body: e.target.value })} />
        </div>

        <div style={sectionTitle}>BRANDING</div>
        <input style={input} placeholder="Logo URL" value={form.logo_url} onChange={(e) => setForm({ ...form, logo_url: e.target.value })} />

        <div style={sectionTitle}>REPORT FOOTER</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Footer (French)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical" }} value={form.report_footer_fr} onChange={(e) => setForm({ ...form, report_footer_fr: e.target.value })} />
          </div>
          <div>
            <div style={{ ...label, marginBottom: 4 }}>Footer (Arabic)</div>
            <textarea style={{ ...input, minHeight: 80, resize: "vertical", direction: "rtl" }} value={form.report_footer_ar} onChange={(e) => setForm({ ...form, report_footer_ar: e.target.value })} />
          </div>
        </div>

        <button style={btn} disabled={busy}>
          {busy ? "Saving..." : existing ? "Update Settings" : "Save Settings"}
        </button>
      </form>
    </div>
  );
}