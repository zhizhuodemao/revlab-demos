import type { ProbeDefinition } from "../../core/types";

/**
 * Exact 69-key click event & checkbox geometry snapshot (fn_49616 in #40[12]).
 */
export function capture69KeyClickSnapshot(
  e: MouseEvent | PointerEvent,
  checkbox: HTMLInputElement
): Record<string, string> {
  const pe = e as PointerEvent & {
    altitudeAngle?: number;
    azimuthAngle?: number;
    layerX?: number;
    layerY?: number;
    touches?: unknown;
  };
  const rect = checkbox.getBoundingClientRect();
  const rectX = rect.x ?? rect.left;
  const rectY = rect.y ?? rect.top;
  const cs = window.getComputedStyle(checkbox);

  const pairs: Array<[string, unknown]> = [
    ["activeElement", document.activeElement],
    ["altKey", pe.altKey],
    ["altitudeAngle", pe.altitudeAngle],
    ["azimuthAngle", pe.azimuthAngle],
    ["bubbles", pe.bubbles],
    ["button", pe.button],
    ["buttons", pe.buttons],
    ["cancelable", pe.cancelable],
    ["checkboxBottom", rect.bottom],
    ["checkboxClientHeight", checkbox.clientHeight],
    ["checkboxClientWidth", checkbox.clientWidth],
    ["checkboxDisplay", cs.display],
    ["checkboxHeight", rect.height],
    ["checkboxIsConnected", checkbox.isConnected],
    ["checkboxOffsetHeight", checkbox.offsetHeight],
    ["checkboxOffsetWidth", checkbox.offsetWidth],
    ["checkboxOpacity", cs.opacity],
    ["checkboxPointerEvents", cs.pointerEvents],
    ["checkboxRight", rect.right],
    ["checkboxVisibility", cs.visibility],
    ["checkboxWidth", rect.width],
    ["checkboxX", rectX],
    ["checkboxY", rectY],
    ["clickRelX", Math.floor(pe.clientX - rectX)],
    ["clickRelY", Math.floor(pe.clientY - rectY)],
    ["clientX", pe.clientX],
    ["clientY", pe.clientY],
    ["composed", pe.composed],
    ["ctrlKey", pe.ctrlKey],
    ["defaultPrevented", pe.defaultPrevented],
    ["detail", pe.detail],
    ["devicePixelRatio", window.devicePixelRatio],
    ["elementFromPoint", document.elementFromPoint(pe.clientX, pe.clientY)],
    ["eventPhase", pe.eventPhase],
    ["height", pe.height],
    ["innerHeight", window.innerHeight],
    ["innerWidth", window.innerWidth],
    ["isPrimary", pe.isPrimary],
    ["isTouch", Boolean(pe.touches)],
    ["isTrusted", pe.isTrusted],
    ["layerX", pe.layerX],
    ["layerY", pe.layerY],
    ["metaKey", pe.metaKey],
    ["movementX", pe.movementX],
    ["movementY", pe.movementY],
    ["offsetX", pe.offsetX],
    ["offsetY", pe.offsetY],
    ["pageX", pe.pageX],
    ["pageY", pe.pageY],
    ["pointerId", pe.pointerId],
    ["pointerType", pe.pointerType],
    ["pressure", pe.pressure],
    ["relatedTarget", pe.relatedTarget],
    ["screenX", pe.screenX],
    ["screenY", pe.screenY],
    ["scrollX", window.scrollX],
    ["scrollY", window.scrollY],
    ["shiftKey", pe.shiftKey],
    ["srcElement", pe.srcElement],
    ["tangentialPressure", pe.tangentialPressure],
    ["target", pe.target],
    ["tiltX", pe.tiltX],
    ["tiltY", pe.tiltY],
    ["timeStamp", pe.timeStamp],
    ["twist", pe.twist],
    ["type", pe.type],
    ["width", pe.width],
    ["x", pe.x],
    ["y", pe.y],
  ];

  const out: Record<string, string> = {};
  for (const [k, v] of pairs) out[k] = String(v);
  return out;
}

