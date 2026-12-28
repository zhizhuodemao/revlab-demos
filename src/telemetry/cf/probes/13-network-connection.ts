import type { ProbeDefinition } from "../../core/types";

type NavigatorExtended = Navigator & {
  deviceMemory?: number;
  connection?: {
    downlink?: number;
    downlinkMax?: number;
    effectiveType?: string;
    rtt?: number;
    saveData?: boolean;
    type?: string;
  };
  userAgentData?: {
    brands?: Array<{ brand: string; version: string }>;
    mobile?: boolean;
    platform?: string;
    getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
  };
  keyboard?: {
    getLayoutMap?: () => Promise<Map<string, string>>;
  };
};

export const probe: ProbeDefinition = {
    id: "cf:#13",
    code: "#13",
    vendor: "cf",
    category: "device-locale",
    title: "Network Information (navigator.connection)",
    summary: "读取 downlink/downlinkMax/effectiveType/rtt/saveData/type 6 项网络状态，桌面 Chrome 下 downlinkMax 与 type 应为 null",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=145 · 6 字段",
    collect() {
      const conn = (navigator as NavigatorExtended).connection;
      const read = (key: keyof NonNullable<NavigatorExtended["connection"]>) => {
        if (!conn) return null;
        try {
          const v = conn[key];
          return v === undefined ? null : v;
        } catch (err) {
          return String(err);
        }
      };
      return {
        downlink: read("downlink"),
        downlinkMax: read("downlinkMax"),
        effectiveType: read("effectiveType"),
        rtt: read("rtt"),
        saveData: read("saveData"),
        type: read("type"),
      };
    },
    formatPreview(data) {
      const d = data as Record<string, unknown>;
      return `${d.effectiveType ?? "N/A"} · rtt=${d.rtt ?? "-"}ms · downlink=${d.downlink ?? "-"}`;
    },
  };
