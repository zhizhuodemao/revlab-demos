export async function sha256Hex(input: string | Uint8Array): Promise<string> {
  const data =
    typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const buf = await crypto.subtle.digest("SHA-256", data.buffer as ArrayBuffer);
    return bytesToHex(new Uint8Array(buf));
  }
  return sha256HexPureJs(data);
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

/** Pure-JS SHA-256 fallback (for non-secure contexts without crypto.subtle). */
export function sha256HexPureJs(message: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c,
    0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = message.length * 8;
  const padLen = ((message.length + 9 + 63) & ~63);
  const padded = new Uint8Array(padLen);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(padLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < padLen; offset += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^
        ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^
        (W[i - 15] >>> 3);
      const s1 =
        ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^
        ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^
        (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  let hex = "";
  for (let i = 0; i < 8; i++) hex += H[i].toString(16).padStart(8, "0");
  return hex;
}

export function float64ToUint32Pair(val: number): [number, number] {
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setFloat64(0, val, false);
  return [dv.getUint32(0, false), dv.getUint32(4, false)];
}

export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage = "timeout"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);
    promise.then(
      (v) => {
        window.clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/** Shared multiplexed eval-Worker matching CF inner-req06 env[91]._ae9fb7... (fn_6634). */
const SHARED_EVAL_WORKER_BOOTSTRAP = `
var __tp = null;
if (self.trustedTypes && typeof self.trustedTypes.createPolicy === "function") {
  try {
    __tp = self.trustedTypes.createPolicy("revlab-cf-eval", {
      createScript: function (s) { return s; }
    });
  } catch (_e) {}
}
self.onmessage = function (ev) {
  if (!ev.isTrusted || ev.origin !== "" || ev.source !== null) return;
  var msg = ev.data;
  if (!msg || typeof msg.id !== "number" || typeof msg.code !== "string") return;
  var id = msg.id;
  var responded = false;
  var reply = function (data) {
    if (responded) return;
    responded = true;
    self.postMessage({ __id: id, ok: true, data: data });
  };
  try {
    var src = __tp ? __tp.createScript(msg.code) : msg.code;
    var fn = new Function("reply", "payload", src);
    var maybePromise = fn(reply, msg.payload);
    if (maybePromise && typeof maybePromise.catch === "function") {
      maybePromise.catch(function (err) {
        if (responded) return;
        responded = true;
        self.postMessage({ __id: id, ok: false, error: String(err) });
      });
    }
  } catch (err) {
    if (!responded) {
      responded = true;
      self.postMessage({ __id: id, ok: false, error: String(err) });
    }
  }
};
`;

let sharedEvalWorker: Worker | null = null;
let sharedEvalWorkerUrl: string | null = null;
let sharedEvalReqSeq = 1;
const sharedEvalPending = new Map<
  number,
  { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: number }
>();

function getOrCreateSharedEvalWorker(): Worker {
  if (sharedEvalWorker) return sharedEvalWorker;
  if (typeof Worker === "undefined") {
    throw new Error("worker_unavailable");
  }
  const blob = new Blob([SHARED_EVAL_WORKER_BOOTSTRAP], {
    type: "application/javascript",
  });
  sharedEvalWorkerUrl = URL.createObjectURL(blob);
  const worker = new Worker(sharedEvalWorkerUrl);
  worker.onmessage = (
    ev: MessageEvent<{ __id?: number; ok?: boolean; data?: unknown; error?: string }>
  ) => {
    const id = ev.data?.__id;
    if (typeof id !== "number") return;
    const entry = sharedEvalPending.get(id);
    if (!entry) return;
    sharedEvalPending.delete(id);
    window.clearTimeout(entry.timer);
    if (ev.data.ok) entry.resolve(ev.data.data);
    else entry.reject(new Error(ev.data.error || "shared_worker_error"));
  };
  worker.onerror = (ev) => {
    const err = new Error(ev.message || "shared_worker_fatal");
    for (const [id, entry] of sharedEvalPending.entries()) {
      sharedEvalPending.delete(id);
      window.clearTimeout(entry.timer);
      entry.reject(err);
    }
    try {
      worker.terminate();
    } catch {
      // ignore
    }
    if (sharedEvalWorkerUrl) {
      URL.revokeObjectURL(sharedEvalWorkerUrl);
      sharedEvalWorkerUrl = null;
    }
    sharedEvalWorker = null;
  };
  sharedEvalWorker = worker;
  return worker;
}

/** Run a script inside the shared multiplexed eval-Worker (used by #02/#04/#05/#32/M#05). */
export function runInSharedEvalWorker<T = unknown>(
  codeBody: string,
  payload?: unknown,
  timeoutMs = 5000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let worker: Worker;
    try {
      worker = getOrCreateSharedEvalWorker();
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
      return;
    }
    const id = sharedEvalReqSeq++;
    const timer = window.setTimeout(() => {
      if (sharedEvalPending.has(id)) {
        sharedEvalPending.delete(id);
        reject(new Error("worker_timeout"));
      }
    }, timeoutMs);
    sharedEvalPending.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
      timer,
    });
    try {
      worker.postMessage({ id, code: codeBody, payload: payload ?? null });
    } catch (err) {
      sharedEvalPending.delete(id);
      window.clearTimeout(timer);
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

/** Run an isolated inline script in an ephemeral Web Worker with automatic cleanup. */
export function runInWorker<T = unknown>(
  scriptBody: string,
  payload?: unknown,
  timeoutMs = 5000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (typeof Worker === "undefined") {
      reject(new Error("worker_unavailable"));
      return;
    }
    const blob = new Blob([scriptBody], { type: "application/javascript" });
    const url = URL.createObjectURL(blob);
    let worker: Worker | null = null;
    let settled = false;

    const cleanup = () => {
      if (worker) {
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        worker = null;
      }
      URL.revokeObjectURL(url);
    };

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error("worker_timeout"));
      }
    }, timeoutMs);

    try {
      worker = new Worker(url);
      worker.onmessage = (ev) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          cleanup();
          resolve(ev.data as T);
        }
      };
      worker.onerror = (ev) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          cleanup();
          reject(new Error(ev.message || "worker_error"));
        }
      };
      worker.postMessage(payload ?? null);
    } catch (err) {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        reject(err);
      }
    }
  });
}

export function createHiddenIframe(): HTMLIFrameElement {
  const iframe = document.createElement("iframe");
  iframe.style.display = "none";
  iframe.tabIndex = -1;
  iframe.setAttribute("aria-hidden", "true");
  document.body.appendChild(iframe);
  return iframe;
}

export function safeErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || String(err);
  return String(err);
}

export function djb2Hash(str: string): number {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  }
  return h;
}
