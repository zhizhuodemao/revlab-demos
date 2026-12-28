import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage, sha256Hex } from "../../core/utils";
import { getCfInnerSandbox } from "../sandbox";

export const probe: ProbeDefinition = {
    id: "cf:#22",
    code: "#22",
    vendor: "cf",
    category: "dom-layout",
    title: "document.styleSheets 样式规则 SHA-256 摘要",
    summary: "遍历 document.styleSheets 拆分目标样式表并拼接其余 cssRules.cssText 与表序号，算 SHA-256 前 32 位 hex 检测样式篡改",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=135 · 3 字段",
    timeoutMs: 2500,
    async collect() {
      // Exact fn_899: split sheet matching target marker selector into slot[2], hash remaining sheets into slot[0]
      const targetMarker = "._09b471226f248e08747b5d59";
      const sdoc = getCfInnerSandbox().doc;
      try {
        const sheetTexts: string[] = [];
        let matchedSheetRuleText: string | null = null;
        let totalRules = 0;
        let blockedSheets = 0;
        for (let i = 0; i < sdoc.styleSheets.length; i++) {
          const sheet = sdoc.styleSheets[i];
          const rulesArr: string[] = [];
          try {
            const rules = sheet.cssRules;
            totalRules += rules.length;
            for (let j = 0; j < rules.length; j++) {
              const cssText = rules[j].cssText;
              if (cssText) rulesArr.push(cssText);
            }
          } catch {
            blockedSheets++;
            continue;
          }
          const serialized = `${rulesArr.join("|")}${i}`;
          if (serialized.indexOf(targetMarker) > -1) {
            matchedSheetRuleText = serialized;
          } else {
            sheetTexts.push(serialized);
          }
        }
        const combined = sheetTexts.join("|");
        const hash32 = combined === "" ? "empty" : (await sha256Hex(combined)).substring(0, 32);
        return {
          styleSheetsSha256_32: hash32,
          matchedSheetRuleText,
          sheetCount: sdoc.styleSheets.length,
          totalRuleCount: totalRules,
          blockedCrossOriginSheets: blockedSheets,
          error: null,
        };
      } catch (err) {
        return {
          styleSheetsSha256_32: "error",
          matchedSheetRuleText: null,
          error: safeErrorMessage(err),
        };
      }
    },
    formatPreview(data) {
      const d = data as { styleSheetsSha256_32?: string; sheetCount?: number; totalRuleCount?: number };
      return `${d.styleSheetsSha256_32?.slice(0, 16)}… (${d.sheetCount} sheets / ${d.totalRuleCount} rules)`;
    },
  };
