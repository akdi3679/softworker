import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";

type Sample = { id: string; sample_code: string; batch_number: string; priority: string; status: string; reception_date: string };
type Company = { id: string; name: string; contact_name: string; email: string };
type Audit = { ok: boolean; entries: number; broken_at: number | null; reason: string };

const input: React.CSSProperties = { padding: "9px 10px", borderRadius: "6px", border: "1px solid #cbd5e1", fontSize: "14px", width: "100%", boxSizing: "border-box" };
const btn: React.CSSProperties = { padding: "10px 16px", borderRadius: "6px", border: "none", cursor: "pointer", fontWeight: 600, fontSize: "14px" };
const card: React.CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" };

const priorityStyle = (p: string): React.CSSProperties => {
  const map: Record<string, [string, string]> = {
    urgent: ["#fee2e2", "#b91c1c"], high: ["#fef3c7", "#92400e"],
    normal: ["#dbeafe", "#1e40af"], low: ["#f1f5f9", "#475569"],
  };
  const [bg, fg] = map[p] ?? map.normal;
  return { background: bg, color: fg, padding: "3px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 700 };
};

export default function App() {
  const [mode, setMode] = useState<"login" | "signup" | "project" | "dashboard">("signup");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [lastName, setLastName] = useState(""); const [projectName, setProjectName] = useState("");
  const [businessName, setBusinessName] = useState(""); const [deviceKey, setDeviceKey] = useState("");
  const [error, setError] = useState(""); const [loading, setLoading] = useState(false);

  const [samples, setSamples] = useState<Sample[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [audit, setAudit] = useState<Audit | null>(null);
  const [dataError, setDataError] = useState("");
  const [search, setSearch] = useState("");

  const [newSample, setNewSample] = useState({ code: "", batch: "", priority: "normal" });
  const [sampleMsg, setSampleMsg] = useState("");
  const [newCompany, setNewCompany] = useState({ name: "", contact: "", email: "" });
  const [companyMsg, setCompanyMsg] = useState("");

  // Each loader has its OWN try/catch, so one missing command cannot block the others.
  const loadSamples = async () => {
    try { setSamples(await invoke<Sample[]>("list_samples")); }
    catch (e) { setDataError((p) => p + " | list_samples: " + String(e)); }
  };
  const loadCompanies = async () => {
    try { setCompanies(await invoke<Company[]>("list_companies")); }
    catch (e) { setDataError((p) => p + " | list_companies: " + String(e)); }
  };
  const loadAudit = async () => {
    try { setAudit(await invoke<Audit>("verify_audit_chain")); }
    catch (e) { setDataError((p) => p + " | verify_audit_chain: " + String(e)); }
  };
  const refresh = async () => {
    setDataError("");
    await Promise.all([loadSamples(), loadCompanies(), loadAudit()]);
  };

  useEffect(() => {
    if (mode !== "dashboard") return;
    invoke<string>("get_device_identity").then(setDeviceKey).catch(console.error);
    refresh();
  }, [mode]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");
    try {
      if (mode === "signup") { await invoke("signup", { email, password, lastName }); setMode("login"); }
      else { await invoke("login", { email, password }); setMode("project"); }
    } catch (err) { setError(String(err)); } finally { setLoading(false); }
  };

  const handleProject = async (e: React.FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");
    try { await invoke("create_project", { name: projectName, businessName }); setMode("dashboard"); }
    catch (err) { setError(String(err)); } finally { setLoading(false); }
  };

  const handleSample = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await invoke("create_sample", { sampleCode: newSample.code, batchNumber: newSample.batch, priority: newSample.priority });
      setNewSample({ code: "", batch: "", priority: "normal" });
      setSampleMsg("✔ Sample received and sealed");
      await refresh();
      setTimeout(() => setSampleMsg(""), 3000);
    } catch (err) { setSampleMsg("Error: " + String(err)); }
  };

  const handleCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await invoke("create_company", { name: newCompany.name, contactName: newCompany.contact, email: newCompany.email });
      setNewCompany({ name: "", contact: "", email: "" });
      setCompanyMsg("✔ Client added and sealed");
      await refresh();
      setTimeout(() => setCompanyMsg(""), 3000);
    } catch (err) { setCompanyMsg("Error: " + String(err)); }
  };

  if (mode === "dashboard") {
    const filtered = samples.filter((s) =>
      (s.sample_code + " " + s.batch_number).toLowerCase().includes(search.toLowerCase())
    );

    return (
      <div style={{ fontFamily: "system-ui, sans-serif", background: "#f8fafc", minHeight: "100vh", color: "#0f172a" }}>
        <div style={{ background: "#0f172a", color: "#fff", padding: "16px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <div style={{ fontSize: "18px", fontWeight: 700 }}>🧪 FoodLab</div>
            <div style={{ fontSize: "13px", color: "#94a3b8" }}>{projectName || "Project"} · {businessName}</div>
          </div>
          <button onClick={refresh} style={{ ...btn, background: "#1e293b", color: "#fff" }}>↻ Refresh</button>
        </div>

        <div style={{ maxWidth: "860px", margin: "0 auto", padding: "20px", display: "flex", flexDirection: "column", gap: "16px" }}>

          {dataError && (
            <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: "13px" }}>
              <strong>Backend error:</strong> {dataError}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px" }}>
            <div style={card}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>SAMPLES</div>
              <div style={{ fontSize: "28px", fontWeight: 700 }}>{samples.length}</div>
            </div>
            <div style={card}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>CLIENTS</div>
              <div style={{ fontSize: "28px", fontWeight: 700 }}>{companies.length}</div>
            </div>
            <div style={{ ...card, background: audit?.ok ? "#ecfdf5" : audit ? "#fef2f2" : "#fff", border: `1px solid ${audit?.ok ? "#a7f3d0" : audit ? "#fecaca" : "#e2e8f0"}` }}>
              <div style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>AUDIT CHAIN</div>
              <div style={{ fontSize: "16px", fontWeight: 700, color: audit?.ok ? "#047857" : audit ? "#b91c1c" : "#64748b", marginTop: "6px" }}>
                {audit === null ? "Checking…" : audit.ok ? `✔ Intact — ${audit.entries} entries` : `✘ Broken at #${audit.broken_at}`}
              </div>
              {audit && !audit.ok && <div style={{ fontSize: "11px", color: "#b91c1c" }}>{audit.reason}</div>}
            </div>
          </div>

          <div style={card}>
            <h3 style={{ margin: "0 0 12px" }}>📥 Receive New Sample</h3>
            <form onSubmit={handleSample} style={{ display: "grid", gridTemplateColumns: "2fr 1.5fr 1fr auto", gap: "8px", alignItems: "center" }}>
              <input style={input} placeholder="Sample Code *" value={newSample.code} onChange={(e) => setNewSample({ ...newSample, code: e.target.value })} required />
              <input style={input} placeholder="Batch" value={newSample.batch} onChange={(e) => setNewSample({ ...newSample, batch: e.target.value })} />
              <select style={input} value={newSample.priority} onChange={(e) => setNewSample({ ...newSample, priority: e.target.value })}>
                <option value="low">Low</option><option value="normal">Normal</option>
                <option value="high">High</option><option value="urgent">Urgent</option>
              </select>
              <button type="submit" style={{ ...btn, background: "#10b981", color: "#fff" }}>Receive</button>
            </form>
            {sampleMsg && <div style={{ marginTop: "10px", color: "#047857", fontWeight: 600, fontSize: "14px" }}>{sampleMsg}</div>}
          </div>

          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", marginBottom: "12px", flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>📋 Received Samples ({filtered.length})</h3>
              <input style={{ ...input, maxWidth: "220px" }} placeholder="Search code or batch…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {filtered.length === 0 ? <p style={{ color: "#94a3b8", margin: 0 }}>No samples found.</p> : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "#64748b", borderBottom: "2px solid #e2e8f0" }}>
                    <th style={{ padding: "8px" }}>Code</th><th style={{ padding: "8px" }}>Batch</th>
                    <th style={{ padding: "8px" }}>Priority</th><th style={{ padding: "8px" }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((s) => (
                    <tr key={s.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px 8px", fontWeight: 700 }}>{s.sample_code}</td>
                      <td style={{ padding: "10px 8px", color: "#475569" }}>{s.batch_number || "—"}</td>
                      <td style={{ padding: "10px 8px" }}><span style={priorityStyle(s.priority)}>{s.priority}</span></td>
                      <td style={{ padding: "10px 8px" }}><span style={{ background: "#dbeafe", color: "#1e40af", padding: "3px 9px", borderRadius: "999px", fontSize: "11px", fontWeight: 700 }}>{s.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={card}>
            <h3 style={{ margin: "0 0 12px" }}>🏢 Add Client</h3>
            <form onSubmit={handleCompany} style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1.5fr auto", gap: "8px", alignItems: "center" }}>
              <input style={input} placeholder="Company *" value={newCompany.name} onChange={(e) => setNewCompany({ ...newCompany, name: e.target.value })} required />
              <input style={input} placeholder="Contact" value={newCompany.contact} onChange={(e) => setNewCompany({ ...newCompany, contact: e.target.value })} />
              <input style={input} type="email" placeholder="Email" value={newCompany.email} onChange={(e) => setNewCompany({ ...newCompany, email: e.target.value })} />
              <button type="submit" style={{ ...btn, background: "#0f62fe", color: "#fff" }}>Add</button>
            </form>
            {companyMsg && <div style={{ marginTop: "10px", color: "#1e40af", fontWeight: 600, fontSize: "14px" }}>{companyMsg}</div>}
            {companies.length > 0 && (
              <ul style={{ margin: "14px 0 0", paddingLeft: "18px", fontSize: "14px", color: "#334155" }}>
                {companies.map((c) => (
                  <li key={c.id} style={{ marginBottom: "5px" }}>
                    <strong>{c.name}</strong>{c.contact_name && ` — ${c.contact_name}`}{c.email && ` · ${c.email}`}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div style={{ ...card, background: "#f1f5f9", fontSize: "12px", color: "#64748b" }}>
            <strong>🔐 Device Identity</strong>
            <div style={{ wordBreak: "break-all", marginTop: "4px", fontFamily: "monospace" }}>{deviceKey}</div>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "project") {
    return (
      <div style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", height: "100vh", background: "#f8fafc" }}>
        <div style={{ ...card, width: "340px" }}>
          <h2 style={{ marginTop: 0 }}>Create Your Lab</h2>
          <form onSubmit={handleProject} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <input style={input} placeholder="Project Name" value={projectName} onChange={(e) => setProjectName(e.target.value)} required />
            <input style={input} placeholder="Business Name" value={businessName} onChange={(e) => setBusinessName(e.target.value)} required />
            <button type="submit" disabled={loading} style={{ ...btn, background: "#0f62fe", color: "#fff" }}>Create Project</button>
          </form>
          {error && <p style={{ color: "#b91c1c", fontSize: "13px" }}>{error}</p>}
        </div>
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", height: "100vh", background: "#f8fafc" }}>
      <div style={{ ...card, width: "340px" }}>
        <h2 style={{ marginTop: 0 }}>FoodLab {mode === "signup" ? "Setup" : "Login"}</h2>
        <form onSubmit={handleAuth} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          {mode === "signup" && <input style={input} placeholder="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} required />}
          <input style={input} type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <input style={input} type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          <button type="submit" disabled={loading} style={{ ...btn, background: "#0f62fe", color: "#fff" }}>
            {mode === "signup" ? "Create Account" : "Log In"}
          </button>
        </form>
        {error && <p style={{ color: "#b91c1c", fontSize: "13px" }}>{error}</p>}
        <p style={{ textAlign: "center", fontSize: "13px", marginBottom: 0 }}>
          <button onClick={() => setMode(mode === "signup" ? "login" : "signup")} style={{ background: "none", border: "none", color: "#0f62fe", cursor: "pointer" }}>
            {mode === "signup" ? "Log in" : "Create account"}
          </button>
        </p>
      </div>
    </div>
  );
}