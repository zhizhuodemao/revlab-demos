import type { ProbeDefinition } from "../../core/types";
import {
  createHiddenIframe,
  djb2Hash,
  safeErrorMessage,
  sha256Hex,
} from "../../core/utils";

function classifyValueSZ(win: Window, key: string, val: unknown): string {
  if (key === "d.cookie") return "s";
  if (val === undefined) return "u";
  if (val === null) return "x";
  if (val === true) return "T";
  if (val === false) return "F";
  if (val === (win as unknown as { Array?: unknown }).Array) return "q0";

  const t = typeof val;
  if (t === "symbol") return "z";
  if (t === "bigint") return "I";
  if (t === "number") return String(val);
  if (t === "string") {
    if (val === "") return "";
    if (!Number.isNaN(Number(val)) && (val as string).trim() !== "") return "s";
    return (val as string).slice(0, 256);
  }
  if (t === "function") {
    try {
      const s = Function.prototype.toString.call(val);
      return s.includes("[native code]") ? "N" : "f";
    } catch {
      return "f";
    }
  }
  if (t === "object") {
    if (typeof (val as Promise<unknown>).then === "function") {
      try {
        (val as Promise<unknown>).catch?.(() => {});
      } catch {
        // ignore
      }
      return "p";
    }
    if (Array.isArray(val)) {
      try {
        return val.map((x) => String(x)).join(",").slice(0, 256);
      } catch {
        return "a";
      }
    }
    return "o";
  }
  return "?";
}

function collectOwnAndProtoKeys(obj: object): string[] {
  const keys = new Set<string>();
  try {
    for (const k in obj) keys.add(k);
  } catch {
    // ignore
  }
  try {
    for (const k of Object.getOwnPropertyNames(obj)) keys.add(k);
  } catch {
    // ignore
  }
  return [...keys];
}

function compressDomSkeleton(node: Element, depth = 0, limit = { n: 0 }): string {
  if (depth > 4 || limit.n > 45) return "";
  limit.n++;
  const tag = node.tagName.toLowerCase().slice(0, 3);
  const attrs = Array.from(node.attributes)
    .slice(0, 2)
    .map((a) => a.name.slice(0, 2))
    .join("_");
  const head = attrs ? `${tag}_${attrs}` : tag;
  const children = Array.from(node.children)
    .slice(0, 4)
    .map((c) => compressDomSkeleton(c, depth + 1, limit))
    .filter(Boolean);
  return children.length ? `${head}>${children.join("+")}` : head;
}

