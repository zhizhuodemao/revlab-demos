import type { ProbeDefinition } from "../../core/types";
import { getCfInnerSandbox } from "../sandbox";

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
    touches?: ArrayLike<{ clientX: number; clientY: number }>;
    isTouch?: boolean;
  };
  const hasTouches = Boolean(pe.touches);
  const pt =
    hasTouches && pe.touches && pe.touches.length > 0 ? pe.touches[0] : pe;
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
    ["clickRelX", Math.floor(pt.clientX - rectX)],
    ["clickRelY", Math.floor(pt.clientY - rectY)],
    ["clientX", pe.clientX],
    ["clientY", pe.clientY],
    ["composed", pe.composed],
    ["ctrlKey", pe.ctrlKey],
    ["defaultPrevented", pe.defaultPrevented],
    ["detail", pe.detail],
    ["devicePixelRatio", window.devicePixelRatio],
    ["elementFromPoint", document.elementFromPoint(pt.clientX, pt.clientY)],
    ["eventPhase", pe.eventPhase],
    ["height", pe.height],
    ["innerHeight", window.innerHeight],
    ["innerWidth", window.innerWidth],
    ["isPrimary", pe.isPrimary],
    ["isTouch", hasTouches],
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

/** 4-bit Widget integrity audit matching #40[16] (fn_779) inside clean Turnstile sandbox */
export function runWidgetIntegrityAudit() {
  const { doc: sdoc, win: swin } = getCfInnerSandbox();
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
    const children = sdoc.body.children;
    if (children.length > 64) bitmask |= 1;
    for (let i = 0; i < Math.min(children.length, 64); i++) {
      const ch = children[i];
      if (ch instanceof swin.HTMLDivElement) {
        if (ch.id) pushBudgeted(divIds, ch.id);
        const st = ch.getAttribute("style");
        if (st) pushBudgeted(divStyles, st);
      }
    }
  } catch {
    bitmask |= 4;
  }

  try {
    const sheets = sdoc.styleSheets;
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
    keyframes,
    keyframesSample: keyframes.slice(0, 12),
    auditBitmask4: bitmask,
  };
}

/**
 * Exact inner-req10 fn_56280 / pc=57409 self-starting PoW Worker body:
 * - Inlines cfg directly so hashing starts immediately on Worker boot (zero onmessage round-trip)
 * - Uses crypto.subtle.digest("SHA-256", ...) with pure-JS UTF-8 SHA-256 fallback
 * - Uses do { ... } while (performance.now() < deadline) loop starting at random 0..9999 nonce
 */
function buildCfPowWorkerScript(cfg: { prefix: string; salt: string; budgetMs: number }): string {
  return `
var __cfg = ${JSON.stringify(cfg)};
(function () {
  var HEX = "0123456789abcdef";
  function sha256PureJs(str) {
    function add32(a, b) {
      var l = (a & 65535) + (b & 65535);
      return (l & 65535) | (((a >> 16) + (b >> 16) + (l >> 16)) << 16);
    }
    function rotr(x, n) { return (x << (32 - n)) | (x >>> n); }
    var utf8 = "";
    str = str.replace(/\\r\\n/g, "\\n");
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 128) utf8 += String.fromCharCode(c);
      else if (c < 2048) utf8 += String.fromCharCode((c >> 6) | 192) + String.fromCharCode((c & 63) | 128);
      else utf8 += String.fromCharCode((c >> 12) | 224) + String.fromCharCode(((c >> 6) & 63) | 128) + String.fromCharCode((c & 63) | 128);
    }
    var words = [];
    for (var b = 0; b < utf8.length * 8; b += 8) {
      words[b >> 5] |= (utf8.charCodeAt(b / 8) & 255) << (24 - (b % 32));
    }
    var bitLen = utf8.length * 8;
    var K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var W = new Array(64);
    words[bitLen >> 5] |= 0x80 << (24 - (bitLen % 32));
    words[(((bitLen + 64) >> 9) << 4) + 15] = bitLen;
    for (var j = 0; j < words.length; j += 16) {
      var a = H[0], b2 = H[1], c2 = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t = 0; t < 64; t++) {
        if (t < 16) W[t] = words[t + j];
        else {
          var s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
          var s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
          W[t] = add32(add32(add32(s1, W[t - 7]), s0), W[t - 16]);
        }
        var T1 = add32(add32(add32(add32(h, rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)), (e & f) ^ (~e & g)), K[t]), W[t]);
        var T2 = add32(rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), (a & b2) ^ (a & c2) ^ (b2 & c2));
        h = g; g = f; f = e; e = add32(d, T1); d = c2; c2 = b2; b2 = a; a = add32(T1, T2);
      }
      H[0]=add32(a,H[0]); H[1]=add32(b2,H[1]); H[2]=add32(c2,H[2]); H[3]=add32(d,H[3]);
      H[4]=add32(e,H[4]); H[5]=add32(f,H[5]); H[6]=add32(g,H[6]); H[7]=add32(h,H[7]);
    }
    var out = "";
    for (var p = 0; p < H.length * 4; p++) {
      out += HEX.charAt((H[p >> 2] >> (8 * (3 - (p % 4)) + 4)) & 15) + HEX.charAt((H[p >> 2] >> (8 * (3 - (p % 4)))) & 15);
    }
    return out;
  }
  var hasSubtle = typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function";
  var hashFn = hasSubtle
    ? async function (s) {
        var enc = new TextEncoder();
        var buf = await crypto.subtle.digest("SHA-256", enc.encode(s));
        var u8 = new Uint8Array(buf);
        var hex = "";
        for (var i = 0; i < u8.length; i++) hex += ("0" + u8[i].toString(16)).slice(-2);
        return hex;
      }
    : function (s) { return sha256PureJs(s); };
  function leadingZeroBits(hex) {
    var bits = 0;
    for (var i = 0; i < hex.length; i++) {
      var v = parseInt(hex.charAt(i), 16);
      if (v === 0) bits += 4;
      else return v < 2 ? bits + 3 : v < 4 ? bits + 2 : v < 8 ? bits + 1 : bits;
    }
    return bits;
  }
  (async function () {
    var deadline = performance.now() + __cfg.budgetMs;
    var iters = 0;
    var bestStr = "";
    var bestHex = "";
    var bestZeros = -1;
    var nonce = Math.floor(Math.random() * 1e4);
    do {
      var candidate = __cfg.prefix + "" + nonce++;
      var hex = await hashFn(candidate + __cfg.salt);
      var z = leadingZeroBits(hex);
      iters++;
      if (z > bestZeros) {
        bestStr = candidate;
        bestHex = hex;
        bestZeros = z;
      }
    } while (performance.now() < deadline);
    self.postMessage({ bestStr: bestStr, bestHex: bestHex, bestZeros: bestZeros, iters: iters });
  })();
})();
`;
}

/** Multi-Worker 100 ms SHA-256 PoW matching #40 (fn_56280 + pc=57409) */
export async function runMultiWorkerPow(sessionId: string, budgetMs = 100) {
  const workerCount = Math.min(
    32,
    Math.max(1, Math.ceil((navigator.hardwareConcurrency || 8) * 0.75))
  );
  // Exact 128-byte salt matching #40[3]
  const salt = ("revlab_cf_pow_salt_128b_" + "0123456789abcdef".repeat(7)).slice(0, 128);
  const prefix = `${sessionId}|${Date.now()}|0|`;
  const script = buildCfPowWorkerScript({ prefix, salt, budgetMs });
  const blob = new Blob([script], { type: "application/javascript" });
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
      salt,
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

export const probe: ProbeDefinition = {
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
  };
