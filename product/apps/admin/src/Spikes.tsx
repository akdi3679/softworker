import { useState } from "react";
import type { CSSProperties } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";

const card: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10, padding: 16 };
const btn: CSSProperties = { padding: "8px 14px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: 600 };
const popper: CSSProperties = { background: "#fff", border: "1px solid #e2e8f0", borderRadius: 8, padding: 6, boxShadow: "0 8px 24px rgba(0,0,0,.12)", zIndex: 50 };
const item: CSSProperties = { padding: "6px 10px", borderRadius: 4, fontSize: 14, cursor: "pointer" };

type Msg = { spike: string; results?: Record<string, string>; note?: string };

export default function Spikes() {
  const [lines, setLines] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [styleCsp, setStyleCsp] = useState(false);

  const applyStyleCsp = () => {
    const meta = document.createElement("meta");
    meta.httpEquiv = "Content-Security-Policy";
    meta.content = "style-src 'self' 'unsafe-inline'; style-src-attr 'unsafe-inline'";
    document.head.appendChild(meta);
    setStyleCsp(true);
  };

  const run = (strict: boolean) => {
    setLines([]); setRunning(true);
    if (strict) {
      const meta = document.createElement("meta");
      meta.httpEquiv = "Content-Security-Policy";
      meta.content = "script-src 'none'";
      document.head.appendChild(meta);
    }
    const nonce = crypto.randomUUID().replace(/-/g, "");
    const html = `<!doctype html><html><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; style-src-attr 'unsafe-inline'; img-src data:; connect-src 'none'">
</head><body><div id="probe">x</div>
<script nonce="${nonce}">
(function(){
  var r = {};
  try { localStorage.setItem('x','1'); r.localStorage='ALLOWED (BAD)'; } catch(e){ r.localStorage='blocked (good)'; }
  try { void window.parent.document; r.parentDOM='ACCESSIBLE (BAD)'; } catch(e){ r.parentDOM='blocked (good)'; }
  try { var el=document.getElementById('probe'); el.style.transform='translateX(3px)';
        r.inlineStyle = getComputedStyle(el).transform!=='none' ? 'applied (good)' : 'NOT applied (BAD)'; }
  catch(e){ r.inlineStyle='threw (BAD)'; }
  fetch('https://example.com')
    .then(function(){ parent.postMessage({spike:'fetch',note:'ALLOWED (BAD)'},'*'); })
    .catch(function(){ parent.postMessage({spike:'fetch',note:'blocked (good)'},'*'); });
  parent.postMessage({spike:'nonce',results:r},'*');
})();
</script>
<script>parent.postMessage({spike:'rogue'},'*');</script>
</body></html>`;

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.cssText = "width:1px;height:1px;border:0";
    const got: Record<string, Msg> = {};
    const onMsg = (e: MessageEvent) => {
      if (e.source !== iframe.contentWindow) return;
      const d = e.data as Msg;
      if (d && d.spike) got[d.spike] = d;
    };
    window.addEventListener("message", onMsg);
    iframe.srcdoc = html;
    document.body.appendChild(iframe);

    window.setTimeout(() => {
      window.removeEventListener("message", onMsg);
      iframe.remove();
      const out: string[] = [`MODE: ${strict ? "STRICT parent (script-src 'none')" : "relaxed parent (no CSP)"}`];
      if (got.nonce) {
        const r = got.nonce.results ?? {};
        out.push("nonce script: EXECUTED");
        out.push(`localStorage: ${r.localStorage ?? "?"}`);
        out.push(`parent DOM: ${r.parentDOM ?? "?"}`);
        out.push(`inline style attr: ${r.inlineStyle ?? "?"}`);
      } else out.push("nonce script: BLOCKED");
      out.push(`fetch: ${got.fetch?.note ?? "no report"}`);
      out.push(got.rogue ? "rogue script: EXECUTED (BAD — child CSP not enforced)" : "rogue script: blocked (good)");
      out.push(strict
        ? (got.nonce ? "VERDICT: srcdoc VIABLE under strict parent" : "VERDICT: CSP inherited → CUSTOM-PROTOCOL fallback (ADR-011 §3.2)")
        : "baseline only — now run STRICT");
      if (strict) out.push("⚠ Reload the app after this test (meta CSP persists).");
      setLines(out); setRunning(false);
    }, 2500);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={card}>
        <h3 style={{ margin: "0 0 8px" }}>Spike D — Radix under the production style CSP</h3>
        <p style={{ fontSize: 13, color: "#64748b", margin: "0 0 10px" }}>
          1. Click the button. 2. Open each widget. 3. Confirm it renders <em>and positions next to its trigger</em>.
        </p>
        <button style={btn} onClick={applyStyleCsp} disabled={styleCsp}>
          {styleCsp ? "✔ style CSP active — test the widgets" : "Apply style-src CSP"}
        </button>
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger style={btn}>Dropdown ▾</DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content style={popper} sideOffset={4}>
                <DropdownMenu.Item style={item}>Item one</DropdownMenu.Item>
                <DropdownMenu.Item style={item}>Item two</DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          <Dialog.Root>
            <Dialog.Trigger style={btn}>Dialog</Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.4)", zIndex: 40 }} />
              <Dialog.Content style={{ position: "fixed", top: "50%", left: "50%", transform: "translate(-50%,-50%)", background: "#fff", borderRadius: 10, padding: 20, zIndex: 50 }}>
                <Dialog.Title>Radix dialog</Dialog.Title>
                <p style={{ fontSize: 14 }}>Centred and styled correctly?</p>
                <Dialog.Close style={btn}>Close</Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Tooltip.Provider>
            <Tooltip.Root>
              <Tooltip.Trigger style={btn}>Hover me</Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content style={popper} sideOffset={4}>
                  Tooltip works<Tooltip.Arrow style={{ fill: "#fff" }} />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Provider>
        </div>
      </div>

      <div style={card}>
        <h3 style={{ margin: "0 0 8px" }}>Spike C — srcdoc CSP inheritance (WebView2)</h3>
        <div style={{ display: "flex", gap: 12 }}>
          <button style={btn} disabled={running} onClick={() => run(false)}>Run relaxed</button>
          <button style={{ ...btn, background: "#0f172a", color: "#fff" }} disabled={running} onClick={() => run(true)}>Run STRICT (reload after)</button>
        </div>
        {lines.length > 0 && (
          <pre style={{ marginTop: 12, fontSize: 12, background: "#f8fafc", padding: 12, borderRadius: 8, whiteSpace: "pre-wrap" }}>{lines.join("\n")}</pre>
        )}
      </div>
    </div>
  );
}