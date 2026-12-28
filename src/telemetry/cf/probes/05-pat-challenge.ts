import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

const WORKER_PAT_CODE = `
var url = payload.url;
var t0 = Date.now();
(async function () {
  try {
    var r = await fetch(url, { cache: "no-cache", redirect: "follow" });
    var elapsedMs = Date.now() - t0;
    var receipt = r.headers.get("x-revlab-request-receipt");
    var wwwAuth = r.headers.get("www-authenticate");
    var body = await r.text();
    reply({
      error: null,
      httpStatus: r.status,
      ok: r.ok,
      statusCode: r.ok ? body.slice(0, 2048) : "non_ok_" + r.status,
      elapsedMs: elapsedMs,
      wwwAuthenticate: wwwAuth,
      receipt: receipt
    });
  } catch (err) {
    reply({
      error: String(err),
      httpStatus: null,
      ok: false,
      statusCode: "fetch_rejected",
      elapsedMs: Date.now() - t0,
      wwwAuthenticate: null,
      receipt: null
    });
  }
})();
`;

export const probe: ProbeDefinition = {
    id: "cf:#05",
    code: "#05",
    vendor: "cf",
    category: "network-tokens",
    title: "Private Access Token (/pat) 401 质询回执",
    summary: "在 Worker 内请求 PAT 挑战端点，服务端返回 401 + WWW-Authenticate: PrivateToken + 回执响应头，采集客户端耗时与回执",
    mode: "async-pool",
    fidelity: "protocol-sim",
    fidelityNote: "站点无法接入 Apple/Google 私密签发器，Worker 模拟返回相同 HTTP 401 + WWW-Authenticate: PrivateToken + 回执头，100% 复现 Chrome 降级路径",
    sourceRef: "inner-fo-2 · tag=27 · 6 字段",
    timeoutMs: 3000,
    async collect(ctx) {
      const ts = String(Date.now());
      const hex64 = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
        b.toString(16).padStart(2, "0")
      ).join("");
      const url = new URL(
        `${ctx.apiBase}/pat?sid=${encodeURIComponent(ctx.sessionId)}&ts=${ts}&tok=${hex64}`,
        window.location.origin
      ).href;
      const res = await runInSharedEvalWorker<Record<string, unknown>>(
        WORKER_PAT_CODE,
        { url },
        2500
      );
      return {
        ...res,
        isSecureContext: window.isSecureContext,
        challengeHex64: hex64,
        challengeTimestamp: ts,
      };
    },
    formatPreview(data) {
      const d = data as { httpStatus?: number; elapsedMs?: number; receipt?: string | null };
      return `HTTP ${d.httpStatus ?? "-"} · ${d.elapsedMs ?? "-"}ms · receipt=${d.receipt ? `${d.receipt.length}B` : "null"}`;
    },
  };
