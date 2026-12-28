export type VendorTag = "cf";

export type ProbeCategoryId =
  | "device-locale"
  | "browser-timing"
  | "network-tokens"
  | "engine-antitamper"
  | "style-audio-fonts"
  | "dom-layout"
  | "graphics-media"
  | "runtime-matrices"
  | "interaction-envelope";

export type ExecutionMode =
  | "sync"
  | "async-serial"
  | "async-pool"
  | "noop"
  | "interactive";

export type FidelityLevel = "exact" | "worker-equiv" | "protocol-sim";

export type ProbeRunStatus = "idle" | "running" | "ok" | "error" | "timeout";

export interface CategoryMeta {
  id: ProbeCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ProbeExecutionContext {
  apiBase: string;
  sessionId: string;
  signal?: AbortSignal;
  interactivePayload?: unknown;
  outerCounters?: Record<string, number>;
  outerSelectors?: string[];
}

export interface ProbeDefinition<T = unknown> {
  /** Globally unique key, e.g. "cf:#01", "cf:M#22", "cf:OUTER" */
  id: string;
  /** Display code matching reverse-engineering catalog, e.g. "#01", "M#05", "OUTER" */
  code: string;
  /** Vendor source tag ("cf" for Cloudflare, extensible for future vendors) */
  vendor: VendorTag;
  /** Functional category */
  category: ProbeCategoryId;
  /** Human-readable probe name */
  title: string;
  /** Concise description of what this probe collects and its anti-bot intent */
  summary: string;
  /** Scheduling mode observed in original runtime */
  mode: ExecutionMode;
  /** Reproduction fidelity tier */
  fidelity: FidelityLevel;
  /** Optional note explaining Worker equivalence or protocol simulation boundary */
  fidelityNote?: string;
  /** Original packet/tag/field metadata reference */
  sourceRef: string;
  /** Original CF Wire tag number (when applicable) */
  wireTag?: number;
  /** Optional adapter mapping semantic probe output to exact wire slot layout */
  formatWire?: (data: T) => Record<string, unknown>;
  /** Per-probe timeout guard in ms (default 4000) */
  timeoutMs?: number;
  /** Whether probe expects user interaction (can also run synthetic preview) */
  interactive?: boolean;
  /** Pure modular collector function */
  collect: (ctx: ProbeExecutionContext) => Promise<T> | T;
  /** Optional compact preview formatter for list header */
  formatPreview?: (data: T) => string;
}

export interface ProbeRunResult<T = unknown> {
  probeId: string;
  code: string;
  vendor: VendorTag;
  category: ProbeCategoryId;
  title: string;
  status: ProbeRunStatus;
  durationMs: number;
  startedAt: string;
  finishedAt: string;
  preview: string;
  data: T | null;
  wireTag?: number;
  wireData?: Record<string, unknown> | null;
  error?: string;
}

export interface VendorTelemetryModule {
  vendor: VendorTag;
  label: string;
  badge: string;
  description: string;
  categories: CategoryMeta[];
  probes: ProbeDefinition[];
}
