import type { ProbeDefinition } from "../../core/types";
import { runInWorker, safeErrorMessage } from "../../core/utils";

const WORKER_OPFS_SCRIPT = `
self.onmessage = async function () {
  try {
    if (!self.navigator || !self.navigator.storage || !self.navigator.storage.getDirectory) {
      self.postMessage({ supported: false, error: "getDirectory_unavailable", flushMs: null });
      return;
    }
    var root = await self.navigator.storage.getDirectory();
    var fileName = "_revlab_opfs_probe";
    var handle = await root.getFileHandle(fileName, { create: true });
    var flushMs = null;
    if (typeof handle.createSyncAccessHandle === "function") {
      var access = await handle.createSyncAccessHandle();
      try {
        access.write(new Uint8Array(1), { at: 0 });
        var t0 = performance.now();
        access.flush();
        flushMs = performance.now() - t0;
      } finally {
        access.close();
      }
    }
    self.postMessage({ supported: true, error: null, flushMs: flushMs });
  } catch (err) {
    self.postMessage({
      supported: true,
      error: String(err && err.message ? err.message : err).substring(0, 100),
      flushMs: null
    });
  }
};
`;

export const probe: ProbeDefinition = {
    id: "cf:#24",
    code: "#24",
    vendor: "cf",
    category: "device-locale",
    title: "Storage Quota + OPFS flush() 磁盘延迟（无痕检测）",
    summary: "同时测量 storage.estimate().quota 与 Worker 内 OPFS createSyncAccessHandle().flush() 落盘耗时，构成无痕模式双信号",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=105 · 5 字段",
    timeoutMs: 3000,
    async collect() {
      // Exact fn_558155: run storage.estimate() and OPFS flush() in parallel with 1,500ms barriers
      const runEstimate = async (): Promise<{ finished: boolean; quota: number | null }> => {
        if (!navigator.storage || typeof navigator.storage.estimate !== "function") {
          return { finished: false, quota: null };
        }
        try {
          const est = await Promise.race([
            navigator.storage.estimate(),
            new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
          ]);
          return {
            finished: true,
            quota: est && typeof est.quota === "number" ? est.quota : null,
          };
        } catch {
          return { finished: true, quota: null };
        }
      };

      const runOpfs = async (): Promise<{
        finished: boolean;
        error: string | null;
        flushMs: number | null;
      }> => {
        if (!navigator.storage || typeof navigator.storage.getDirectory !== "function") {
          return { finished: false, error: null, flushMs: null };
        }
        try {
          const res = await runInWorker<{
            supported: boolean;
            error: string | null;
            flushMs: number | null;
          }>(WORKER_OPFS_SCRIPT, null, 1500);
          return { finished: res.supported, error: res.error, flushMs: res.flushMs };
        } catch (err) {
          return { finished: true, error: safeErrorMessage(err), flushMs: null };
        }
      };

      const [estRes, opfsRes] = await Promise.all([runEstimate(), runOpfs()]);
      const estimateFinished = estRes.finished;
      const quota = estRes.quota;
      const opfsFinished = opfsRes.finished;
      const opfsError = opfsRes.error;
      const flushMs = opfsRes.flushMs;

      return {
        estimateFinished,
        quotaBytes: quota,
        quotaGB: quota !== null ? Math.round((quota / 1024 ** 3) * 100) / 100 : null,
        opfsFinished,
        opfsError,
        opfsFlushMs: flushMs,
      };
    },
    formatPreview(data) {
      const d = data as { quotaGB?: number | null; opfsFlushMs?: number | null };
      const q = d.quotaGB !== null && d.quotaGB !== undefined ? `${d.quotaGB} GB` : "N/A";
      const f =
        d.opfsFlushMs !== null && d.opfsFlushMs !== undefined
          ? `${d.opfsFlushMs.toFixed(2)} ms`
          : "N/A";
      return `quota=${q} · OPFS flush=${f}`;
    },
  };
