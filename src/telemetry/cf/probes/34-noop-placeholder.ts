import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#34",
    code: "#34",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #3",
    summary: "第 3 枚服务端 0 字段占位探针，仅执行标准反沙箱检查与状态推进",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=248 · 0 字段（1 B）",
    collect() {
      // eslint-disable-next-line no-eval
      const globalThisMatches = (0, eval)("this") === globalThis;
      return { status: 3, globalThisMatches, fields: 0, note: "Zero-payload canary probe" };
    },
    formatPreview(data) {
      const d = data as { globalThisMatches?: boolean };
      return `status=3 · antiSandbox=${d.globalThisMatches}`;
    },
  };
