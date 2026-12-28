import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#03",
    code: "#03",
    vendor: "cf",
    category: "browser-timing",
    title: "JS 引擎 RangeError 文案长度指纹",
    summary: "执行 String.fromCodePoint(-1) 捕获 RangeError 并测量 e.message.length（V8=21 / SpiderMonkey=28 / JSC=18）",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=57 · 1 字段（同步写入 slot 46）",
    collect() {
      try {
        String.fromCodePoint(-1);
        return { messageLength: null, message: null, engineGuess: "no-throw" };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const len = msg.length;
        const engineGuess =
          len === 21 ? "V8 (Chromium)" : len === 28 ? "SpiderMonkey (Firefox)" : len === 18 ? "JavaScriptCore (Safari)" : "Other";
        return { messageLength: len, message: msg, engineGuess };
      }
    },
    formatPreview(data) {
      const d = data as { messageLength?: number | null; engineGuess?: string };
      return `len=${d.messageLength} (${d.engineGuess})`;
    },
  };
