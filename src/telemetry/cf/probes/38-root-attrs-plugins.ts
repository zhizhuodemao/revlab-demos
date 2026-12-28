import type { ProbeDefinition } from "../../core/types";
import { getCfInnerSandbox } from "../sandbox";

export const probe: ProbeDefinition = {
    id: "cf:#38",
    code: "#38",
    vendor: "cf",
    category: "browser-timing",
    title: "根文档属性、自定义元素、UiPath 扩展与插件检测",
    summary: "枚举 <html>/<body> 属性、含 '-' 的自定义标签、扫描 <head> 中的 UIPATH_EXTENSION_ID 注释节点与 navigator.plugins",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=115 · 5 字段",
    collect() {
      // Exact fn_732398: read document.body.parentNode attributes (<html>) in clean Turnstile sandbox
      const sdoc = getCfInnerSandbox().doc;
      const parentEl = sdoc.body.parentNode as Element | null;
      const htmlAttrs = parentEl?.attributes
        ? Array.from(parentEl.attributes, (a) => a.name)
        : Array.from(sdoc.documentElement.attributes, (a) => a.name);
      const bodyAttrs = Array.from(sdoc.body.attributes, (a) => a.name);
      const customTags = new Set<string>();
      const all = sdoc.getElementsByTagName("*");
      for (let i = 0; i < all.length; i++) {
        const tag = all[i].tagName.toLowerCase();
        if (tag.includes("-")) customTags.add(tag);
      }
      let hasUiPath = false;
      for (const node of Array.from(sdoc.head.childNodes)) {
        if (
          node.nodeType === Node.COMMENT_NODE &&
          (node.nodeValue || "").includes("UIPATH_EXTENSION_ID:")
        ) {
          hasUiPath = true;
          break;
        }
      }
      return {
        htmlAttributes: htmlAttrs,
        customElementTags: [...customTags],
        bodyAttributes: bodyAttrs,
        uiPathExtensionDetected: hasUiPath,
        hasPlugins: navigator.plugins.length > 0,
        pluginCount: navigator.plugins.length,
      };
    },
    formatPreview(data) {
      const d = data as { htmlAttributes?: string[]; uiPathExtensionDetected?: boolean; pluginCount?: number };
      return `html=[${(d.htmlAttributes || []).join(",")}] · uiPath=${d.uiPathExtensionDetected} · plugins=${d.pluginCount}`;
    },
  };
