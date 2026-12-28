import type { ProbeDefinition } from "../../core/types";
import { runInSharedEvalWorker } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#15",
    code: "#15",
    vendor: "cf",
    category: "runtime-matrices",
    title: "performance.memory 6×3 采样与 TrustedTypes / replaceState 策略",
    summary: "连续 6 轮采样 Chromium 堆内存（29 进制编码），并检验 srcdoc CSP eval 拦截、Trusted Types 3 位掩码与跨源 history.replaceState",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=163 · 6 字段",
    timeoutMs: 3000,
    async collect() {
      // Exact fn_678006 + fn_548596 + fn_567888:
      // 1) Sample performance.memory via prototype ownPropertyNames in BASE-29 (r84 = 29):
      //    3 immediate rounds + 3 rounds spaced 55ms apart via shared eval-Worker = 18 samples
      const perf = performance as Performance & {
        memory?: Record<string, unknown> & {
          totalJSHeapSize: number;
          usedJSHeapSize: number;
          jsHeapSizeLimit: number;
        };
      };
      const hasMemory = Boolean(perf.memory);
      const memoryBase29: string[] = [];
      if (perf.memory) {
        const memProto = Object.getPrototypeOf(perf.memory);
        const memKeys = memProto
          ? Object.getOwnPropertyNames(memProto).filter((k) => k !== "constructor")
          : ["totalJSHeapSize", "usedJSHeapSize", "jsHeapSizeLimit"];
        const sampleOnce = () => {
          if (!perf.memory) return;
          for (const k of memKeys) {
            const v = perf.memory[k];
            if (typeof v === "number") {
              memoryBase29.push(v.toString(29));
            }
          }
        };
        // 3 immediate bursts (fn_678006@681757-681765)
        sampleOnce();
        sampleOnce();
        sampleOnce();
        // 3 more rounds via shared eval-Worker 55ms timer (fn_567888@568005)
        for (let step = 0; step < 3; step++) {
          sampleOnce();
          if (step < 2) {
            try {
              await runInSharedEvalWorker(
                'setTimeout(function(){ reply(1); }, 55);',
                null,
                500
              );
            } catch {
              await new Promise<void>((r) => window.setTimeout(r, 55));
            }
          }
        }
      }

      // 2) Exact fn_678006: iframe #1 (srcdoc CSP with script[nonce] + inline default TrustedTypes policy -> eval("this"))
      const hasTrustedTypes = Boolean(
        (window as unknown as { trustedTypes?: { createPolicy?: unknown } }).trustedTypes
          ?.createPolicy
      );

      let srcdocCspEvalBlocked: string = "pending";
      const pageNonce =
        (document.querySelector("script[nonce]") as HTMLScriptElement | null)?.nonce ||
        document.querySelector("script[nonce]")?.getAttribute("nonce") ||
        "";
      const cspContent = pageNonce
        ? `script-src 'nonce-${pageNonce}'`
        : "script-src 'unsafe-inline'";
      const nonceAttr = pageNonce ? ` nonce="${pageNonce}"` : "";

      const cspIframe = document.createElement("iframe");
      cspIframe.height = "0";
      cspIframe.width = "0";
      cspIframe.srcdoc =
        `<html><meta http-equiv="content-security-policy" content="${cspContent}">` +
        `<script${nonceAttr}>if(window.trustedTypes&&window.trustedTypes.createPolicy){try{window.trustedTypes.createPolicy('default',{createScript:function(s){return s;}})}catch(e){}}</script>`;
      document.body.appendChild(cspIframe);
      try {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 1000);
          cspIframe.onload = () => {
            window.clearTimeout(timer);
            resolve();
          };
          cspIframe.onerror = () => {
            window.clearTimeout(timer);
            resolve();
          };
        });
        const iw = cspIframe.contentWindow as (Window & typeof globalThis) | null;
        if (iw) {
          try {
            iw.eval("this");
            srcdocCspEvalBlocked = "eval_allowed";
          } catch {
            srcdocCspEvalBlocked = "blocked_by_csp_or_tt";
          }
        }
      } finally {
        cspIframe.remove();
      }

      // 3) Exact fn_678006@681817 + fn_672315/fn_57013/fn_649142:
      //    Child iframe with require-trusted-types-for 'script' (inherited from CF inner HTML CSP)
      //    -> register default policy with 3 bitmask callbacks -> test innerHTML / eval("0") / script.src
      let ttMask = 0;
      {
        const ttIframe = document.createElement("iframe");
        ttIframe.height = "0";
        ttIframe.width = "0";
        ttIframe.style.display = "none";
        ttIframe.srcdoc =
          '<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="require-trusted-types-for \'script\'"></head><body></body></html>';
        document.body.appendChild(ttIframe);
        try {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(resolve, 1000);
            ttIframe.onload = () => {
              window.clearTimeout(timer);
              resolve();
            };
          });
          const iw = ttIframe.contentWindow as
            | (Window &
                typeof globalThis & {
                  trustedTypes?: {
                    createPolicy?: (
                      name: string,
                      rules: {
                        createHTML: () => string;
                        createScript: () => string;
                        createScriptURL: () => string;
                      }
                    ) => unknown;
                  };
                })
            | null;
          const idoc = ttIframe.contentDocument || iw?.document || null;
          if (!idoc) {
            ttMask = -1;
          } else {
            const tt = iw?.trustedTypes;
            if (tt && typeof tt.createPolicy === "function") {
              try {
                tt.createPolicy("default", {
                  createHTML() {
                    ttMask |= 1;
                    return "";
                  },
                  createScript() {
                    ttMask |= 2;
                    return "";
                  },
                  createScriptURL() {
                    ttMask |= 4;
                    return "about:blank";
                  },
                });
              } catch {
                // default policy may already exist
              }
            }
            try {
              const d = idoc.createElement("div");
              d.innerHTML = "<b>t</b>";
            } catch {
              ttMask |= 1;
            }
            try {
              iw?.eval("0");
            } catch {
              ttMask |= 2;
            }
            try {
              const sc = idoc.createElement("script");
              sc.src = "data:,0";
            } catch {
              ttMask |= 4;
            }
          }
        } finally {
          if (document.body.contains(ttIframe)) {
            document.body.removeChild(ttIframe);
          }
        }
      }

      // 4) Exact fn_678006@679139: cross-origin history.replaceState security check
      let crossOriginReplaceState = "pending";
      const prevHref = document.location.href;
      try {
        window.history.replaceState({}, "", "https://example.org/");
        window.history.replaceState({}, "", prevHref);
        crossOriginReplaceState = "unexpectedly_allowed";
      } catch {
        crossOriginReplaceState = "blocked_security_error";
      }

      return {
        hasPerformanceMemory: hasMemory,
        memoryBase29Samples18: memoryBase29,
        memoryCurrentMB: perf.memory
          ? {
              usedMB: Math.round((perf.memory.usedJSHeapSize / 1048576) * 10) / 10,
              totalMB: Math.round((perf.memory.totalJSHeapSize / 1048576) * 10) / 10,
              limitMB: Math.round((perf.memory.jsHeapSizeLimit / 1048576) * 10) / 10,
            }
          : null,
        srcdocCspEvalStatus: srcdocCspEvalBlocked,
        hasTrustedTypes,
        trustedTypesEnforcementMask: ttMask,
        crossOriginReplaceState,
      };
    },
    formatPreview(data) {
      const d = data as {
        memoryCurrentMB?: { usedMB: number } | null;
        trustedTypesEnforcementMask?: number;
        crossOriginReplaceState?: string;
      };
      const mem = d.memoryCurrentMB ? `${d.memoryCurrentMB.usedMB}MB` : "no-mem";
      return `heap=${mem} · TTmask=${d.trustedTypesEnforcementMask} · replaceState=${d.crossOriginReplaceState === "blocked_security_error" ? "OK" : "WARN"}`;
    },
  };
