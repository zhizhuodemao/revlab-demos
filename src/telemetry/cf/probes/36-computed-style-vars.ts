import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage, sha256Hex } from "../../core/utils";
import { getCfInnerSandbox } from "../sandbox";

export const probe: ProbeDefinition = {
    id: "cf:#36",
    code: "#36",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "空白 iframe getComputedStyle 摘要 + 自定义 CSS 变量",
    summary: "在 1×1 空白 iframe 序列化 body 的 getComputedStyle 计算 SHA-256 前 32 位，并扫描 documentElement.computedStyleMap() 中的 '--*' 属性",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=185 · 3 字段",
    timeoutMs: 3000,
    async collect() {
      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;left:-9999px;width:1px;height:1px;border:0;visibility:hidden;";
      document.body.appendChild(iframe);
      let styleHash32 = "error";
      let stylePropertyCount = 0;
      let iframeError: string | null = null;
      try {
        const idoc = iframe.contentDocument!;
        idoc.open();
        idoc.write("<html><head></head><body></body></html>");
        idoc.close();
        const cs = iframe.contentWindow!.getComputedStyle(idoc.body);
        stylePropertyCount = cs.length;
        const serialized = JSON.stringify(cs);
        styleHash32 = (await sha256Hex(serialized)).slice(0, 32);
      } catch (err) {
        iframeError = safeErrorMessage(err);
      } finally {
        iframe.remove();
      }

      // Exact fn_77297: computedStyleMap().entries() on clean Turnstile sandbox documentElement
      const customProps: Record<string, string> = {};
      let styleMapStatus = "ok";
      const el = getCfInnerSandbox().doc.documentElement as HTMLElement & {
        computedStyleMap?: () => { entries: () => IterableIterator<[string, Iterable<unknown>]> };
      };
      if (typeof el.computedStyleMap === "function") {
        try {
          const encoder = new TextEncoder();
          let seen = 0;
          let totalUtf8Bytes = 2; // "{}"
          const iter = el.computedStyleMap().entries();
          for (const [k, rawVal] of iter) {
            if (++seen > 2048) break;
            if (!k.startsWith("--") || k.length > 256) continue;
            const items: string[] = [];
            if (rawVal && typeof (rawVal as Iterable<unknown>)[Symbol.iterator] === "function") {
              for (const part of rawVal as Iterable<unknown>) {
                if (items.length >= 16) break;
                items.push(String(part));
              }
            } else {
              items.push(String(rawVal));
            }
            const joined = items.join();
            if (joined.length > 1024) continue;
            const entryBytes = encoder.encode(JSON.stringify(k) + ":" + JSON.stringify(joined) + ",").length;
            if (totalUtf8Bytes + entryBytes > 4096) break;
            totalUtf8Bytes += entryBytes;
            customProps[k] = joined;
          }
        } catch (err) {
          const e = err as { name?: string; message?: string };
          if (e?.name === "SecurityError" || String(e?.message || "").includes("The operation is insecure")) {
            styleMapStatus = "security_error";
          } else {
            styleMapStatus = `error:${safeErrorMessage(err)}`;
          }
        }
      } else {
        styleMapStatus = "unsupported";
      }

      return {
        blankIframeStyleSha256_32: styleHash32,
        computedStylePropertyCount: stylePropertyCount,
        customCssVarCount: Object.keys(customProps).length,
        customCssVars: customProps,
        styleMapStatus,
        error: iframeError,
      };
    },
    formatPreview(data) {
      const d = data as { blankIframeStyleSha256_32?: string; computedStylePropertyCount?: number; customCssVarCount?: number };
      return `${d.blankIframeStyleSha256_32?.slice(0, 16)}… (${d.computedStylePropertyCount} props, ${d.customCssVarCount} --vars)`;
    },
  };
