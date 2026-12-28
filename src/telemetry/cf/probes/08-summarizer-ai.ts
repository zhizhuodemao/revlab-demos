import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#08",
    code: "#08",
    vendor: "cf",
    category: "browser-timing",
    title: "Chrome 内置 AI (window.Summarizer.availability)",
    summary: "探测 Chromium Built-in AI 端侧模型状态（unavailable / downloadable / available），区分真实新版本 Chrome 与旧内核",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=139 · 2 字段",
    timeoutMs: 3000,
    async collect() {
      const win = window as Window & {
        Summarizer?: { availability?: () => Promise<string> };
      };
      if (!win.Summarizer || typeof win.Summarizer.availability !== "function") {
        return { availability: "api_missing", error: null };
      }
      try {
        const res = await win.Summarizer.availability();
        return { availability: res === null ? "null_result" : String(res), error: null };
      } catch (err) {
        return { availability: "error", error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { availability?: string };
      return String(d.availability ?? "-");
    },
  };
