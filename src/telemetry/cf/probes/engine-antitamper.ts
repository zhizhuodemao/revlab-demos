import type { ProbeDefinition } from "../../core/types";
import {
  createHiddenIframe,
  float64ToUint32Pair,
  runInWorker,
} from "../../core/utils";

// 11 pure-JS polyfills matching #12 (fn_692760)
const acoshPoly = (x: number) => Math.log(x + Math.sqrt(x * x - 1));
const asinhPoly = (x: number) => Math.log(x + Math.sqrt(x * x + 1));
const atanhPoly = (x: number) => Math.log((1 + x) / (1 - x)) / 2;
const cbrtPoly = (x: number) => {
  const y = Math.pow(Math.abs(x), 1 / 3);
  return x < 0 ? -y : y;
};
const coshPoly = (x: number) => (Math.exp(x) + Math.exp(-x)) / 2;
const expm1Poly = (x: number) => Math.exp(x) - 1;
const hypotPoly = (...args: number[]) => {
  let sum = 0;
  for (let i = 0; i < args.length; i++) sum += args[i] * args[i];
  return Math.sqrt(sum);
};
const log1pPoly = (x: number) => Math.log(1 + x);
const log10Poly = (x: number) => Math.log(x) * Math.LOG10E;
const sinhPoly = (x: number) => (Math.exp(x) - Math.exp(-x)) / 2;
const tanhPoly = (x: number) => {
  const a = Math.exp(x);
  const b = Math.exp(-x);
  return a === Infinity ? 1 : b === Infinity ? -1 : (a - b) / (a + b);
};

