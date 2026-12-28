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
    id: "cf:#20",
    code: "#20",
    vendor: "cf",
    category: "device-locale",
    title: "物理键盘布局 (navigator.keyboard.getLayoutMap)",
    summary: "枚举物理键位到字符映射表（约 48 键），结合 navigator.language 联合校验地区与硬件键盘一致性",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=110 · 4 字段",
    timeoutMs: 2500,
    async collect() {
      const kb = (navigator as NavigatorExtended).keyboard;
      const lang = (navigator.language || "missing").toLowerCase();
      if (!kb || typeof kb.getLayoutMap !== "function") {
        return { error: null, errorCode: null, layoutMap: {}, language: lang, keyCount: 0 };
      }
      try {
        const map = await kb.getLayoutMap();
        const layoutMap: Record<string, string> = {};
        for (const [k, v] of map.entries()) {
          layoutMap[k] = v;
        }
        return {
          error: null,
          errorCode: null,
          keyCount: Object.keys(layoutMap).length,
          language: lang,
          layoutMap,
        };
      } catch (err) {
        const code = (err as { code?: unknown })?.code ?? String(err);
        return {
          error: String(err),
          errorCode: code,
          keyCount: 0,
          language: lang,
          layoutMap: {},
        };
      }
    },
    formatPreview(data) {
      const d = data as { keyCount?: number; language?: string; error?: string | null };
      return d.error ? `受限 (${d.language})` : `${d.keyCount ?? 0} keys · lang=${d.language}`;
    },
  };
