import type { ProbeDefinition, ProbeRunResult } from "../../core/types";
import { CF_INNER_FO2_ORDER, CF_WIRE_ADAPTERS } from "./adapters";
import type { CfWireBundle, CfWireProbeEntry } from "./types";

/**
 * Enriches raw CF ProbeDefinitions with wireTag & formatWire from CF_WIRE_ADAPTERS.
 */
export function attachCfWireAdapters(
  probes: ProbeDefinition[]
): ProbeDefinition[] {
  return probes.map((probe) => {
    const adapter = CF_WIRE_ADAPTERS[probe.id];
    if (!adapter) return probe;
    return {
      ...probe,
      wireTag: adapter.tag,
      formatWire: (data) => adapter.format(data),
    };
  });
}

function toWireEntry(
  probe: ProbeDefinition,
  res: ProbeRunResult | undefined
): CfWireProbeEntry {
  const adapter = CF_WIRE_ADAPTERS[probe.id];
  const wireData =
    res?.status === "ok"
      ? res.wireData ?? (adapter && res.data !== null ? adapter.format(res.data) : null)
      : null;

  return {
    index: adapter?.wireIndex ?? null,
    code: probe.code,
    probeId: probe.id,
    tag: adapter?.tag ?? probe.wireTag ?? -1,
    category: probe.category,
    name: probe.title,
    status: res?.status ?? "idle",
    durationMs: res?.durationMs ?? 0,
    data: wireData,
    ...(res?.error ? { error: res.error } : {}),
  };
}

/**
 * Assembles collected probe results into a single CF Wire-isomorphic JSON bundle
 * matching captured req-10-22694.json (inner-fo-2, 39 probes in exact order #01..#39),
 * req-11-22696.json (#40), req-11-17-probes.json (M#05/M#22), and req-12-22697.json (OUTER).
 */
export function buildCfWireBundle(
  probes: ProbeDefinition[],
  resultsById: Record<string, ProbeRunResult>,
  sessionId: string
): CfWireBundle {
  const byId = new Map(probes.map((p) => [p.id, p]));

  const innerFo2Probes: CfWireProbeEntry[] = [];
  for (const id of CF_INNER_FO2_ORDER) {
    const probe = byId.get(id);
    if (!probe) continue;
    innerFo2Probes.push(toWireEntry(probe, resultsById[id]));
  }

  const probe40 = byId.get("cf:#40");
  const innerFo3Extra = probe40 ? toWireEntry(probe40, resultsById["cf:#40"]) : null;

  const dynamicNetworkExtra: CfWireProbeEntry[] = [];
  for (const dynId of ["cf:M#05", "cf:M#22"]) {
    const probe = byId.get(dynId);
    if (probe) {
      dynamicNetworkExtra.push(toWireEntry(probe, resultsById[dynId]));
    }
  }

  const outerProbe = byId.get("cf:OUTER");
  const outerFo2 = outerProbe ? toWireEntry(outerProbe, resultsById["cf:OUTER"]) : null;

  return {
    schema: "cf-wire-parity/v1",
    vendor: "cf",
    sessionId,
    generatedAt: new Date().toISOString(),
    innerFo2: {
      role: "inner-fo-req-2-probes",
      expectedCount: CF_INNER_FO2_ORDER.length,
      collectedCount: innerFo2Probes.filter((p) => p.status === "ok").length,
      probes: innerFo2Probes,
    },
    innerFo3Extra,
    dynamicNetworkExtra,
    outerFo2,
  };
}
