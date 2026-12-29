import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { v7 as uuidv7 } from "uuid";
import { BridgeRequestSchema, BridgeResponse } from "../lib/bridgeSchemas";

interface ModuleHostBridgeProps {
  moduleId: string;
  sessionToken: string;
  bootHtml: string; // The verified, nonce-injected HTML from the bundle
}

export default function ModuleHostBridge({ moduleId, sessionToken, bootHtml }: ModuleHostBridgeProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      // 1. Identity Check: Must be from our specific iframe
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) {
        return;
      }

      // 2. Schema Validation
      const parsed = BridgeRequestSchema.safeParse(event.data);
      if (!parsed.success) {
        console.error("[Host Bridge] Schema validation failed:", parsed.error);
        sendResponse(event, parsed.data?.id || "unknown", false, "Invalid request schema");
        return;
      }

      const req = parsed.data;

      // 3. Session Validation
      if (req.session !== sessionToken) {
        console.error("[Host Bridge] Invalid session token");
        sendResponse(event, req.id, false, "Invalid session");
        return;
      }

      // 4. Method Allow-list Check (simplified for v1)
      if (!req.method.startsWith("query.") && !req.method.startsWith("command.") && !req.method.startsWith("host.")) {
        sendResponse(event, req.id, false, "Method not allowed");
        return;
      }

      try {
        // 5. Execute via Tauri Invoke
        // We prefix with 'bridge_' to route through our secure Rust handler
        const result = await invoke("bridge_dispatch", {
          moduleId,
          method: req.method,
          payload: req.payload,
        });

        sendResponse(event, req.id, true, result);
      } catch (error) {
        sendResponse(event, req.id, false, String(error));
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [moduleId, sessionToken]);

  const sendResponse = (event: MessageEvent, id: string, ok: boolean, data: unknown) => {
    const response: BridgeResponse = {
      v: 1,
      kind: "response",
      id,
      ok,
      result: ok ? data : undefined,
      error: ok ? undefined : String(data),
    };
    
    // Safely respond to the specific iframe
    if (event.source) {
      (event.source as Window).postMessage(response, "*");
    }
  };

  return (
    <iframe
      ref={iframeRef}
      title={`Module: ${moduleId}`}
      sandbox="allow-scripts" // NO allow-same-origin, NO allow-forms, etc.
      style={{ width: "100%", height: "100vh", border: "none" }}
      srcDoc={bootHtml}
    />
  );
}