function evaluate184MathExpressions(): string[] {
  const C = 0.113042321233;
  const F = 2.8248473629977284e38;
  const exprs: Array<() => number> = [
    () => Math.acos(C),
    () => Math.acos(Math.SQRT1_2),
    () => Math.acosh(1e308),
    () => acoshPoly(1e308),
    () => Math.acosh(Math.PI),
    () => acoshPoly(Math.PI),
    () => Math.acosh(Math.SQRT2),
    () => acoshPoly(Math.SQRT2),
    () => Math.asin(C),
    () => Math.asinh(1e300),
    () => asinhPoly(1e300),
    () => Math.asinh(Math.PI),
    () => asinhPoly(Math.PI),
    () => Math.atan(2),
    () => Math.atan(Math.PI),
    () => Math.atanh(0.5),
    () => atanhPoly(0.5),
    () => Math.atan2(1e-310, 2),
    () => Math.atan2(Math.PI, 2),
    () => Math.cbrt(100),
    () => cbrtPoly(100),
    () => Math.cbrt(Math.PI),
    () => cbrtPoly(Math.PI),
    () => Math.cos(1e251),
    () => Math.cos(1e140),
    () => Math.cos(1000000000000),
    () => Math.cos(1e130),
    () => Math.cos(1e272),
    () => Math.cos(1),
    () => Math.cos(1e284),
    () => Math.cos(1e75),
    () => Math.cos(C),
    () => Math.cos(Math.PI),
    () => Math.cos(F),
    () => Math.cos(-1e308),
    () => Math.cos(13 * Math.E),
    () => Math.cos(Math.E * 57),
    () => Math.cos(Math.LN2 * 21),
    () => Math.cos(Math.LN2 * 51),
    () => Math.cos(Math.LOG2E * 21),
    () => Math.cos(Math.SQRT2 * 25),
    () => Math.cos(50 * Math.SQRT1_2),
    () => Math.cos(21 * Math.SQRT1_2),
    () => Math.cos(Math.LOG10E * 17),
    () => Math.cos(Math.LOG10E * 2),
    () => Math.cosh(1),
    () => coshPoly(1),
    () => Math.cosh(Math.PI),
    () => coshPoly(Math.PI),
    () => Math.cosh(Math.LOG2E * 492),
    () => coshPoly(Math.LOG2E * 492),
    () => Math.cosh(502 * Math.SQRT2),
    () => coshPoly(502 * Math.SQRT2),
    () => Math.expm1(1),
    () => expm1Poly(1),
    () => Math.expm1(Math.PI),
    () => expm1Poly(Math.PI),
    () => Math.exp(C),
    () => Math.exp(Math.PI),
    () => Math.hypot(1, 2, 3, 4, 5, 6),
    () => hypotPoly(1, 2, 3, 4, 5, 6),
    () => Math.hypot(F, F),
    () => hypotPoly(F, F),
    () => Math.hypot(2 * Math.E, -100),
    () => hypotPoly(2 * Math.E, -100),
    () => Math.hypot(6 * Math.PI, -100),
    () => hypotPoly(6 * Math.PI, -100),
    () => Math.hypot(Math.LN2 * 2, -100),
    () => hypotPoly(Math.LN2 * 2, -100),
    () => Math.hypot(Math.LOG2E, -100),
    () => hypotPoly(Math.LOG2E, -100),
    () => Math.hypot(Math.SQRT2, -100),
    () => hypotPoly(Math.SQRT2, -100),
    () => Math.hypot(Math.SQRT1_2, -100),
    () => hypotPoly(Math.SQRT1_2, -100),
    () => Math.hypot(Math.LOG10E * 2, -100),
    () => hypotPoly(Math.LOG10E * 2, -100),
    () => Math.log(C),
    () => Math.log(Math.PI),
    () => Math.log1p(C),
    () => log1pPoly(C),
    () => Math.log1p(Math.PI),
    () => log1pPoly(Math.PI),
    () => Math.log10(C),
    () => log10Poly(C),
    () => Math.log10(Math.PI),
    () => log10Poly(Math.PI),
    () => Math.log10(Math.E),
    () => log10Poly(Math.E),
    () => Math.log10(34 * Math.E),
    () => log10Poly(34 * Math.E),
    () => Math.log10(Math.LN2),
    () => log10Poly(Math.LN2),
    () => Math.log10(11 * Math.LN2),
    () => log10Poly(11 * Math.LN2),
    () => Math.log10(Math.LOG2E),
    () => log10Poly(Math.LOG2E),
    () => Math.log10(Math.LOG2E * 43),
    () => log10Poly(Math.LOG2E * 43),
    () => Math.log10(Math.LOG10E),
    () => log10Poly(Math.LOG10E),
    () => Math.log10(7 * Math.LOG10E),
    () => log10Poly(7 * Math.LOG10E),
    () => Math.log10(Math.SQRT1_2),
    () => log10Poly(Math.SQRT1_2),
    () => Math.log10(2 * Math.SQRT1_2),
    () => log10Poly(2 * Math.SQRT1_2),
    () => Math.log10(Math.SQRT2),
    () => log10Poly(Math.SQRT2),
    () => Math.sin(1e251),
    () => Math.sin(1e140),
    () => Math.sin(1000000000000),
    () => Math.sin(1e130),
    () => Math.sin(1e272),
    () => Math.sin(1),
    () => Math.sin(1e284),
    () => Math.sin(1e75),
    () => Math.sin(F),
    () => Math.sin(Math.PI),
    () => Math.sin(Math.E * 39),
    () => Math.sin(Math.LN2 * 35),
    () => Math.sin(110 * Math.LOG2E),
    () => Math.sin(Math.LOG10E * 7),
    () => Math.sin(35 * Math.SQRT1_2),
    () => Math.sin(21 * Math.SQRT2),
    () => Math.sinh(1),
    () => sinhPoly(1),
    () => Math.sinh(Math.PI),
    () => sinhPoly(Math.PI),
    () => Math.sinh(Math.E),
    () => sinhPoly(Math.E),
    () => Math.sinh(Math.LN2),
    () => sinhPoly(Math.LN2),
    () => Math.sinh(Math.LOG2E),
    () => sinhPoly(Math.LOG2E),
    () => Math.sinh(Math.LOG2E * 492),
    () => sinhPoly(Math.LOG2E * 492),
    () => Math.sinh(Math.LOG10E),
    () => sinhPoly(Math.LOG10E),
    () => Math.sinh(Math.SQRT1_2),
    () => sinhPoly(Math.SQRT1_2),
    () => Math.sinh(Math.SQRT2),
    () => sinhPoly(Math.SQRT2),
    () => Math.sinh(502 * Math.SQRT2),
    () => sinhPoly(502 * Math.SQRT2),
    () => Math.sqrt(C),
    () => Math.sqrt(Math.PI),
    () => Math.tan(1e251),
    () => Math.tan(1e140),
    () => Math.tan(1000000000000),
    () => Math.tan(1e130),
    () => Math.tan(1e272),
    () => Math.tan(1),
    () => Math.tan(1e284),
    () => Math.tan(1e75),
    () => Math.tan(-1e308),
    () => Math.tan(Math.PI),
    () => Math.tan(Math.E * 6),
    () => Math.tan(6 * Math.LN2),
    () => Math.tan(Math.LOG2E * 10),
    () => Math.tan(17 * Math.SQRT2),
    () => Math.tan(34 * Math.SQRT1_2),
    () => Math.tan(10 * Math.LOG10E),
    () => Math.tanh(0.5),
    () => tanhPoly(0.5),
    () => Math.tanh(0.7),
    () => tanhPoly(0.7),
    () => Math.tanh(0.8),
    () => tanhPoly(0.8),
    () => Math.tanh(0.9),
    () => tanhPoly(0.9),
    () => Math.tanh(C),
    () => tanhPoly(C),
    () => Math.tanh(Math.PI),
    () => tanhPoly(Math.PI),
    () => Math.pow(C, -100),
    () => Math.pow(Math.PI, -100),
    () => Math.pow(Math.E, -100),
    () => Math.pow(Math.LN2, -100),
    () => Math.pow(Math.LN10, -100),
    () => Math.pow(Math.LOG2E, -100),
    () => Math.pow(Math.LOG10E, -100),
    () => Math.pow(Math.SQRT1_2, -100),
    () => Math.pow(Math.SQRT2, -100),
  ];

  return exprs.map((fn) => {
    try {
      return String(fn());
    } catch (err) {
      return String(err);
    }
  });
}

