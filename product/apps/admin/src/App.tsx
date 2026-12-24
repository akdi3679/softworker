import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { CSSProperties } from "react";
import Companies from "./pages/Companies";
import Categories from "./pages/Categories";
import Parameters from "./pages/Parameters";
import Standards from "./pages/Standards";
import Samples from "./pages/Samples";
import SampleDetail from "./pages/SampleDetail";
import LabSettings from "./pages/LabSettings";
import Reports from "./pages/Reports";
import QADashboard from "./pages/QADashboard";
import Dashboard from "./pages/Dashboard"; // <-- ADD THIS LINE


type Status = {
  device_status: "ok" | "new_device" | "tampered" | "unrecoverable";
  boot_error: string | null;
  signed_in: boolean;
  email: string | null;
  open_project_id: string | null;
};
type Summary = {
  project_id: string; name: string; business_name: string; business_type: string;
  admin_last_name: string; admin_email: string; table_count: number;
  event_count: number; audit_entries: number; audit_ok: boolean; encrypted: boolean;
};
type Row = { project_id: string; name: string };
type Identity = { signing_pubkey: string; encryption_pubkey: string };

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };
const label: CSSProperties = { fontSize: 12, color: "#64748b", fontWeight: 600, letterSpacing: 0.4 };
const mono: CSSProperties = { fontFamily: "ui-monospace, monospace", fontSize: 12, wordBreak: "break-all" };

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState(""); 
  const [password, setPassword] = useState("");
  const [form, setForm] = useState({ name: "", lastName: "", businessName: "", businessType: "food_lab" });
  const [error, setError] = useState(""); 
  const [busy, setBusy] = useState(false);