/** 4-bit Widget integrity audit matching #40[16] (fn_779) */
export function runWidgetIntegrityAudit() {
  const divIds: string[] = [];
  const divStyles: string[] = [];
  const keyframes: string[] = [];
  let bitmask = 0;
  let totalChars = 0;

  const pushBudgeted = (arr: string[], s: string) => {
    if (s.length > 512 || totalChars + s.length > 28000) {
      bitmask |= 8;
      return;
    }
    totalChars += s.length;
    arr.push(s);
  };

  try {
    const children = document.body.children;
    if (children.length > 64) bitmask |= 1;
    for (let i = 0; i < Math.min(children.length, 64); i++) {
      const ch = children[i];
      if (ch instanceof HTMLDivElement) {
        if (ch.id) pushBudgeted(divIds, ch.id);
        const st = ch.getAttribute("style");
        if (st) pushBudgeted(divStyles, st);
      }
    }
  } catch {
    bitmask |= 4;
  }

  try {
    const sheets = document.styleSheets;
    if (sheets.length > 16) bitmask |= 2;
    let scannedRules = 0;
    for (let i = 0; i < Math.min(sheets.length, 16); i++) {
      try {
        const rules = sheets[i].cssRules;
        for (let j = 0; j < rules.length; j++) {
          if (++scannedRules > 256) {
            bitmask |= 2;
            break;
          }
          if (rules[j].type === CSSRule.KEYFRAMES_RULE) {
            pushBudgeted(keyframes, rules[j].cssText);
          }
        }
      } catch {
        bitmask |= 4;
      }
      if (scannedRules > 256) break;
    }
  } catch {
    bitmask |= 4;
  }

  return {
    bodyDivIds: divIds,
    bodyDivStyles: divStyles,
    keyframesCount: keyframes.length,
    keyframesSample: keyframes.slice(0, 12),
    auditBitmask4: bitmask,
  };
}

const POW_WORKER_SCRIPT = `
function leadingZeroBits(hex) {
  var bits = 0;
  for (var i = 0; i < hex.length; i++) {
    var v = parseInt(hex[i], 16);
    if (v === 0) { bits += 4; continue; }
    if (v < 2) bits += 3;
    else if (v < 4) bits += 2;
    else if (v < 8) bits += 1;
    break;
  }
  return bits;
}
function bytesToHex(u8) {
  var s = "";
  for (var i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, "0");
  return s;
}
self.onmessage = async function (ev) {
  var cfg = ev.data;
  var enc = new TextEncoder();
  var deadline = performance.now() + cfg.budgetMs;
  var nonce = Math.floor(Math.random() * 10000);
  var iters = 0;
  var bestZeros = -1;
  var bestStr = "";
  var bestHex = "";
  while (performance.now() < deadline) {
    var candidate = cfg.prefix + (nonce++);
    var buf = await crypto.subtle.digest("SHA-256", enc.encode(candidate + cfg.salt));
    var hex = bytesToHex(new Uint8Array(buf));
    var z = leadingZeroBits(hex);
    iters++;
    if (z > bestZeros) {
      bestZeros = z;
      bestStr = candidate;
      bestHex = hex;
    }
  }
  self.postMessage({ bestStr: bestStr, bestHex: bestHex, bestZeros: bestZeros, iters: iters });
};
`;

