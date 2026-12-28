export interface CfWireAdapter {
  /** Original CF Wire tag number (e.g. 30 for #01, 184 for #02) */
  tag: number;
  /** Packet group this probe belongs to in the captured CF 5s flow */
  packetRole: "inner-fo-2" | "inner-fo-3" | "dynamic-network" | "outer-fo-2";
  /** 0-based index inside inner-fo-2 (0..38) or inner-fo-3 (39), null for extra probes */
  wireIndex: number | null;
  /** Exact top-level numeric slot count observed in captured CF wire JSON (excluding __tag) */
  expectedSlots: string[];
  /** Converts semantic collector data into CF Wire `{ "0": ..., "__tag": tag }` shape */
  format: (data: unknown) => Record<string, unknown>;
}

export interface CfWireProbeEntry {
  index: number | null;
  code: string;
  probeId: string;
  tag: number;
  category: string;
  name: string;
  status: string;
  durationMs: number;
  data: Record<string, unknown> | null;
  error?: string;
}

export interface CfWireBundle {
  schema: "cf-wire-parity/v1";
  vendor: "cf";
  sessionId: string;
  generatedAt: string;
  innerFo2: {
    role: "inner-fo-req-2-probes";
    expectedCount: number;
    collectedCount: number;
    probes: CfWireProbeEntry[];
  };
  innerFo3Extra: CfWireProbeEntry | null;
  dynamicNetworkExtra: CfWireProbeEntry[];
  outerFo2: CfWireProbeEntry | null;
}
