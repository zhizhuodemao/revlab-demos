import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#14",
    code: "#14",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #2",
    summary: "服务端灰度/编排用 0 字段占位探针，验证状态机执行与全局作用域一致性",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=15 · 0 字段（1 B）",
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