const WORKER_TIMING_4PT_SCRIPT = `
self.onmessage = function () {
  var tWorker = performance.now();
  self.postMessage({ phase: 1, workerNow: tWorker });
};
`;

export const CF_ENGINE_ANTITAMPER_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#06",
    code: "#06",
    vendor: "cf",
    category: "engine-antitamper",
    title: "控制台、对象描述符与运行时反调试矩阵（90 项轨迹）",
    summary: "在主窗口与隔离 iframe 双端测试 console 方法 getter 触发轨迹、Error 变形、DOM 集合 length getter 与独立 Worker 4 点计时",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=228 · 11 字段（含 90 项轨迹）",
    timeoutMs: 3000,
    async collect() {
      const iframe = createHiddenIframe();
      try {
        const iw = iframe.contentWindow as (Window & typeof globalThis) | null;
        const idoc = iframe.contentDocument;
        const consoles: Array<{ tag: string; con: Console }> = [
          { tag: "main", con: console },
        ];
        if (iw?.console) consoles.push({ tag: "iframe", con: iw.console });

        // [0] Error stack getter via console.debug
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

        // RegExp + Function custom toString probe
        let mainRegexTriggered = false;
        let iframeRegexTriggered = false;
        const trace: string[] = [];
        const rx = /revlab/;
        rx.toString = () => {
          trace.push("rx_toString");
          return "rx";
        };
        const fnProbe = () => {};
        fnProbe.toString = () => {
          trace.push("fn_toString");
          return "fn";
        };

        // Trigger console.log(rx/fn) on both consoles
        let currentRealm = "main";
        rx.toString = () => {
          if (currentRealm === "main") mainRegexTriggered = true;
          else iframeRegexTriggered = true;
          trace.push(`${currentRealm}:rx`);
          return "";
        };
        for (const c of consoles) {
          currentRealm = c.tag;
          c.con.log("%c%s", "font-size:0;color:transparent", rx);
        }
        for (const c of consoles) {
          currentRealm = c.tag;
          c.con.log("%c%s", "font-size:0;color:transparent", fnProbe);
        }

        // Custom Error object with name/message/stack getters across 11 console methods
        const consoleMethods = [
          "count",
          "countReset",
          "debug",
          "dir",
          "dirxml",
          "error",
          "info",
          "log",
          "table",
          "trace",
          "warn",
        ] as const;

        let activeMethod = "init";
        const getterObj: Record<string, unknown> = {};
        Object.defineProperties(getterObj, {
          name: {
            get() {
              trace.push(`name:${activeMethod}`);
              return "E";
            },
          },
          message: {
            get() {
              trace.push(`msg:${activeMethod}`);
              return "M";
            },
          },
          stack: {
            get() {
              trace.push(`stack:${activeMethod}`);
              return "S";
            },
          },
        });

        for (const m of consoleMethods) {
          activeMethod = m;
          for (const c of consoles) {
            const fn = c.con[m] as ((...args: unknown[]) => void) | undefined;
            if (typeof fn !== "function") continue;
            try {
              if (m === "count" || m === "countReset") {
                fn.call(c.con, "\x00", getterObj);
              } else if (m === "dir") {
                fn.call(c.con, "", getterObj);
              } else {
                fn.call(c.con, "%c%s", "font-size:0;color:transparent", getterObj);
              }
            } catch {
              // ignore
            }
          }
        }
        activeMethod = "final";
        void getterObj.name;
        void getterObj.message;
        void getterObj.stack;

        // Anchor id getter check
        let anchorIdTriggered = false;
        const aEl = document.createElement("a");
        Object.defineProperty(aEl, "id", {
          get() {
            anchorIdTriggered = true;
            return "revlab_a";
          },
        });
        for (const c of consoles) {
          c.con.log("%c", "font-size:0", aEl);
        }

        // 6 Error variants x 2 realms ([7] 12 items)
        const errorVariantMatrix: Array<{ realm: string; variant: number; triggered: boolean }> = [];
        for (let v = 0; v < 6; v++) {
          for (const c of consoles) {
            let hit = false;
            try {
              let obj: unknown;
              if (v === 0) {
                const e = new Error();
                Object.defineProperty(e, "stack", { get() { hit = true; return ""; } });
                obj = e;
              } else if (v === 1) {
                const e = Object.create(Error.prototype);
                Object.defineProperty(e, "stack", { get() { hit = true; return ""; } });
                obj = e;
              } else if (v === 2) {
                const arr: unknown[] = [];
                arr.toString = () => { hit = true; return ""; };
                obj = arr;
              } else if (v === 3) {
                const b = (() => {}).bind(null);
                Object.defineProperty(b, "toString", { get() { hit = true; return () => ""; } });
                obj = b;
              } else if (v === 4) {
                obj = new Proxy(() => {}, {
                  apply() { hit = true; return undefined; },
                });
              } else {
                const o = {};
                Object.defineProperty(o, Symbol.toStringTag, { get() { hit = true; return "X"; } });
                obj = o;
              }
              c.con.debug(obj);
            } catch {
              // ignore
            }
            errorVariantMatrix.push({ realm: c.tag, variant: v, triggered: hit });
          }
        }

        // 3 DOM collections x 2 realms ([8] 6 items)
        const domCollectionMatrix: Array<{ realm: string; prop: string; triggered: boolean }> = [];
        for (const prop of ["childNodes", "classList", "children"] as const) {
          for (const c of consoles) {
            let hit = false;
            const d = (c.tag === "iframe" && idoc ? idoc : document).createElement("div");
            try {
              const col = d[prop];
              Object.defineProperty(col, "length", {
                get() {
                  hit = true;
                  return 0;
                },
              });
              c.con.debug(col);
            } catch {
              // ignore
            }
            domCollectionMatrix.push({ realm: c.tag, prop, triggered: hit });
          }
        }

        // Worker 4-point timing sample ([10])
        const tMainStart = performance.now();
        let workerTiming: number[] | string = "skipped";
        try {
          const wRes = await runInWorker<{ workerNow: number }>(
            WORKER_TIMING_4PT_SCRIPT,
            null,
            1500
          );
          const tMainFirst = performance.now();
          const tMainDone = performance.now();
          workerTiming = [
            Math.round(tMainStart * 100) / 100,
            Math.round(tMainFirst * 100) / 100,
            Math.round(wRes.workerNow * 100) / 100,
            Math.round(tMainDone * 100) / 100,
          ];
        } catch (err) {
          workerTiming = `error:${String(err)}`;
        }

        return {
          errorStackDebugTriggered: stackGetterTriggered,
          traceCount: trace.length,
          traceSample: trace.slice(0, 24),
          mainRegexTriggered,
          iframeRegexTriggered,
          anchorIdTriggered,
          errorVariantsTriggeredCount: errorVariantMatrix.filter((x) => x.triggered).length,
          errorVariantMatrix,
          domCollectionMatrix,
          worker4PointTimingMs: workerTiming,
        };
      } finally {
        iframe.remove();
      }
    },
    formatPreview(data) {
      const d = data as { traceCount?: number; errorStackDebugTriggered?: boolean; errorVariantsTriggeredCount?: number };
      return `trace=${d.traceCount} · errStack=${d.errorStackDebugTriggered} · variantsHit=${d.errorVariantsTriggeredCount}/12`;
    },
  },
  {
    id: "cf:#12",
    code: "#12",
    vendor: "cf",
    category: "engine-antitamper",
    title: "IEEE-754 浮点精度（184 表达式）、NaN 符号位与变换矩阵",
    summary: "原样求值 130 项原生 Math + 54 项纯 JS Polyfill（共 184 项），并读取 Float32 NaN 高字节（ARM64=127 / x86=255）及 DOMMatrix/Canvas 浮点位模式",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=179 · 5 字段（184 表达式）",
    collect() {
      const math184 = evaluate184MathExpressions();
      const f32 = new Float32Array(1);
      f32[0] = Infinity - Infinity;
      const nanTopByte = new Uint32Array(f32.buffer)[0] >>> 24;

      let domMatrixBits: [number, number] | null = null;
      if (typeof DOMMatrix !== "undefined") {
        const m = new DOMMatrix().rotate(45.5);
        domMatrixBits = float64ToUint32Pair(m.b);
      }

      let canvasTransformBits: [number, number] | null = null;
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (ctx && typeof ctx.getTransform === "function") {
        ctx.rotate(2.5);
        canvasTransformBits = float64ToUint32Pair(ctx.getTransform().b);
      }

      return {
        expressionCount: math184.length,
        atanPiSample: math184[14],
        nanTopByte,
        nanArchGuess: nanTopByte === 127 ? "ARM64 (0x7fc00000)" : nanTopByte === 255 ? "x86-64 (0xffc00000)" : `Other (${nanTopByte})`,
        domMatrixRotate45_5_b_u32Pair: domMatrixBits,
        canvasRotate2_5_b_u32Pair: canvasTransformBits,
        math184,
      };
    },
    formatPreview(data) {
      const d = data as { expressionCount?: number; nanTopByte?: number; nanArchGuess?: string };
      return `${d.expressionCount} exprs · NaN=${d.nanTopByte} (${d.nanArchGuess})`;
    },
  },
  {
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
  },
];