const [currentPage, setCurrentPage] = useState<"dashboard" | "companies" | "categories" | "parameters" | "standards" | "samples" | "sample_detail" | "lab_settings" | "reports" | "qa_dashboard">("dashboard");
const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const s = await invoke<Status>("app_status");
      setStatus(s);
      if (s.boot_error) return;
      setIdentity(await invoke<Identity>("device_identity").catch(() => null));
      if (s.signed_in) {
        setRows(await invoke<Row[]>("list_projects"));
        setSummary(s.open_project_id ? await invoke<Summary>("project_summary") : null);
      } else { setRows([]); setSummary(null); }
    } catch (e) { 
      console.error("Refresh error:", e);
      setError(String(e)); 
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); await refresh(); } catch (e) { 
      console.error("Action error:", e);
      setError(String(e)); 
    } finally { setBusy(false); }
  };

  const submitAuth = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      if (mode === "signup") await invoke("signup", { email, password });
      await invoke("login", { email, password });
      setPassword("");
    });
  };

      const submitProject = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      await invoke("create_project", {
        name: form.name,
        adminLastName: form.lastName,      // camelCase (NOT admin_last_name)
        businessType: form.businessType,   // camelCase (NOT business_type)
        businessName: form.businessName,   // camelCase (NOT business_name)
      });
    });
  };

  const shell = (title: string, sub: string, body: React.ReactNode) => (
    <div style={{ fontFamily: "system-ui, sans-serif", background: "#f8fafc", minHeight: "100vh", color: "#0f172a" }}>
      <div style={{ background: "#0f172a", color: "#fff", padding: "16px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>🧪 FoodLab</div>
          <div style={{ fontSize: 13, color: "#94a3b8" }}>{sub}</div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {status?.signed_in && (
            <button onClick={() => run(async () => { await invoke("logout"); })} style={{ ...btn, background: "#334155" }}>Log out</button>
          )}
          <button onClick={refresh} style={{ ...btn, background: "#1e293b" }}>↻</button>
        </div>
      </div>
      <div style={{ maxWidth: 860, margin: "0 auto", padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {error && <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>{error}</div>}
        {body}
      </div>
    </div>
  );

  if (!status) return shell("Loading…", "opening device state", <div style={card}>Initializing…</div>);

  if (status.boot_error) return shell("Device state unavailable", "fail-closed", (
    <div style={{ ...card, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c" }}>
      {status.boot_error}
    </div>
  ));

  if (status.device_status === "tampered") return shell("Read-only — device state tampered", "admin_state.db missing or rolled back", (
    <div style={{ ...card, background: "#fffbeb", border: "1px solid #fde68a", color: "#92400e", fontSize: 14 }}>
      Writes are refused until recovery. Your project files are untouched on disk.
    </div>
  ));

  if (!status.signed_in) return shell(
    mode === "signup" ? "Create your lab account" : "Welcome back",
    "local account · works offline",
    <form onSubmit={submitAuth} style={{ ...card, display: "flex", flexDirection: "column", gap: 10, maxWidth: 380 }}>
      <input style={input} type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
      <input style={input} type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
      <button style={btn} disabled={busy}>{mode === "signup" ? "Create account" : "Log in"}</button>
      <button type="button" onClick={() => setMode(mode === "signup" ? "login" : "signup")}
        style={{ background: "none", border: "none", color: "#0f62fe", cursor: "pointer", fontSize: 13 }}>
        {mode === "signup" ? "I already have an account" : "Create an account"}
      </button>
      <div style={{ fontSize: 12, color: "#64748b" }}>The password unlocks the app. It derives no encryption key.</div>
    </form>
  );

  if (!status.open_project_id) return shell("Your projects", status.email ?? "", (
    <>
      {rows.length > 0 && (
        <div style={card}>
          <div style={label}>EXISTING</div>
          {rows.map(r => (
            <div key={r.project_id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8 }}>
              <span style={{ fontWeight: 600 }}>{r.name}</span>
              <button style={btn} disabled={busy} onClick={() => run(async () => { 
                // FIXED: Use snake_case to match Rust exactly
                await invoke("open_project", { projectId: r.project_id }); // camelCase
              })}>Open</button>
            </div>
          ))}
        </div>
      )}
      <form onSubmit={submitProject} style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={label}>NEW PROJECT — four fields</div>
        <input style={input} placeholder="Project name" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required />
        <input style={input} placeholder="Admin last name" value={form.lastName} onChange={e => setForm({ ...form, lastName: e.target.value })} required />
        <select style={input} value={form.businessType} onChange={e => setForm({ ...form, businessType: e.target.value })}>
          <option value="food_lab">Food laboratory</option>
          <option value="medical_reception">Medical reception</option>
          <option value="other">Other</option>
        </select>
        <input style={input} placeholder="Business name" value={form.businessName} onChange={e => setForm({ ...form, businessName: e.target.value })} required />
        <button style={btn} disabled={busy}>Create encrypted project</button>
        <div style={{ fontSize: 12, color: "#64748b" }}>Plan limits arrive with licensing (Phase 2). Modules activate in Phase 3+.</div>
      </form>
    </>
  ));

  return shell(summary?.name ?? "Project", summary?.business_name ?? "", (
    <>
      {/* Navigation Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button
          style={{
            ...btn,
            background: currentPage === "dashboard" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "dashboard" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("dashboard")}
        >
          Dashboard
        </button>
        <button
          style={{
            ...btn,
            background: currentPage === "companies" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "companies" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("companies")}
        >
          Companies
        </button>
         <button
          style={{
            ...btn,
            background: currentPage === "categories" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "categories" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("categories")}
        >
          Categories
        </button>
         <button
          style={{
            ...btn,
            background: currentPage === "parameters" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "parameters" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("parameters")}
        >
          Parameters
        </button>

        <button
          style={{
            ...btn,
            background: currentPage === "standards" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "standards" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("standards")}
        >
          Standards
        </button>
         <button
          style={{
            ...btn,
            background: currentPage === "samples" ? "#0f62fe" : "#e2e8f0",
            color: currentPage === "samples" ? "#fff" : "#0f172a",
          }}
          onClick={() => setCurrentPage("samples")}
        >
          Samples
        </button>
                <button
          style={{ ...btn, background: currentPage === "lab_settings" ? "#0f62fe" : "#e2e8f0", color: currentPage === "lab_settings" ? "#fff" : "#0f172a" }}
          onClick={() => setCurrentPage("lab_settings")}
        >
          Lab Settings
        </button>
        <button
          style={{ ...btn, background: currentPage === "reports" ? "#0f62fe" : "#e2e8f0", color: currentPage === "reports" ? "#fff" : "#0f172a" }}
          onClick={() => setCurrentPage("reports")}
        >
          Reports
        </button>
                <button
          style={{ ...btn, background: currentPage === "qa_dashboard" ? "#0f62fe" : "#e2e8f0", color: currentPage === "qa_dashboard" ? "#fff" : "#0f172a" }}
          onClick={() => setCurrentPage("qa_dashboard")}
        >
          QA Dashboard
        </button>
      </div>

      {/* Page Content */}
      {currentPage === "dashboard" && <Dashboard /> }

       {currentPage === "companies" && <Companies />}
      {currentPage === "categories" && <Categories />}
            {currentPage === "parameters" && <Parameters />}
                  {currentPage === "standards" && <Standards />}
                       
                        {currentPage === "samples" && (
        <Samples onViewSample={(id) => { setSelectedSampleId(id); setCurrentPage("sample_detail"); }} />
      )}
      
      {currentPage === "sample_detail" && selectedSampleId && (
        <SampleDetail sampleId={selectedSampleId} onBack={() => setCurrentPage("samples")} />
      )}
            {currentPage === "lab_settings" && <LabSettings />}
      {currentPage === "reports" && <Reports />}
    
          {currentPage === "qa_dashboard" && <QADashboard />}
          </>
  ));
}