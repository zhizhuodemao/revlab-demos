import type {
  ProbeDefinition,
  ProbeExecutionContext,
  ProbeRunResult,
} from "./types";
import { safeErrorMessage, withTimeout } from "./utils";

function defaultPreview(data: unknown): string {
  if (data === null || data === undefined) return String(data);
  if (typeof data === "string") {
    return data.length > 72 ? `${data.slice(0, 72)}…` : data;
  }
  if (typeof data === "number" || typeof data === "boolean") return String(data);
  if (Array.isArray(data)) return `Array(${data.length})`;
  if (typeof data === "object") {
    const keys = Object.keys(data as Record<string, unknown>);
    return `Object(${keys.length} 键)`;
  }
  return String(data);
}

export async function runProbe(
  probe: ProbeDefinition,
  ctx: ProbeExecutionContext
): Promise<ProbeRunResult> {
  const startedAt = new Date().toISOString();
  const t0 = performance.now();
  const timeoutMs = probe.timeoutMs ?? 6000;

  try {
    const rawPromise = Promise.resolve().then(() => probe.collect(ctx));
    const data = await withTimeout(rawPromise, timeoutMs, `timeout:${timeoutMs}ms`);
    const durationMs = Math.round((performance.now() - t0) * 100) / 100;
    const preview = probe.formatPreview
      ? probe.formatPreview(data)
      : defaultPreview(data);
    const wireData = probe.formatWire ? probe.formatWire(data) : null;

    return {
      probeId: probe.id,
      code: probe.code,
      vendor: probe.vendor,
      category: probe.category,
      title: probe.title,
      status: "ok",
      durationMs,
      startedAt,
      finishedAt: new Date().toISOString(),
      preview,
      data,
      ...(probe.wireTag !== undefined ? { wireTag: probe.wireTag } : {}),
      ...(wireData !== null ? { wireData } : {}),
    };
  } catch (err) {
    const durationMs = Math.round((performance.now() - t0) * 100) / 100;
    const msg = safeErrorMessage(err);
    const isTimeout = msg.startsWith("timeout:");
    return {
      probeId: probe.id,
      code: probe.code,
      vendor: probe.vendor,
      category: probe.category,
      title: probe.title,
      status: isTimeout ? "timeout" : "error",
      durationMs,
      startedAt,
      finishedAt: new Date().toISOString(),
      preview: isTimeout ? `超时 (${timeoutMs} ms)` : `异常: ${msg.slice(0, 60)}`,
      data: null,
      ...(probe.wireTag !== undefined ? { wireTag: probe.wireTag } : {}),
      wireData: null,
      error: msg,
    };
  }
}

/**
 * Exact CF 3-track probe scheduler (01-dispatch-and-envelope.md):
 *  - async-pool: kicked off concurrently into env[98]-style promise pool
 *  - async-serial: chained sequentially in declaration order
 *  - sync / noop / interactive: executed on the main pass
 * Returned array preserves the exact input probes[] ordering.
 */
export async function runProbes(
  probes: ProbeDefinition[],
  ctx: ProbeExecutionContext,
  onProbeStart?: (probe: ProbeDefinition) => void,
  onProbeFinish?: (result: ProbeRunResult) => void
): Promise<ProbeRunResult[]> {
  const orderedResults = new Array<ProbeRunResult>(probes.length);
  const poolTasks: Array<Promise<void>> = [];
  const serialQueue: Array<{ idx: number; probe: ProbeDefinition }> = [];

  const execAt = async (idx: number, probe: ProbeDefinition) => {
    if (ctx.signal?.aborted) return;
    onProbeStart?.(probe);
    const res = await runProbe(probe, ctx);
    orderedResults[idx] = res;
    onProbeFinish?.(res);
  };

  for (let i = 0; i < probes.length; i++) {
    if (ctx.signal?.aborted) break;
    const probe = probes[i];
    if (probe.mode === "async-pool") {
      poolTasks.push(execAt(i, probe));
    } else if (probe.mode === "async-serial") {
      serialQueue.push({ idx: i, probe });
    } else {
      // sync / noop / interactive
      await execAt(i, probe);
    }
  }

  // Run async-serial chain concurrently alongside the already-in-flight async-pool
  const serialChain = (async () => {
    for (const item of serialQueue) {
      if (ctx.signal?.aborted) break;
      await execAt(item.idx, item.probe);
    }
  })();

  await Promise.all([serialChain, ...poolTasks]);
  return orderedResults.filter(Boolean);
}
