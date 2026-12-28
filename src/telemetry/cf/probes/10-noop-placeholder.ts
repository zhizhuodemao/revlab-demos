import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#10",
    code: "#10",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #1",
    summary: "服务端编译的 0 字段占位探针，仍完整执行 eval('this')===globalThis 反沙箱校验与 status=3 上报",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=141 · 0 字段（1 B）",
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
