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
   refused_modules: string[];
};
type Summary = {
  project_id: string; name: string; business_name: string; business_type: string;
  admin_last_name: string; admin_email: string; table_count: number;
  event_count: number; audit_entries: number; audit_ok: boolean; encrypted: boolean;
};
type Row = { project_id: string; name: string };

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const input: CSSProperties = { padding: "9px 10px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: 14, width: "100%", boxSizing: "border-box" };
const btn: CSSProperties = { padding: "10px 16px", borderRadius: 6, border: "none", cursor: "pointer", fontWeight: 600, fontSize: 14, background: "#0f62fe", color: "#fff" };

export default function App() {
  const [status, setStatus] = useState<Status | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState(""); 
  const [password, setPassword] = useState("");
  const [form, setForm] = useState({ name: "", lastName: "", businessName: "", businessType: "food_lab" });
  const [error, setError] = useState(""); 
  const [busy, setBusy] = useState(false);
  const [businessTypeSearch, setBusinessTypeSearch] = useState("");
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [signupStep, setSignupStep] = useState<"credentials" | "otp" | "success">("credentials");
  const [otpCode, setOtpCode] = useState("");
  const [activeTab, setActiveTab] = useState<"create" | "join" | "list">("create");
  const [showPayment, setShowPayment] = useState(false);
  const [createdProjectId, setCreatedProjectId] = useState<string | null>(null);
const [currentPage, setCurrentPage] = useState<"dashboard" | "companies" | "categories" | "parameters" | "standards" | "samples" | "sample_detail" | "lab_settings" | "reports" | "qa_dashboard">("dashboard");
const [selectedSampleId, setSelectedSampleId] = useState<string | null>(null);
  // Map business types to their available modules
  const businessTypeToModules: Record<string, { id: string; name: string; version: string }[]> = {
    "food_lab": [
      { id: "food-lab", name: "Food-Lab", version: "1.0.0" }
    ],
    "medical": [
      { id: "medical-reception", name: "Medical Reception", version: "1.0.0" }
    ],
    "food_testing": [
      { id: "food-lab", name: "Food-Lab", version: "1.0.0" }
    ],
    "clinical": [
      { id: "medical-reception", name: "Medical Reception", version: "1.0.0" }
    ],
  };

  // Get available modules based on business type search
  const getAvailableModules = () => {
    const search = businessTypeSearch.toLowerCase().trim();
    const matchingTypes = Object.entries(businessTypeToModules)
      .filter(([type]) => type.toLowerCase().includes(search))
      .flatMap(([, modules]) => modules);
    
    // Remove duplicates
    return Array.from(new Map(matchingTypes.map(m => [m.id, m])).values());
  };
  const refresh = useCallback(async () => {
    setError("");
    try {
      const s = await invoke<Status>("app_status");
      setStatus(s);
      if (s.boot_error) return;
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

 const submitAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      const { invoke } = await import("@tauri-apps/api/core");

      if (mode === "signup") {
        if (signupStep === "credentials") {
          // Step 1: Create local account
          await invoke("signup", { email, password });
          
          // Step 2: Request email OTP
          await invoke("request_email_verification", { email });
          
          setSignupStep("otp");
          setError(""); // Clear any previous errors
        } 
        else if (signupStep === "otp") {
          // Step 3: Verify the OTP code
          try {
            await invoke("verify_email_code", { email, code: otpCode });
            
            // OTP verified! Now try to log in
            try {
              await invoke("login", { email, password });
              setSignupStep("success");
              await refresh();
            } catch (loginErr) {
              // Auto-login failed, but account is verified
              console.error("Auto-login failed:", loginErr);
              setSignupStep("success");
              setError("✅ Email verified! Please log in manually below.");
              setMode("login");
              setSignupStep("credentials");
              setOtpCode("");
            }
          } catch (otpErr) {
            setError(String(otpErr));
          }
        }
      } 
      else {
        // Normal login flow
        await invoke("login", { email, password });
        await refresh();
      }
      
      // Only clear password after successful login
      if (signupStep === "success" || (mode === "login" && !error)) {
        setPassword("");
        setOtpCode("");
      }
    } catch (e) {
      console.error("Auth error:", e);
      setError(String(e));
    } finally {
      setBusy(false);
    }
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
        
        {/* 👇 ADD THE WARNING BANNER RIGHT HERE 👇 */}
        {status?.signed_in && status.refused_modules && status.refused_modules.length > 0 && (
          <div style={{ 
            background: "#fef2f2", 
            border: "1px solid #fecaca", 
            borderRadius: 8, 
            padding: 16, 
            color: "#b91c1c"
          }}>
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>
              ⚠️ Security Warning: Module Verification Failed
            </div>
            <div style={{ fontSize: 13 }}>
              The following modules were refused to load due to tampering, expiration, or missing signatures:
            </div>
            <ul style={{ margin: "8px 0 0 20px", fontSize: 13 }}>
              {status.refused_modules.map(mod => (
                <li key={mod}><code>{mod}</code></li>
              ))}
            </ul>
            <div style={{ fontSize: 12, marginTop: 8, color: "#991b1b" }}>
              Please contact support or re-install the modules from your dashboard.
            </div>
          </div>
        )}
        {/* 👆 END OF WARNING BANNER 👆 */}
        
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

    if (!status.signed_in) {
    const title = mode === "signup" 
      ? (signupStep === "credentials" ? "Create your lab account" : signupStep === "otp" ? "Verify your email" : "Account Created!")
      : "Welcome back";
      
    const subtitle = mode === "signup" 
      ? "local account · works offline" 
      : "local account · works offline";

    return shell(title, subtitle, (
      <form onSubmit={submitAuth} style={{ ...card, display: "flex", flexDirection: "column", gap: 12, maxWidth: 380 }}>
        
        {/* --- STEP 1: CREDENTIALS --- */}
        {mode === "signup" && signupStep === "credentials" && (
          <>
            <input style={input} type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
<input 
  style={input} 
  type="password" 
  placeholder="Local Unlock Password" 
  value={password} 
  onChange={e => setPassword(e.target.value)} 
  required 
/>
<div style={{ fontSize: 11, color: "#64748b", marginTop: -8 }}>
  Must be 8+ chars, 1 uppercase, 1 lowercase, 1 number
</div>
            <button style={btn} disabled={busy}>Create account & send code</button>
            <div style={{ fontSize: 12, color: "#64748b" }}>A 6-digit code will be sent to your email.</div>
          </>
        )}

        {/* --- STEP 2: OTP VERIFICATION --- */}
              {/* --- STEP 2: OTP VERIFICATION --- */}
        {mode === "signup" && signupStep === "otp" && (
          <>
            <div style={{ fontSize: 14, color: "#0f172a", textAlign: "center" }}>
              We sent a 6-digit code to <strong>{email}</strong>
            </div>
            <input 
              style={{ ...input, textAlign: "center", fontSize: 24, letterSpacing: 8, fontFamily: "monospace" }} 
              type="text" 
              placeholder="000000" 
              maxLength={6}
              value={otpCode} 
              onChange={e => setOtpCode(e.target.value.replace(/\D/g, ""))} 
              required 
            />
            <button style={btn} disabled={busy || otpCode.length !== 6}>Verify Code</button>
            
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
              <button 
                type="button" 
                onClick={() => { setSignupStep("credentials"); setOtpCode(""); setError(""); }}
                style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 13 }}
              >
                ← Change email
              </button>
              
              {/* --- ADD THIS RESEND BUTTON --- */}
              <button 
                type="button" 
                onClick={async () => {
                  try {
                    const { invoke } = await import("@tauri-apps/api/core");
                    setBusy(true);
                    await invoke("request_email_verification", { email });
                    setError("");
                    alert("✅ New code sent! Check your inbox.");
                  } catch (e) {
                    setError(String(e));
                  } finally {
                    setBusy(false);
                  }
                }}
                style={{ background: "none", border: "none", color: "#0f62fe", cursor: "pointer", fontSize: 13 }}
                disabled={busy}
              >
                Resend Code →
              </button>
              {/* ----------------------------- */}
            </div>
          </>
        )}

        {/* --- STEP 3: SUCCESS --- */}
        {mode === "signup" && signupStep === "success" && (
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Email Verified!</div>
            <div style={{ fontSize: 14, color: "#64748b", marginBottom: 16 }}>Your local account is ready.</div>
            <button style={btn} onClick={() => { setMode("login"); setSignupStep("credentials"); }}>
              Log in to continue
            </button>
          </div>
        )}

        {/* --- NORMAL LOGIN --- */}
        {mode === "login" && (
          <>
            <input style={input} type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
            <input style={input} type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
            <button style={btn} disabled={busy}>Log in</button>
          </>
        )}

        {/* --- TOGGLE MODE --- */}
        {signupStep === "credentials" && (
          <button 
            type="button" 
            onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); }}
            style={{ background: "none", border: "none", color: "#0f62fe", cursor: "pointer", fontSize: 13, marginTop: 8 }}
          >
            {mode === "signup" ? "I already have an account" : "Create an account"}
          </button>
        )}
        
        {error && <div style={{ fontSize: 13, color: "#b91c1c", textAlign: "center" }}>{error}</div>}
      </form>
    ));
  }

  
   // ==========================================
  // SIGNED-IN VIEW: Clean 4-State Flow
  // ==========================================
  if (status.signed_in) {
    
    // STATE 1: Payment Screen (Shown immediately after project creation)
    if (showPayment && createdProjectId) {
      return shell("Activate Workspace", "complete your setup", (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", maxWidth: 500, margin: "0 auto" }}>
          <div style={{ ...card, padding: 32, width: "100%", boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)" }}>
            <div style={{ textAlign: "center", marginBottom: 24 }}>
              <div style={{ fontSize: 40, marginBottom: 8 }}>🔒</div>
              <h3 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "#0f172a" }}>Activate Your Workspace</h3>
              <p style={{ margin: "8px 0 0 0", color: "#64748b", fontSize: 14 }}>
                Project <strong>"{form.name}"</strong> is ready. Select a plan to activate your modules.
              </p>
            </div>
            <div style={{ background: "#f8fafc", border: "2px solid #0f62fe", borderRadius: 12, padding: 20, textAlign: "center", marginBottom: 24 }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#0f62fe", textTransform: "uppercase", letterSpacing: 1 }}>Food-Lab Solo Cloud</div>
              <div style={{ fontSize: 36, fontWeight: 800, color: "#0f172a", margin: "12px 0" }}>149 TND <span style={{ fontSize: 16, fontWeight: 400, color: "#64748b" }}>/ month</span></div>
              <div style={{ fontSize: 13, color: "#64748b" }}>Billed securely in USD (~$50/mo). Cancel anytime.</div>
            </div>
            <button 
              style={{ ...btn, background: "#059669", fontSize: 16, fontWeight: 600, padding: "14px 24px", width: "100%" }}
              onClick={async () => {
                try {
                  const { invoke } = await import("@tauri-apps/api/core");
                  await invoke("mock_payment_checkout", { projectId: createdProjectId });
                  await new Promise(r => setTimeout(r, 1500));
                  await invoke("activate_license", { projectId: createdProjectId });
                  for (const mod of selectedModules) {
                    await invoke("install_module", { projectId: createdProjectId, moduleId: mod });
                  }
                  await refresh();
                  setShowPayment(false);
                  setCreatedProjectId(null);
                } catch (e) {
                  setError(String(e));
                }
              }}
            >
              💳 Subscribe & Activate Now
            </button>
            <button style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer", fontSize: 14, padding: 8, width: "100%", marginTop: 8 }} onClick={() => { setShowPayment(false); setCreatedProjectId(null); }}>
              ← Cancel and go back to projects
            </button>
          </div>
        </div>
      ));
    }

    // STATE 2: Create Project Form
    if (activeTab === "create") {
      const availableModules = getAvailableModules();
      const canSelectModules = businessTypeSearch.trim().length >= 2;

      return shell("Create New Project", "local account · works offline", (
        <>
          <button style={{ ...btn, background: "transparent", color: "#64748b", border: "1px solid #cbd5e1", marginBottom: 16, width: "fit-content" }} onClick={() => { setActiveTab("list"); setBusinessTypeSearch(""); setSelectedModules([]); setForm({ name: "", lastName: "", businessName: "", businessType: "food_lab" }); }}>
            ← Back to Projects
          </button>
          <form onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setBusy(true);
            try {
              const { invoke } = await import("@tauri-apps/api/core");
              const projectId = await invoke<string>("create_project", { 
                name: form.name, 
                lastName: form.lastName, 
                businessName: form.businessName, 
                businessType: businessTypeSearch,
                modules: selectedModules
              });
              setCreatedProjectId(projectId);
              setShowPayment(true); // Go straight to payment
            } catch (e) {
              setError(String(e));
            } finally {
              setBusy(false);
            }
          }} style={{ ...card, display: "flex", flexDirection: "column", gap: 12, maxWidth: 480 }}>
            <h3 style={{ margin: 0, fontSize: 18 }}>Project Details</h3>
            <input style={input} placeholder="Project Name" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
            <input style={input} placeholder="Admin Last Name" value={form.lastName} onChange={e => setForm({...form, lastName: e.target.value})} required />
            <input style={input} placeholder="Business Name" value={form.businessName} onChange={e => setForm({...form, businessName: e.target.value})} required />
            
            <div>
              <input style={input} placeholder="Type business type (e.g., food_lab, medical)..." value={businessTypeSearch} onChange={e => { setBusinessTypeSearch(e.target.value); setSelectedModules([]); }} required />
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>
                {canSelectModules ? `Found ${availableModules.length} module(s)` : "Type at least 2 characters to see modules"}
              </div>
            </div>

            {canSelectModules && (
              <div style={{ border: "1px solid #e2e8f0", borderRadius: 8, padding: 12, background: "#f8fafc" }}>
                <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: "#0f172a" }}>Select Modules:</div>
                {availableModules.length === 0 ? (
                  <div style={{ fontSize: 13, color: "#64748b", fontStyle: "italic" }}>No modules available.</div>
                ) : (
                  availableModules.map(mod => (
                    <label key={mod.id} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 14, marginBottom: 6 }}>
                      <input type="checkbox" checked={selectedModules.includes(mod.id)} onChange={(e) => {
                        if (e.target.checked) setSelectedModules([...selectedModules, mod.id]);
                        else setSelectedModules(selectedModules.filter(m => m !== mod.id));
                      }} style={{ accentColor: "#0f62fe" }} />
                      <span>{mod.name} <span style={{ color: "#64748b", fontSize: 12 }}>(v{mod.version})</span></span>
                    </label>
                  ))
                )}
              </div>
            )}
            <button style={{ ...btn, opacity: (canSelectModules && selectedModules.length > 0) ? 1 : 0.5 }} disabled={busy || !canSelectModules || selectedModules.length === 0}>Create Encrypted Project</button>
            {error && <div style={{ fontSize: 13, color: "#b91c1c", textAlign: "center" }}>{error}</div>}
          </form>
        </>
      ));
    }

    // STATE 3: Project List (Default view when logged in, no project open)
    if (!status.open_project_id) {
      return shell("Your Projects", "select a project to open or create a new one", (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 600 }}>
          {rows.length === 0 ? (
            <div style={{ ...card, textAlign: "center", color: "#64748b", padding: 32 }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>📂</div>
              <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>No projects yet</div>
              <div style={{ fontSize: 14 }}>Create your first encrypted workspace below.</div>
            </div>
          ) : (
            rows.map((row) => (
              <div key={row.project_id} style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16 }}>{row.name}</div>
                  <div style={{ fontSize: 12, color: "#64748b" }}>ID: {row.project_id}</div>
                </div>
                <button 
                  style={{ ...btn, background: "#059669" }}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const { invoke } = await import("@tauri-apps/api/core");
                      await invoke("open_project", { projectId: row.project_id }); // <-- FIXED: camelCase
                      await refresh();
                    } catch (e) {
                      setError(String(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Open Project
                </button>
              </div>
            ))
          )}
          
          <div style={{ marginTop: 16, borderTop: "1px solid #e2e8f0", paddingTop: 16, display: "flex", gap: 8 }}>
            <button style={{ ...btn, flex: 1 }} onClick={() => setActiveTab("create")}>+ Create New Project</button>
            <button style={{ ...btn, background: "#64748b", flex: 1 }} disabled>🔗 Join Project (Soon)</button>
          </div>
        </div>
      ));
    }

    // STATE 4: Main Dashboard (Project is successfully opened)
    return shell(summary?.name ?? "Project", summary?.business_name ?? "", (
      <>
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", borderBottom: "2px solid #e2e8f0", paddingBottom: 8 }}>
          <button style={{ ...btn, background: currentPage === "dashboard" ? "#0f62fe" : "transparent", color: currentPage === "dashboard" ? "#fff" : "#64748b", borderBottom: currentPage === "dashboard" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("dashboard")}>Dashboard</button>
          <button style={{ ...btn, background: currentPage === "companies" ? "#0f62fe" : "transparent", color: currentPage === "companies" ? "#fff" : "#64748b", borderBottom: currentPage === "companies" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("companies")}>Companies</button>
          <button style={{ ...btn, background: currentPage === "categories" ? "#0f62fe" : "transparent", color: currentPage === "categories" ? "#fff" : "#64748b", borderBottom: currentPage === "categories" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("categories")}>Categories</button>
          <button style={{ ...btn, background: currentPage === "parameters" ? "#0f62fe" : "transparent", color: currentPage === "parameters" ? "#fff" : "#64748b", borderBottom: currentPage === "parameters" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("parameters")}>Parameters</button>
          <button style={{ ...btn, background: currentPage === "standards" ? "#0f62fe" : "transparent", color: currentPage === "standards" ? "#fff" : "#64748b", borderBottom: currentPage === "standards" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("standards")}>Standards</button>
          <button style={{ ...btn, background: currentPage === "samples" ? "#0f62fe" : "transparent", color: currentPage === "samples" ? "#fff" : "#64748b", borderBottom: currentPage === "samples" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("samples")}>Samples</button>
          <button style={{ ...btn, background: currentPage === "lab_settings" ? "#0f62fe" : "transparent", color: currentPage === "lab_settings" ? "#fff" : "#64748b", borderBottom: currentPage === "lab_settings" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("lab_settings")}>Lab Settings</button>
          <button style={{ ...btn, background: currentPage === "reports" ? "#0f62fe" : "transparent", color: currentPage === "reports" ? "#fff" : "#64748b", borderBottom: currentPage === "reports" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("reports")}>Reports</button>
          <button style={{ ...btn, background: currentPage === "qa_dashboard" ? "#0f62fe" : "transparent", color: currentPage === "qa_dashboard" ? "#fff" : "#64748b", borderBottom: currentPage === "qa_dashboard" ? "2px solid #0f62fe" : "none" }} onClick={() => setCurrentPage("qa_dashboard")}>QA Dashboard</button>
          
          <div style={{ flex: 1 }}></div>
          <button style={{ ...btn, background: "#ef4444", fontSize: 12, padding: "6px 12px" }} onClick={async () => {
            const { invoke } = await import("@tauri-apps/api/core");
            await invoke("logout"); // Or close_project if you have one
            await refresh();
          }}>Close Project</button>
        </div>

        {currentPage === "dashboard" && <Dashboard />}
        {currentPage === "companies" && <Companies />}
        {currentPage === "categories" && <Categories />}
        {currentPage === "parameters" && <Parameters />}
        {currentPage === "standards" && <Standards />}
        {currentPage === "samples" && <Samples onViewSample={(id) => { setSelectedSampleId(id); setCurrentPage("sample_detail"); }} />}
        {currentPage === "sample_detail" && selectedSampleId && <SampleDetail sampleId={selectedSampleId} onBack={() => setCurrentPage("samples")} />}
        {currentPage === "lab_settings" && <LabSettings />}
        {currentPage === "reports" && <Reports />}
        {currentPage === "qa_dashboard" && <QADashboard />}
      </>
    ));
  }}