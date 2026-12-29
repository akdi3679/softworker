import { invoke } from "@tauri-apps/api/core";
import { v7 as uuidv7 } from "uuid";
import { BridgeRequestSchema, BridgeResponseSchema, CommandOpts, CommandOptsSchema } from "./bridgeSchemas";

export interface BlobHandle {
  id: string;
  sha256: string;
  bytes: number;
  mime: string;
}

export interface HostClient {
  query<T>(name: string, payload?: unknown): Promise<T>;
  command<T>(name: string, payload: unknown, opts: CommandOpts): Promise<T>;
  openBlob(handle: BlobHandle): Promise<void>;
  uploadBlob(file: File): Promise<BlobHandle>;
  ui: {
    toast(message: string): void;
    navigate(route: string): void;
    print(handle?: BlobHandle): Promise<void>;
    close(): void;
  };
  log(entry: unknown): void;
}

// ============================================================================
// 1. TAURI ADAPTER (Phases 3–6a, Development)
// Calls `invoke` directly. Used when module UI is bundled in the main app.
// ============================================================================
export const createTauriAdapter = (): HostClient => ({
  async query<T>(name: string, payload?: unknown): Promise<T> {
    return invoke<T>(`food_lab_${name}`, { payload });
  },

  async command<T>(name: string, payload: unknown, opts: CommandOpts): Promise<T> {
    // Validate opts strictly before sending
    CommandOptsSchema.parse(opts);
    return invoke<T>(`food_lab_${name}`, { 
      payload, 
      idempotencyKey: opts.idempotencyKey,
      expectedVersion: opts.expectedVersion 
    });
  },

  async openBlob(handle: BlobHandle): Promise<void> {
    await invoke("food_lab_open_blob", { reportId: handle.id }); // Host opens native viewer
  },

  async uploadBlob(file: File): Promise<BlobHandle> {
    // Simplified for v1: in production, this chunks via bridge. 
    // For Tauri dev, we pass the File object (Tauri handles conversion)
    const result = await invoke<BlobHandle>("food_lab_upload_blob_file", { file });
    return result;
  },

  ui: {
    toast: (message: string) => console.log("[UI Toast]", message),
    navigate: (route: string) => console.log("[UI Navigate]", route),
    print: async (handle?: BlobHandle) => console.log("[UI Print]", handle),
    close: () => console.log("[UI Close]"),
  },

  log: (entry: unknown) => console.log("[Module Log]", entry),
});

// ============================================================================
// 2. BRIDGE ADAPTER (Phase 6b, Production)
// Uses `postMessage` to communicate with the parent window (Host).
// Runs INSIDE the sandboxed iframe.
// ============================================================================
export const createBridgeAdapter = (sessionToken: string): HostClient => {
  const pendingRequests = new Map<string, { 
    resolve: (value: unknown) => void; 
    reject: (reason: unknown) => void;
    timeout: ReturnType<typeof setTimeout>;
  }>();

  // Listen for responses from the Host
  window.addEventListener("message", (event) => {
    // Security: Only accept messages from the parent window
    if (event.source !== window.parent) return;

    const parsed = BridgeResponseSchema.safeParse(event.data);
    if (!parsed.success) {
      console.warn("[Bridge] Invalid response schema:", event.data);
      return;
    }

    const response = parsed.data;
    const pending = pendingRequests.get(response.id);
    if (!pending) return;

    clearTimeout(pending.timeout);
    pendingRequests.delete(response.id);

    if (response.ok) {
      pending.resolve(response.result);
    } else {
      pending.reject(new Error(response.error || "Unknown bridge error"));
    }
  });

  const sendRequest = async <T>(method: string, payload?: unknown, opts?: CommandOpts): Promise<T> => {
    const id = uuidv7();
    
    const request: BridgeRequest = {
      v: 1,
      session: sessionToken,
      kind: "request",
      id,
      method,
      payload: opts ? { ...payload, ...opts } : payload,
    };

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        pendingRequests.delete(id);
        reject(new Error(`Bridge request timeout: ${method}`));
      }, 10000); // 10s timeout per ADR-011

      pendingRequests.set(id, { resolve: resolve as any, reject, timeout });
      window.parent.postMessage(request, "*"); // "*" is safe here because Host validates event.source
    });
  };

  return {
    async query<T>(name: string, payload?: unknown): Promise<T> {
      return sendRequest<T>(`query.${name}`, payload);
    },

    async command<T>(name: string, payload: unknown, opts: CommandOpts): Promise<T> {
      CommandOptsSchema.parse(opts); // Fail fast locally
      return sendRequest<T>(`command.${name}`, payload, opts);
    },

    async openBlob(handle: BlobHandle): Promise<void> {
      await sendRequest("host.blob.open", handle);
    },

    async uploadBlob(file: File): Promise<BlobHandle> {
      // ADR-011 §5.1: Stream in ≤256 KB chunks. 
      // For v1, we read the whole file and let the Host handle chunking/validation.
      const arrayBuffer = await file.arrayBuffer();
      return sendRequest<BlobHandle>("host.blob.upload", {
        name: file.name,
        mime: file.type,
        bytes: file.size,
        data: Array.from(new Uint8Array(arrayBuffer)), // Convert to JSON-serializable array
      });
    },

    ui: {
      toast: (message: string) => sendRequest("host.ui.toast", { message }),
      navigate: (route: string) => sendRequest("host.ui.navigate", { route }),
      print: (handle?: BlobHandle) => sendRequest("host.ui.print", { handle }),
      close: () => sendRequest("host.ui.close"),
    },

    log: (entry: unknown) => sendRequest("host.log", entry),
  };
};