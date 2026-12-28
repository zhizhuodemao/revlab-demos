import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

const WORKER_DUAL_CA_CODE = `
var urls = payload.urls;
var timeoutMs = payload.timeoutMs || 2000;
var results = [
  [null, "PENDING"],
  [null, "PENDING"]
];
var doneCount = 0;
var finished = false;
var finish = function () {
  if (finished) return;
  finished = true;
  for (var i = 0; i < 2; i++) {
    if (results[i][1] === "PENDING") results[i] = [null, "TIMEOUT"];
  }
  reply({ results: results });
};
var timer = setTimeout(finish, timeoutMs);
var order = Math.random() < 0.5 ? [0, 1] : [1, 0];
order.forEach(function (idx) {
  var t0 = Date.now();
  try {
    fetch(urls[idx], {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer"
    }).then(
      function (r) {
        if (finished) return;
        results[idx] = r.ok ? [Date.now() - t0, "OK"] : [null, "FETCH_ERROR"];
        doneCount++;
        if (doneCount === 2) { clearTimeout(timer); finish(); }
      },
      function () {
        if (finished) return;
        results[idx] = [null, "FETCH_ERROR"];
        doneCount++;
        if (doneCount === 2) { clearTimeout(timer); finish(); }
      }
    );
  } catch (_) {
    results[idx] = [null, "SYNC_ERROR"];
    doneCount++;
    if (doneCount === 2) { clearTimeout(timer); finish(); }
  }
});
`;

export const probe: ProbeDefinition = {
    id: "cf:M#05",
    code: "M#05",
    vendor: "cf",
    category: "network-tokens",
    title: "双端点并发 Worker fetch 连通性探测（ca2 / ca1）",
    summary: "随机顺序并发发起 2 路 Worker CORS fetch（2,000 ms 预算 + 5 态状态机：PENDING/OK/TIMEOUT/FETCH_ERROR/SYNC_ERROR）",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "单域名无法绑定两套不同根 CA 证书，此处通过本站 Worker /api/cf-telemetry/ca-probe?ep=ca2|ca1 复现随机序并发 fetch 与 5 态超时机",
    sourceRef: "inner-fo-2 (click-mcp) · tag=188 · 2×2 矩阵",
    timeoutMs: 3000,
    async collect(ctx) {
      const u0 = new URL(
        `${ctx.apiBase}/ca-probe?ep=ca2&sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      const u1 = new URL(
        `${ctx.apiBase}/ca-probe?ep=ca1&sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      const res = await runInSharedEvalWorker<{ results: Array<[number | null, string]> }>(
        WORKER_DUAL_CA_CODE,
        { urls: [u0, u1], timeoutMs: 2000 },
        2800
      );
      return {
        ca2: { elapsedMs: res.results[0][0], status: res.results[0][1] },
        ca1: { elapsedMs: res.results[1][0], status: res.results[1][1] },
        rawPairs: res.results,
      };
    },
    formatPreview(data) {
      const d = data as { ca2?: { status?: string; elapsedMs?: number | null }; ca1?: { status?: string; elapsedMs?: number | null } };
      return `ca2=${d.ca2?.status}(${d.ca2?.elapsedMs ?? "-"}ms) · ca1=${d.ca1?.status}(${d.ca1?.elapsedMs ?? "-"}ms)`;
    },
  };
