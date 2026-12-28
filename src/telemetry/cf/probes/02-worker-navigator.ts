import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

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

const WORKER_NAVIGATOR_CODE = `
var nav = self.navigator || {};
reply({
  platform: nav.platform ?? null,
  languages: Array.isArray(nav.languages) ? Array.from(nav.languages) : null,
  hardwareConcurrency: nav.hardwareConcurrency ?? null,
  deviceMemory: nav.deviceMemory ?? null,
  userAgent: nav.userAgent ?? null
});
`;

export const probe: ProbeDefinition = {
    id: "cf:#02",
    code: "#02",
    vendor: "cf",
    category: "device-locale",
    title: "Web Worker self.navigator 跨线程硬件一致性",
    summary: "在独立 Web Worker 线程读取 platform/languages/hardwareConcurrency/deviceMemory/userAgent，与主线程交叉比对专抓仅 Hook 主线程 navigator 的伪造",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=184 · 2 顶层字段（5 项嵌套）",
    timeoutMs: 5000,
    async collect() {
      const workerNav = await runInSharedEvalWorker<Record<string, unknown>>(
        WORKER_NAVIGATOR_CODE,
        null,
        4500
      );
      const nav = navigator as NavigatorExtended;
      const mainNav = {
        platform: nav.platform ?? null,
        languages: Array.isArray(nav.languages) ? Array.from(nav.languages) : null,
        hardwareConcurrency: nav.hardwareConcurrency ?? null,
        deviceMemory: nav.deviceMemory ?? null,
        userAgent: nav.userAgent ?? null,
      };
      const mismatches = Object.keys(mainNav).filter(
        (k) => JSON.stringify(mainNav[k as keyof typeof mainNav]) !== JSON.stringify(workerNav[k])
      );
      return {
        status: 0,
        workerNavigator: workerNav,
        mainNavigatorDiff: mismatches,
      };
    },
    formatPreview(data) {
      const d = data as { workerNavigator?: { platform?: string; hardwareConcurrency?: number }; mainNavigatorDiff?: string[] };
      return `${d.workerNavigator?.platform ?? "-"} · ${d.workerNavigator?.hardwareConcurrency ?? "-"} cores · diff=${d.mainNavigatorDiff?.length ?? 0}`;
    },
  };