export const CF_DOM_LAYOUT_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#01",
    code: "#01",
    vendor: "cf",
    category: "dom-layout",
    title: "隔离 iframe 全局属性分桶盘点（5 作用域 + 外层 Diff）",
    summary: "在隐藏 iframe 内按 SZ() 15 枚类型码对 window/navigator/document/screen/screen.orientation 分桶倒排，并与外层 window/navigator 做差集",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=30 · 3 顶层字段（59 桶量级）",
    collect() {
      const iframe = createHiddenIframe();
      try {
        const iw = iframe.contentWindow as (Window & typeof globalThis) | null;
        const idoc = iframe.contentDocument;
        if (!iw || !idoc) return { error: "iframe_unavailable" };

        const buckets: Record<string, string[]> = {};
        const keyToBucket = new Map<string, string>();
        const pushBucket = (bucketKey: string, propName: string) => {
          if (!buckets[bucketKey]) buckets[bucketKey] = [];
          buckets[bucketKey].push(propName);
          keyToBucket.set(propName, bucketKey);
        };

        const scanScope = (target: object | null | undefined, prefix: string, winRef: Window) => {
          if (!target) return;
          const keys = collectOwnAndProtoKeys(target);
          for (const k of keys) {
            const fullKey = prefix ? `${prefix}${k}` : k;
            let bKey: string;
            try {
              bKey = classifyValueSZ(winRef, fullKey, (target as Record<string, unknown>)[k]);
            } catch {
              bKey = "i";
            }
            pushBucket(bKey, fullKey);
          }
        };

        scanScope(iw, "", iw);
        scanScope(iw.navigator, "n.", iw);
        scanScope(idoc, "d.", iw);
        scanScope(iw.screen, "s.", iw);
        scanScope(iw.screen?.orientation, "so.", iw);

        // Diff outer window & navigator against isolated iframe
        const outerDiffKeys: string[] = [];
        const scanOuterDiff = (target: object, prefix: string) => {
          for (const k of collectOwnAndProtoKeys(target)) {
            const baseKey = prefix ? `${prefix}${k}` : k;
            let bKey: string;
            try {
              bKey = classifyValueSZ(window, baseKey, (target as Record<string, unknown>)[k]);
            } catch {
              bKey = "i";
            }
            if (bKey === "f") bKey = "N";
            if (keyToBucket.get(baseKey) !== bKey) {
              const outerKey = `o.${baseKey}`;
              pushBucket(bKey, outerKey);
              outerDiffKeys.push(outerKey);
            }
          }
        };
        scanOuterDiff(window, "");
        scanOuterDiff(navigator, "n.");

        // 6-item isolated frame & navigation volume snapshot
        let hasTouch = false;
        try {
          hasTouch = typeof (iw as unknown as { ontouchstart?: unknown }).ontouchstart !== "undefined";
          if (!hasTouch) {
            try {
              idoc.createEvent("TouchEvent");
              hasTouch = true;
            } catch {
              hasTouch = false;
            }
          }
        } catch {
          hasTouch = false;
        }

        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;

        const bucketCounts = Object.fromEntries(
          Object.entries(buckets)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([k, arr]) => [k, arr.length])
        );

        const bucketPreview = Object.fromEntries(
          Object.entries(buckets)
            .sort((a, b) => b[1].length - a[1].length)
            .slice(0, 25)
            .map(([k, arr]) => [k, { count: arr.length, sample: arr.slice(0, 8) }])
        );

        const totalProperties = Object.values(buckets).reduce((s, a) => s + a.length, 0);

        return {
          error: null,
          bucketCount: Object.keys(buckets).length,
          totalProperties,
          outerDiffCount: outerDiffKeys.length,
          outerDiffSample: outerDiffKeys.slice(0, 20),
          envSnapshot6: {
            touchCapable: hasTouch,
            iframeIsSecureContext: iw.isSecureContext,
            notificationPermission: typeof Notification !== "undefined" ? Notification.permission : null,
            decodedBodySize: nav?.decodedBodySize ?? null,
            encodedBodySize: nav?.encodedBodySize ?? null,
          },
          bucketCounts,
          topBuckets: bucketPreview,
        };
      } finally {
        iframe.remove();
      }
    },
    formatPreview(data) {
      const d = data as { bucketCount?: number; totalProperties?: number; outerDiffCount?: number };
      return `${d.bucketCount} buckets · ${d.totalProperties} props · outerDiff=${d.outerDiffCount}`;
    },
  },
  {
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
      const mainEl = document.querySelector("main") || document.body;
      const rect = mainEl.getBoundingClientRect();
      const title = document.title || "";
      const hasWebMcp =
        "ModelContext" in window ||
        "modelContext" in navigator ||
        (typeof SubmitEvent !== "undefined" && "agentInvoked" in SubmitEvent.prototype);
      const hasToolForm = Boolean(document.querySelector("form[toolname][tooldescription]"));
      const hasToolAuto = Boolean(document.querySelector("form[toolautosubmit]"));
      const hasToolParam = Boolean(document.querySelector("[toolparamdescription]"));
      const matchPseudo = (sel: string) => {
        try {
          return Boolean(document.querySelector(sel));
        } catch {
          return false;
        }
      };

      return {
        mountRectTopRight: `${Math.round(rect.top)}|${Math.round(rect.right)}`,
        domSkeleton: compressDomSkeleton(document.documentElement),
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
          matchPseudo(":tool-form-active"),
          matchPseudo(":tool-submit-active"),
          false,
          false,
          false,
          typeof SubmitEvent !== "undefined" &&
            typeof (SubmitEvent.prototype as unknown as { respondWith?: unknown }).respondWith ===
              "function",
        ],
      };
    },
    formatPreview(data) {
      const d = data as { totalElementCount?: number; scriptCount?: number; styleSheetCount?: number };
      return `${d.totalElementCount} nodes · scripts=${d.scriptCount} · sheets=${d.styleSheetCount}`;
    },
  },
  {
    id: "cf:#22",
    code: "#22",
    vendor: "cf",
    category: "dom-layout",
    title: "document.styleSheets 样式规则 SHA-256 摘要",
    summary: "遍历 document.styleSheets 拼接全部 cssRules.cssText 与表序号，计算 SHA-256 前 32 位 hex 检测页面样式篡改/插件注入",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=135 · 3 字段",
    timeoutMs: 2500,
    async collect() {
      try {
        const sheetTexts: string[] = [];
        let totalRules = 0;
        let blockedSheets = 0;
        for (let i = 0; i < document.styleSheets.length; i++) {
          const sheet = document.styleSheets[i];
          try {
            const rules = sheet.cssRules;
            totalRules += rules.length;
            const texts: string[] = [];
            for (let j = 0; j < rules.length; j++) {
              texts.push(rules[j].cssText);
            }
            sheetTexts.push(`${texts.join("|")}${i}`);
          } catch {
            blockedSheets++;
          }
        }
        const combined = sheetTexts.join("|");
        const hash32 = combined ? (await sha256Hex(combined)).slice(0, 32) : "empty";
        return {
          styleSheetsSha256_32: hash32,
          sheetCount: document.styleSheets.length,
          totalRuleCount: totalRules,
          blockedCrossOriginSheets: blockedSheets,
          error: null,
        };
      } catch (err) {
        return { styleSheetsSha256_32: "error", error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { styleSheetsSha256_32?: string; sheetCount?: number; totalRuleCount?: number };
      return `${d.styleSheetsSha256_32?.slice(0, 16)}… (${d.sheetCount} sheets / ${d.totalRuleCount} rules)`;
    },
  },
  {
    id: "cf:#23",
    code: "#23",
    vendor: "cf",
    category: "dom-layout",
    title: "10 组离屏 DOMRect 亚像素盒模型几何指纹",
    summary: "在 800×900 离屏容器内构造含小数边框/2D-3D transform/table/select/details/progress/button 的 10 个元素并采 8 键 DOMRect",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=250 · 1 字段（10 × 8 浮点）",
    collect() {
      const container = document.createElement("div");
      container.style.cssText =
        "position:fixed;left:-10000px;top:0;width:800px;height:900px;visibility:hidden;pointer-events:none;font-family:sans-serif;font-size:16px;";
      container.innerHTML = `
        <div data-b="0" style="border:2.715px solid #000;padding:3.98px;margin-left:12.12px;">Ssss tttt</div>
        <div data-b="1" style="font-size:30px;margin-top:200px;transform:scale(1.0001) skewX(1.5deg);">TTTT tttt</div>
        <div data-b="2" style="font-size:45px;transform:scale(1.0000001);">WW&nbsp;ssss tttt</div>
        <div data-b="3" style="transform:matrix(1.11,2.0001,-1.0001,1.009,1.5,2.5);">vvvv sssss ttttt tttt</div>
        <table data-b="4" style="border:2pt solid #000;margin-left:42.395pt;"><caption>ttttt cccc tttt</caption><tr><th>tttt hhhh</th><td>tttt bbbb</td></tr></table>
        <div data-b="5" style="transform:perspective(12890px) rotateX(12deg);">ttttt pppp tttt tttt</div>
        <div data-b="6" style="margin-top:-350.552px;"><select><option>sss ooo</option></select></div>
        <div data-b="7" style="margin-top:-150.552px;"><details><summary>dddd ssss</summary></details></div>
        <div data-b="8" style="margin-top:-110.552px;"><progress value="49" max="100"></progress></div>
        <div data-b="9" style="margin-top:-315.552px;"><button type="button"></button></div>
      `;
      document.body.appendChild(container);
      try {
        const rects = Array.from({ length: 10 }, (_, i) => {
          const el = container.querySelector(`[data-b="${i}"]`);
          if (!el) return { missingIndex: i + 1 };
          const r = el.getBoundingClientRect();
          return {
            index: i,
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            left: r.left,
          };
        });
        return { boxCount: rects.length, rects };
      } finally {
        container.remove();
      }
    },
    formatPreview(data) {
      const d = data as { rects?: Array<{ width?: number; height?: number }> };
      const r0 = d.rects?.[0];
      return `10 boxes · [0]=${r0?.width?.toFixed(3)}×${r0?.height?.toFixed(3)}`;
    },
  },
  {
    id: "cf:#33",
    code: "#33",
    vendor: "cf",
    category: "dom-layout",
    title: "动态 DOM/CSSOM LCA 求值与 8 项 W3C DOM 规范校验",
    summary: "构造 4 层动态 DOM 并求 5 对选择器的最近公共祖先 (LCA) 标题拼接，再执行 8 项 W3C DOM/CSSOM/Shadow 事件规范测试",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=107 · 2 字段（LCA + 8 项规范）",
    collect() {
      // Part 1: 4-level dynamic DOM LCA evaluation
      const root = document.createElement("div");
      root.style.display = "none";
      root.id = "_revlab_lca_0";
      root.className = "revlab-lca-1";
      root.title = "root";

      const n1 = document.createElement("div");
      n1.id = "_revlab_lca_1";
      n1.className = "revlab-lca-5";
      n1.title = "gnKKx20";

      const n2 = document.createElement("div");
      n2.id = "_revlab_lca_2";
      n2.className = "revlab-lca-8";
      n2.title = "gnKKx21";

      const n3 = document.createElement("div");
      n3.id = "_revlab_lca_3";
      n3.className = "revlab-lca-9";
      n3.title = "gnKKx22";
      n3.appendChild(document.createTextNode("seed"));
      (n3.firstChild as Text).appendData("<>");

      n2.appendChild(n3);
      root.appendChild(n1);
      root.appendChild(n2);
      document.body.appendChild(root);

      const findLCA = (a: Element | null, b: Element | null): Element | null => {
        if (!a || !b) return null;
        const anc = new Set<Node>();
        let cur: Node | null = a;
        while (cur) {
          anc.add(cur);
          cur = cur.parentNode;
        }
        cur = b;
        while (cur) {
          if (anc.has(cur)) return cur as Element;
          cur = cur.parentNode;
        }
        return null;
      };

      const pairs: Array<[string, string]> = [
        [".revlab-lca-5", ".revlab-lca-8"],
        [".revlab-lca-1", "#_revlab_lca_3"],
        [".revlab-lca-8", "#_revlab_lca_3"],
        ["#_revlab_lca_1", "#_revlab_lca_3"],
        [".revlab-lca-5", ".revlab-lca-9"],
      ];
      let lcaConcat = "";
      try {
        lcaConcat = pairs
          .map(([s1, s2]) => findLCA(root.querySelector(s1) || (root.matches(s1) ? root : null), root.querySelector(s2))?.getAttribute("title") || "")
          .join("");
      } finally {
        root.remove();
      }

      // Part 2: 8 W3C DOM/CSSOM compliance checks
      const runCheck = (name: string, fn: () => boolean) => {
        try {
          return { name, pass: Boolean(fn()) };
        } catch (err) {
          return { name, pass: false, error: safeErrorMessage(err) };
        }
      };

      const checks = [
        runCheck("descendant_selector", () => {
          const sec = document.createElement("section");
          const sp = document.createElement("span");
          sp.className = "revlab_c";
          sec.appendChild(sp);
          return sec.querySelector("section .revlab_c") === null && sec.querySelector(".revlab_c") === sp;
        }),
        runCheck("div_span_traversal", () => {
          const d = document.createElement("div");
          const s = document.createElement("span");
          d.appendChild(s);
          return d.firstElementChild === s && s.parentElement === d;
        }),
        runCheck("insertAdjacentHTML_entities", () => {
          const d = document.createElement("div");
          d.insertAdjacentHTML("beforeend", "<span>&lt;&amp;&gt;</span>");
          return d.firstElementChild?.textContent === "<&>";
        }),
        runCheck("css_var_inheritance", () => {
          const p = document.createElement("div");
          const c = document.createElement("div");
          p.style.setProperty("--revlab-t", "42px");
          p.appendChild(c);
          document.body.appendChild(p);
          const v = getComputedStyle(c).getPropertyValue("--revlab-t").trim();
          p.remove();
          return v === "42px";
        }),
        runCheck("document_createRange", () => {
          const r = document.createRange();
          const d = document.createElement("div");
          d.textContent = "abcdef";
          r.setStart(d.firstChild!, 1);
          r.setEnd(d.firstChild!, 4);
          return r.toString() === "bcd";
        }),
        runCheck("table_implicit_tbody", () => {
          const t = document.createElement("table");
          t.innerHTML = "<tr><td>x</td></tr>";
          return t.firstElementChild?.tagName === "TBODY";
        }),
        runCheck("mutation_observer_api", () => typeof MutationObserver === "function"),
        runCheck("closed_shadow_composed_bubble", () => {
          const host = document.createElement("div");
          const sr = host.attachShadow({ mode: "closed" });
          const inner = document.createElement("span");
          sr.appendChild(inner);
          let bubbled = false;
          host.addEventListener("revlab-ping", () => {
            bubbled = true;
          });
          inner.dispatchEvent(new Event("revlab-ping", { bubbles: true, composed: true }));
          return bubbled && host.shadowRoot === null;
        }),
      ];

      return {
        lcaConcat,
        w3cPassed: checks.filter((c) => c.pass).length,
        w3cTotal: checks.length,
        w3cChecks: checks,
      };
    },
    formatPreview(data) {
      const d = data as { lcaConcat?: string; w3cPassed?: number; w3cTotal?: number };
      return `LCA="${d.lcaConcat}" · W3C=${d.w3cPassed}/${d.w3cTotal}`;
    },
  },
];
