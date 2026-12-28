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
      error: msg,
    };
  }
}

export async function runProbes(
  probes: ProbeDefinition[],
  ctx: ProbeExecutionContext,
  onProbeStart?: (probe: ProbeDefinition) => void,
  onProbeFinish?: (result: ProbeRunResult) => void
): Promise<ProbeRunResult[]> {
  const results: ProbeRunResult[] = [];
  for (const probe of probes) {
    if (ctx.signal?.aborted) break;
    onProbeStart?.(probe);
    const res = await runProbe(probe, ctx);
    results.push(res);
    onProbeFinish?.(res);
  }
  return results;
}
