import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

const WORKER_CORS_TOKEN_CODE = `
var url = payload.url;
(async function () {
  try {
    if (typeof fetch !== "function") {
      reply({ status: "fetch_unavailable", httpStatus: null, token: null });
      return;
    }
    var r = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store"
    });
    if (r.status !== 204) {
      reply({ status: "http_error:" + r.status, httpStatus: r.status, token: null });
      return;
    }
    var token = r.headers.get("x-revlab-token");
    if (!token) {
      reply({ status: "no_token", httpStatus: r.status, token: null });
      return;
    }
    reply({ status: "ok", httpStatus: r.status, token: token });
  } catch (err) {
    reply({ status: "fetch_threw", httpStatus: null, token: null, error: String(err) });
  }
})();
`;

export const probe: ProbeDefinition = {
    id: "cf:#04",
    code: "#04",
    vendor: "cf",
    category: "network-tokens",
    title: "Worker CORS fetch 204 响应头回执",
    summary: "在 Web Worker 内以 mode:cors / credentials:omit 请求服务端 204 端点，验证 CORS 暴露头解析与真实网络栈",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "指向本站 Worker /api/cf-telemetry/cors-token（返回 204 + Access-Control-Expose-Headers: x-revlab-token），完全复现客户端采集链路",
    sourceRef: "inner-fo-2 · tag=50 · 2 字段",
    timeoutMs: 3000,
    async collect(ctx) {
      const url = new URL(
        `${ctx.apiBase}/cors-token?sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      return runInSharedEvalWorker(WORKER_CORS_TOKEN_CODE, { url }, 2500);
    },
    formatPreview(data) {
      const d = data as { status?: string; httpStatus?: number | null; token?: string | null };
      return `${d.status} (HTTP ${d.httpStatus ?? "-"}, ${d.token ? `${d.token.length} B` : "0 B"})`;
    },
  };
