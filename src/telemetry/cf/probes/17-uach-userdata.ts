import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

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
    id: "cf:#17",
    code: "#17",
    vendor: "cf",
    category: "device-locale",
    title: "UA-CH 高熵客户端提示 (navigator.userAgentData)",
    summary: "调用 getHighEntropyValues 抽取 architecture/bitness/brands/fullVersionList/mobile/model/platform/platformVersion 8 元结构",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=201 · 2 顶层字段（8 项嵌套）",
    timeoutMs: 2500,
    async collect() {
      const uaData = (navigator as NavigatorExtended).userAgentData;
      if (!uaData || typeof uaData.getHighEntropyValues !== "function") {
        return { data: "unsupported", error: null };
      }
      try {
        const res = await uaData.getHighEntropyValues([
          "architecture",
          "bitness",
          "formFactor",
          "fullVersionList",
          "model",
          "platformVersion",
        ]);
        return {
          data: {
            architecture: res.architecture ?? null,
            bitness: res.bitness ?? null,
            brands: uaData.brands ?? res.brands ?? [],
            fullVersionList: res.fullVersionList ?? [],
            mobile: uaData.mobile ?? res.mobile ?? false,
            model: res.model ?? "",
            platform: uaData.platform ?? res.platform ?? "",
            platformVersion: res.platformVersion ?? "",
          },
          error: null,
        };
      } catch (err) {
        return { data: null, error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { data?: { platform?: string; platformVersion?: string; architecture?: string } | string };
      if (!d.data || typeof d.data === "string") return String(d.data);
      return `${d.data.platform} ${d.data.platformVersion} (${d.data.architecture})`;
    },
  };
