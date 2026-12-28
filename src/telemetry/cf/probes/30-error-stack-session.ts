import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#30",
    code: "#30",
    vendor: "cf",
    category: "engine-antitamper",
    title: "JS 错误栈格式与调用帧排版",
    summary: "捕获 (new Error()).stack 检验引擎堆栈帧排版格式（V8 为 Error\\n    at ...）及当前执行脚本 URL",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=152 · 2 字段",
    collect(ctx) {
      const stack = new Error().stack || "";
      const frames = stack.split("\n").slice(1).filter(Boolean);
      return {
        stackLength: stack.length,
        frameCount: frames.length,
        stackTraceLimit: (Error as ErrorConstructor & { stackTraceLimit?: number }).stackTraceLimit ?? null,
        sessionTokenEcho: ctx.sessionId,
        stack,
      };
    },
    formatPreview(data) {
      const d = data as { frameCount?: number; stackLength?: number };
      return `${d.frameCount} frames · ${d.stackLength} B`;
    },
  };
