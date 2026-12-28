import type { ProbeDefinition } from "../../core/types";
import { djb2Hash } from "../../core/utils";

// Passive WebMCP event observer matching Turnstile api.js Vn() (#09[24])
const webMcpState = {
  installed: false,
  toolActivated: false,
  toolCancel: false,
  agentInvokedSubmit: false,
};

function ensureWebMcpListeners() {
  if (webMcpState.installed || typeof window === "undefined") return;
  webMcpState.installed = true;
  const onAct = () => {
    webMcpState.toolActivated = true;
  };
  const onCancel = () => {
    webMcpState.toolCancel = true;
  };
  const onSubmit = (ev: Event) => {
    if (
      typeof SubmitEvent !== "undefined" &&
      ev instanceof SubmitEvent &&
      "agentInvoked" in ev &&
      (ev as SubmitEvent & { agentInvoked?: unknown }).agentInvoked === true
    ) {
      webMcpState.agentInvokedSubmit = true;
    }
  };
  window.addEventListener("toolactivated", onAct);
  window.addEventListener("toolcancel", onCancel);
  document.addEventListener("submit", onSubmit, true);
  try {
    const mc = Reflect.get(document, "modelContext");
    if (mc instanceof EventTarget) {
      mc.addEventListener("toolactivated", onAct);
      mc.addEventListener("toolcancel", onCancel);
    }
  } catch {
    // ignore
  }
}

/** Exact Turnstile api.js Ua(document, maxDepth=10, maxLen=140) DOM skeleton compressor */
function compressDomSkeletonUa(root: Document | Element, maxDepth = 10, maxLen = 140): string {
  const trunc = (s: string, n = 3) => (s.length > n ? s.slice(0, n) : s);
  let out = "";
  const iter = document.createNodeIterator(
    root,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
  );
  let node: Node | null = iter.nextNode();
  while (node !== null && out.length < maxLen) {
    let depth = 0;
    let cur: Node | null = node;
    while (cur !== null && cur !== root) {
      depth++;
      cur = cur.parentNode;
    }
    if (depth <= maxDepth) {
      if (node instanceof Element) {
        out += trunc(node.tagName.toLowerCase(), 3);
        for (const attr of Array.from(node.attributes)) {
          out += `_${trunc(attr.name, 2)}`;
        }
        out += ">";
      } else if (node.nodeType === Node.TEXT_NODE) {
        out += "-t";
      }
    }
    node = iter.nextNode();
  }
  return out.slice(0, maxLen);
}

/** Exact Turnstile api.js Oa(el) XPath stopping at BODY with 3-char tag truncation */
function computeXPathOa(el: Element | null): string {
  if (!el) return "-";
  const walk = (node: Element | null, acc: string): string => {
    if (!node || node.tagName === "BODY") return acc;
    let idx = 1;
    let sib = node.previousElementSibling;
    while (sib) {
      if (sib.tagName === node.tagName) idx++;
      sib = sib.previousElementSibling;
    }
    const tag = node.tagName.toLowerCase();
    const shortTag = tag.length > 3 ? tag.slice(0, 3) : tag;
    return walk(node.parentElement, `/${shortTag}[${idx}]${acc}`);
  };
  return walk(el, "");
}

export const probe: ProbeDefinition = {
    id: "cf:#09",
    code: "#09",
    vendor: "cf",
    category: "dom-layout",
    title: "页面 DOM 骨架、宿主上下文与 10 元 WebMCP 向量",
    summary: "采集压缩 DOM 骨架、script/styleSheet/meta/总节点计数、标题 djb2 哈希、inIframe、表单上下文与 10 项 W3C WebMCP 布尔检测",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=121 · 25 字段",
    collect() {
      ensureWebMcpListeners();
      const mainEl = document.querySelector("main") || document.body;
      const rect = mainEl.getBoundingClientRect();
      const title = document.title || "";

      // Exact api.js Vn().snapshot() 10-bool W3C WebMCP vector
      const submitProto = typeof SubmitEvent === "undefined" ? undefined : SubmitEvent.prototype;
      const hasWebMcp =
        (submitProto !== undefined && "agentInvoked" in submitProto) ||
        ("ModelContext" in window &&
          typeof (window as unknown as { ModelContext?: unknown }).ModelContext === "function") ||
        ("ModelContextTesting" in window &&
          typeof (window as unknown as { ModelContextTesting?: unknown }).ModelContextTesting ===
            "function") ||
        "modelContext" in document ||
        "modelContextTesting" in document ||
        "modelContext" in navigator ||
        "modelContextTesting" in navigator;
      const hasRespondWith =
        submitProto !== undefined &&
        "respondWith" in submitProto &&
        typeof (submitProto as unknown as { respondWith?: unknown }).respondWith === "function";

      let hasToolForm = false;
      let hasToolAuto = false;
      let hasToolParam = false;
      let hasToolFormActive = false;
      let hasToolSubmitActive = false;
      const supportsFormActive =
        typeof CSS !== "undefined" && CSS.supports("selector(:tool-form-active)");
      const supportsSubmitActive =
        typeof CSS !== "undefined" && CSS.supports("selector(:tool-submit-active)");

      const forms = document.forms;
      for (let i = 0; i < Math.min(forms.length, 32); i++) {
        const form = forms.item(i);
        if (!form || !form.hasAttribute("toolname") || !form.hasAttribute("tooldescription")) {
          continue;
        }
        hasToolForm = true;
        if (!hasToolAuto) hasToolAuto = form.hasAttribute("toolautosubmit");
        if (!hasToolFormActive) {
          hasToolFormActive = supportsFormActive && form.matches(":tool-form-active");
        }
        const els = form.elements;
        for (let j = 0; j < Math.min(els.length, 128); j++) {
          const el = els.item(j);
          if (!el) continue;
          if (!hasToolParam) hasToolParam = el.hasAttribute("toolparamdescription");
          if (!hasToolSubmitActive) {
            hasToolSubmitActive = supportsSubmitActive && el.matches(":tool-submit-active");
          }
        }
      }

      return {
        mountXPath: computeXPathOa(mainEl),
        mountRectTopRight: `${rect.top}|${rect.right}`,
        domSkeleton: compressDomSkeletonUa(document, 10, 140),
        scriptCount: document.scripts.length,
        styleSheetCount: document.styleSheets.length,
        metaCount: document.querySelectorAll("meta").length,
        totalElementCount: document.querySelectorAll("*").length,
        locationHref: window.location.href,
        bodyShadowRootNull: document.body.shadowRoot === null,
        inIframe: window.self !== window.top,
        closestForm: mainEl.closest("form") ? "form" : "nf",
        titleHash: `${title.length}|${djb2Hash(title)}`,
        referrer: document.referrer,
        visibilityState: document.visibilityState,
        webMcp10: [
          hasWebMcp,
          hasToolForm,
          hasToolAuto,
          hasToolParam,
          hasToolFormActive,
          hasToolSubmitActive,
          webMcpState.toolActivated,
          webMcpState.toolCancel,
          webMcpState.agentInvokedSubmit,
          hasRespondWith,
        ],
      };
    },
    formatPreview(data) {
      const d = data as { totalElementCount?: number; scriptCount?: number; styleSheetCount?: number };
      return `${d.totalElementCount} nodes · scripts=${d.scriptCount} · sheets=${d.styleSheetCount}`;
    },
  };
