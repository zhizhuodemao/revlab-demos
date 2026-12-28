import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

const WORKER_PERF_RESOLUTION_CODE = `
try {
  // Exact fn_63753 loop in shared eval-Worker: track min (a) and 2nd-min (b) across 5,000 consecutive performance.now() pairs
  for (var a = 1, b = 1, c, d = 0; 5e3 > d; d++) {
    var e = performance.now(), f = performance.now();
    e < f && (c = f - e, c > a && c < b ? b = c : c < a && (b = a, a = c));
  }
  reply({ minStepMs: String(a), secondMinStepMs: String(b) });
} catch (err) {
  reply({ minStepMs: "error:" + String(err) });
}
`;

export const probe: ProbeDefinition = {
    id: "cf:#32",
    code: "#32",
    vendor: "cf",
    category: "browser-timing",
    title: "Web Worker performance.now() 时钟最小步进分辨率",
    summary: "在 Worker 内连续 5,000 次紧邻读取 performance.now()，取最小正差值探测浏览器时钟粗化粒度（Chrome 通常 ≈ 5 µs）",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=53 · 1 字段",
    timeoutMs: 3000,
    async collect() {
      const res = await runInSharedEvalWorker<{ minStepMs: string; secondMinStepMs?: string }>(
        WORKER_PERF_RESOLUTION_CODE,
        null,
        2500
      );
      const num = Number(res.minStepMs);
      return {
        minStepMs: res.minStepMs,
        approxMicroseconds: Number.isFinite(num) ? Math.round(num * 10000) / 10 : null,
      };
    },
    formatPreview(data) {
      const d = data as { approxMicroseconds?: number | null; minStepMs?: string };
      return d.approxMicroseconds !== null
        ? `minStep ≈ ${d.approxMicroseconds} µs (${d.minStepMs} ms)`
        : String(d.minStepMs);
    },
  };
