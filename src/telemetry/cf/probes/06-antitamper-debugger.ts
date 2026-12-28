import type { ProbeDefinition } from "../../core/types";
import { createHiddenIframe } from "../../core/utils";

const WORKER_TIMING_4PT_SCRIPT = `
self.onmessage = function () {
  try {
    self.postMessage({ phase: 1, workerNow: performance.now() });
  } catch (_err) {}
  eval("debugger");
  self.postMessage({ phase: 2 });
};
`;

export const probe: ProbeDefinition = {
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
        const eventTrace: string[] = [];
        const rx = /revlab/;
        let currentRealm = "main";
        rx.toString = () => {
          if (currentRealm === "main") mainRegexTriggered = true;
          else iframeRegexTriggered = true;
          eventTrace.push(`${currentRealm}:rx`);
          return "rx_str";
        };
        const fnProbe = () => {};
        fnProbe.toString = () => {
          eventTrace.push(`${currentRealm}:fn`);
          return "fn_str";
        };

        // Trigger console.log(rx/fn) on both consoles
        for (const c of consoles) {
          currentRealm = c.tag;
          c.con.log("%c%s", "font-size:0;color:transparent", rx);
        }
        for (const c of consoles) {
          currentRealm = c.tag;
          c.con.log("%c%s", "font-size:0;color:transparent", fnProbe);
        }

        // Custom Error instance with name/message/stack getters across 11 console methods
        // Chrome formats Error instances via .name + .message on 9 methods (not count/countReset 2nd arg)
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
        const getterErr = new Error();
        Object.defineProperties(getterErr, {
          name: {
            get() {
              eventTrace.push("name", activeMethod);
              return "E";
            },
          },
          message: {
            get() {
              eventTrace.push("msg", activeMethod);
              return "M";
            },
          },
          stack: {
            get() {
              eventTrace.push("stack", activeMethod);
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
                fn.call(c.con, "\x00", getterErr);
              } else if (m === "dir") {
                fn.call(c.con, "", getterErr);
              } else {
                fn.call(c.con, "%c%d", "font-size:0;color:transparent", getterErr);
              }
            } catch {
              // ignore
            }
          }
        }
        activeMethod = "final";
        const finalName = getterErr.name;
        const finalMsg = getterErr.message;
        const finalStack = getterErr.stack;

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

        // Header 8 summary items + eventTrace (4 + 72 + 6 = 82) = 90 items matching CF #06[1]
        let v8ErrLen = 0;
        try {
          String.fromCodePoint(-1);
        } catch (e) {
          v8ErrLen = e instanceof Error ? e.message.length : 0;
        }
        const trace: Array<string | number> = [
          stackGetterTriggered ? "triggered" : "clean",
          String(finalName),
          String(finalMsg),
          String(finalStack),
          "rx_str",
          "fn_str",
          "revlab_a",
          v8ErrLen,
          ...eventTrace,
        ];

        // [2] DOM / global event listener anti-automation check (fn_516933)
        let domShadowCheck = "clean";
        try {
          let globalListenerFired = false;
          const onCheck = () => {
            globalListenerFired = true;
          };
          window.addEventListener("__playwright_global_listeners_check__", onCheck);
          try {
            document.replaceChild(document.documentElement, document.documentElement);
          } finally {
            await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
            window.removeEventListener("__playwright_global_listeners_check__", onCheck);
          }
          domShadowCheck = globalListenerFired ? "triggered" : "clean";
        } catch {
          domShadowCheck = "error";
        }

        // 6 Error variants x 2 realms ([7] 12 items, exact fn_56027)
        const errorVariantMatrix: Array<{ realm: string; variant: number; triggered: boolean }> = [];
        for (let v = 0; v < 6; v++) {
          for (const c of consoles) {
            let hit = false;
            const trigger = () => {
              hit = true;
              return "";
            };
            try {
              const e = new Error();
              let target: object = e;
              let getterFn: () => unknown = trigger;
              if (v === 1) {
                if (Reflect.deleteProperty(e, "stack")) {
                  const proto = Object.create(Error.prototype);
                  Object.setPrototypeOf(e, proto);
                  target = proto;
                }
              } else if (v === 2) {
                (e as unknown as Record<string, unknown>).join = trigger;
                getterFn = Array.prototype.toString;
              } else if (v === 3) {
                (e as unknown as Record<string, unknown>).join = trigger;
                getterFn = Array.prototype.toString.bind(e);
              } else if (v === 4) {
                getterFn = new Proxy(() => "", {
                  apply() {
                    return trigger();
                  },
                });
              } else if (v === 5) {
                Object.defineProperty(e, Symbol.toStringTag, {
                  get: trigger,
                  configurable: true,
                });
                getterFn = Object.prototype.toString;
              }
              Object.defineProperty(target, "stack", {
                get: getterFn,
                configurable: false,
                enumerable: false,
              });
              c.con.debug("%c%o", "font-size:0;color:transparent", e);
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

        // Cross-realm Error.prepareStackTrace check x 2 realms ([9] 2 items)
        const prepareStackTraceMatrix: Array<{ realm: string; triggered: boolean }> = [];
        for (const c of consoles) {
          let hit = false;
          const ErrCtor = (iw?.Error ?? Error) as ErrorConstructor & {
            prepareStackTrace?: (err: Error, frames: unknown) => unknown;
          };
          const prev = ErrCtor.prepareStackTrace;
          try {
            ErrCtor.prepareStackTrace = () => {
              hit = true;
              return "";
            };
            const e = new ErrCtor();
            c.con.debug(e);
          } catch {
            // ignore
          } finally {
            ErrCtor.prepareStackTrace = prev;
          }
          prepareStackTraceMatrix.push({ realm: c.tag, triggered: hit });
        }

        // Worker 4-point anti-DevTools debugger timing sample ([10], exact fn_167077 + fn_460827)
        let workerTiming: Array<number | null> | string = "skipped";
        let workerDebuggerPaused: boolean | null = null;
        if (typeof Worker !== "undefined") {
          const t0 = performance.now();
          const points: Array<number | null> = [t0, null, null, null];
          const blob = new Blob([WORKER_TIMING_4PT_SCRIPT], { type: "application/javascript" });
          const url = URL.createObjectURL(blob);
          try {
            await new Promise<void>((resolve) => {
              let settled = false;
              let gotFirst = false;
              let w: Worker | null = null;
              const finish = () => {
                if (settled) return;
                settled = true;
                window.clearTimeout(timer);
                if (w) {
                  try { w.terminate(); } catch { /* ignore */ }
                }
                resolve();
              };
              const timer = window.setTimeout(() => {
                if (gotFirst && points[3] === null) workerDebuggerPaused = true;
                finish();
              }, 1500);
              try {
                w = new Worker(url);
                w.onmessage = (ev: MessageEvent<{ phase?: number; workerNow?: number }>) => {
                  if (settled) return;
                  if (ev.data?.phase === 1) {
                    if (gotFirst) return;
                    gotFirst = true;
                    points[1] = performance.now();
                    points[2] = typeof ev.data.workerNow === "number" ? ev.data.workerNow : null;
                  } else if (ev.data?.phase === 2) {
                    workerDebuggerPaused = false;
                    points[3] = performance.now();
                    finish();
                  } else {
                    workerDebuggerPaused = null;
                    finish();
                  }
                };
                w.onerror = () => finish();
                w.postMessage(null);
              } catch (err) {
                workerTiming = `error:${String(err)}`;
                finish();
              }
            });
            if (typeof workerTiming !== "string" || workerTiming === "skipped") {
              workerTiming = points;
            }
          } finally {
            URL.revokeObjectURL(url);
          }
        }

        return {
          errorStackDebugTriggered: stackGetterTriggered,
          traceCount: trace.length,
          traceSample: trace.slice(0, 24),
          trace,
          domShadowCheck,
          mainRegexTriggered,
          iframeRegexTriggered,
          anchorIdTriggered,
          errorVariantsTriggeredCount: errorVariantMatrix.filter((x) => x.triggered).length,
          errorVariantMatrix,
          domCollectionMatrix,
          prepareStackTraceMatrix,
          workerDebuggerPaused,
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
  };