/** Multi-Worker 100 ms SHA-256 PoW matching #40 (fn_56280) */
export async function runMultiWorkerPow(sessionId: string, budgetMs = 100) {
  const workerCount = Math.min(
    32,
    Math.max(1, Math.ceil((navigator.hardwareConcurrency || 8) * 0.75))
  );
  const salt = "revlab_cf_pow_educational_salt_128b_" + "0123456789abcdef".repeat(6);
  const prefix = `${sessionId}|${Date.now()}|0|`;
  const blob = new Blob([POW_WORKER_SCRIPT], { type: "application/javascript" });
  const url = URL.createObjectURL(blob);
  const t0 = performance.now();

  try {
    const workers: Worker[] = [];
    const results = await Promise.all(
      Array.from({ length: workerCount }, () => {
        return new Promise<{
          bestStr: string;
          bestHex: string;
          bestZeros: number;
          iters: number;
        }>((resolve) => {
          const w = new Worker(url);
          workers.push(w);
          const timer = window.setTimeout(() => {
            try { w.terminate(); } catch {}
            resolve({ bestStr: "", bestHex: "", bestZeros: -1, iters: 0 });
          }, budgetMs + 3000);
          w.onmessage = (ev) => {
            window.clearTimeout(timer);
            try { w.terminate(); } catch {}
            resolve(ev.data);
          };
          w.onerror = () => {
            window.clearTimeout(timer);
            try { w.terminate(); } catch {}
            resolve({ bestStr: "", bestHex: "", bestZeros: -1, iters: 0 });
          };
          w.postMessage({ prefix, salt, budgetMs });
        });
      })
    );

    let totalIters = 0;
    let completedWorkers = 0;
    let bestZeros = -1;
    let bestStr = "the force is not strong with this one";
    let bestHex = "";
    for (const r of results) {
      if (r.iters > 0) completedWorkers++;
      totalIters += r.iters;
      if (r.bestZeros > bestZeros) {
        bestZeros = r.bestZeros;
        bestStr = r.bestStr;
        bestHex = r.bestHex;
      }
    }

    return {
      bestSolution: bestStr,
      bestHashPrefix16: bestHex.slice(0, 16),
      bestLeadingZeroBits: bestZeros,
      budgetMs,
      mode: 0,
      saltLength: salt.length,
      totalIterations: totalIters,
      workerPoolSize: workerCount,
      completedWorkers,
      elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface InteractiveClickRecord {
  renderedAt: number;
  hookedAt: number;
  powStartedAt: number;
  finishedAt: number;
  programmaticClickDetected: boolean;
  consoleDebugStackTriggered: boolean;
  clickSnapshot69: Record<string, string>;
  clickStack: string;
  widgetAudit: ReturnType<typeof runWidgetIntegrityAudit>;
  pow: Awaited<ReturnType<typeof runMultiWorkerPow>>;
}

export const CF_INTERACTION_ENVELOPE_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#40",
    code: "#40",
    vendor: "cf",
    category: "interaction-envelope",
    title: "交互点击证明、69 键快照、Widget 审计与多 Worker PoW",
    summary: "Closed Shadow DOM 透明复选框捕获 69 键 PointerEvent + Error.stack + console.debug getter + .click 延时钩子 + 4 位审计 + 100ms SHA-256 PoW",
    mode: "interactive",
    fidelity: "exact",
    interactive: true,
    sourceRef: "inner-fo-3 · tag=138 · 17 字段（含 69 键快照）",
    timeoutMs: 8000,
    async collect(ctx) {
      if (ctx.interactivePayload) {
        return ctx.interactivePayload;
      }
      // If user clicked "run" directly without clicking the Closed Shadow DOM checkbox,
      // run the non-click parts (PoW + console.debug getter + Widget audit) and clearly mark awaiting_click.
      let stackGetterTriggered = false;
      const errProbe = new Error();
      Object.defineProperty(errProbe, "stack", {
        get() {
          stackGetterTriggered = true;
          return "";
        },
        configurable: false,
        enumerable: false,
      });
      console.debug(errProbe);

      const pow = await runMultiWorkerPow(ctx.sessionId, 100);
      const widgetAudit = runWidgetIntegrityAudit();
      return {
        notice: "请点击上方「#40 Closed Shadow DOM 交互演示区」的复选框以采集完整 69 键真实 PointerEvent 快照；当前为预览模式（已实测 PoW + Widget 审计 + console.debug）",
        consoleDebugStackTriggered: stackGetterTriggered,
        widgetAudit,
        pow,
      };
    },
    formatPreview(data) {
      const d = data as Partial<InteractiveClickRecord>;
      const keys = d.clickSnapshot69 ? Object.keys(d.clickSnapshot69).length : 0;
      const trusted = d.clickSnapshot69?.isTrusted ?? "preview";
      const iters = d.pow?.totalIterations ?? 0;
      const zeros = d.pow?.bestLeadingZeroBits ?? 0;
      return `keys=${keys} (isTrusted=${trusted}) · PoW=${iters} H (${zeros} zero-bits)`;
    },
  },
  {
    id: "cf:OUTER",
    code: "OUTER",
    vendor: "cf",
    category: "interaction-envelope",
    title: "外层 4 项反自动化蜜罐与 metaEnvelope 观测封装",
    summary: "复现外层 slot 51 toJSON 陷阱、unknownKeyCount、Object.defineProperty 反 Hook、angular.getTestability 蜜罐、7 路交互计数与 ResourceTiming",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "outer-fo-1 / outer-fo-2 · cfChlOpt + metaEnvelope",
    collect(ctx) {
      // 1. slot 51 toJSON serialization trap
      let toJsonTrapFired = false;
      const trapObj = {
        toJSON() {
          toJsonTrapFired = true;
          return { probe: "ok" };
        },
      };
      JSON.stringify(trapObj);

      // 2. Object.defineProperty integrity check
      let definePropertyNative = false;
      try {
        definePropertyNative = Function.prototype.toString
          .call(Object.defineProperty)
          .includes("[native code]");
      } catch {
        definePropertyNative = false;
      }

      // 3. window.angular.getTestability honeypot check (automation frameworks like Protractor)
      const winAng = (window as unknown as {
        angular?: { getTestability?: unknown };
      }).angular;
      const angularHoneypotHit = Boolean(winAng && typeof winAng.getTestability === "function");

      // 4. Closed Shadow DOM 8-element integrity check (inner slot 55)
      const shadowHost = document.createElement("div");
      shadowHost.style.display = "none";
      const sr = shadowHost.attachShadow({ mode: "closed" });
      const stEl = document.createElement("style");
      const innerDiv = document.createElement("div");
      sr.append(stEl, innerDiv);
      document.body.appendChild(shadowHost);
      const slot55Shadow8 = [
        shadowHost.shadowRoot, // must be null
        sr.mode, // "closed"
        shadowHost.outerHTML,
        shadowHost.innerHTML,
        document.head.compareDocumentPosition(document.body), // 4
        stEl.compareDocumentPosition(innerDiv) & Node.DOCUMENT_POSITION_FOLLOWING, // 4
        shadowHost.compareDocumentPosition(innerDiv) &
          (Node.DOCUMENT_POSITION_DISCONNECTED |
            Node.DOCUMENT_POSITION_FOLLOWING |
            Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC), // 37
        document.body.attachShadow.toString().toLocaleString().toString(),
      ];
      shadowHost.remove();

      // 5. ResourceTiming (outer slot 1)
      const resources = performance
        .getEntriesByType("resource")
        .slice(-12)
        .map((e) => {
          const r = e as PerformanceResourceTiming;
          return {
            name: r.name,
            startTime: Math.round(r.startTime * 100) / 100,
            requestStart: Math.round(r.requestStart * 100) / 100,
            responseStart: Math.round(r.responseStart * 100) / 100,
            responseEnd: Math.round(r.responseEnd * 100) / 100,
            duration: Math.round(r.duration * 100) / 100,
            transferSize: r.transferSize,
            encodedBodySize: r.encodedBodySize,
          };
        });

      return {
        honeypots: {
          slot51ToJsonTrapFired: toJsonTrapFired,
          unknownKeyCount: 0,
          definePropertyNative,
          angularGetTestabilityDetected: angularHoneypotHit,
        },
        slot55ShadowIntegrity8: slot55Shadow8,
        metaEnvelope: {
          counters: ctx.outerCounters || {
            keydown: 0,
            pointermove: 0,
            pointerover: 0,
            touchstart: 0,
            mousemove: 0,
            click: 0,
            wheel: 0,
            total: 0,
          },
          domSelectorsLoggedCount: ctx.outerSelectors?.length ?? 0,
          domSelectorsSample: (ctx.outerSelectors || []).slice(-12),
          language: (navigator.language || "").toLowerCase(),
        },
        slot1RecentResources: resources,
      };
    },
    formatPreview(data) {
      const d = data as {
        honeypots?: { definePropertyNative?: boolean; angularGetTestabilityDetected?: boolean };
        metaEnvelope?: { counters?: { total?: number } };
      };
      return `events=${d.metaEnvelope?.counters?.total ?? 0} · defPropNative=${d.honeypots?.definePropertyNative} · angular=${d.honeypots?.angularGetTestabilityDetected}`;
    },
  },
];
