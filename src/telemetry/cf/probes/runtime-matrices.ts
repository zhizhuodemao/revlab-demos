import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

interface ApiTarget {
  label: string;
  expectedName: string;
  isCtor: boolean;
  resolve: () => unknown;
}

function getProtoMethod(ctor: unknown, prop: string): unknown {
  if (!ctor || typeof ctor !== "function") return undefined;
  const proto = (ctor as { prototype?: Record<string, unknown> }).prototype;
  return proto ? proto[prop] : undefined;
}

function getOwnOrProtoGetter(ctor: unknown, prop: string, fallbackObj?: object): unknown {
  if (ctor && typeof ctor === "function") {
    const proto = (ctor as { prototype?: object }).prototype;
    if (proto) {
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (desc?.get) return desc.get;
    }
  }
  if (fallbackObj) {
    const desc = Object.getOwnPropertyDescriptor(fallbackObj, prop);
    if (desc?.get) return desc.get;
  }
  return undefined;
}

function build130MethodTargets(): ApiTarget[] {
  const g = globalThis as Record<string, unknown>;
  const m = (ctorName: string, prop: string): ApiTarget => ({
    label: `${ctorName}.prototype.${prop}`,
    expectedName: prop,
    isCtor: false,
    resolve: () => getProtoMethod(g[ctorName], prop),
  });
  const s = (label: string, expectedName: string, resolve: () => unknown, isCtor = false): ApiTarget => ({
    label,
    expectedName,
    isCtor,
    resolve,
  });
  const winMethod = (prop: string): ApiTarget => ({
    label: `Window.prototype.${prop}`,
    expectedName: prop,
    isCtor: false,
    resolve: () => getProtoMethod(g.Window, prop) ?? g[prop],
  });

  return [
    m("CanvasGradient", "addColorStop"),
    m("CanvasRenderingContext2D", "arc"),
    m("CanvasRenderingContext2D", "beginPath"),
    m("CanvasRenderingContext2D", "bezierCurveTo"),
    m("CanvasRenderingContext2D", "createRadialGradient"),
    m("CanvasRenderingContext2D", "ellipse"),
    m("CanvasRenderingContext2D", "fill"),
    m("CanvasRenderingContext2D", "fillText"),
    m("CanvasRenderingContext2D", "getImageData"),
    m("CanvasRenderingContext2D", "moveTo"),
    m("CanvasRenderingContext2D", "quadraticCurveTo"),
    m("CanvasRenderingContext2D", "stroke"),
    m("CanvasRenderingContext2D", "strokeText"),
    s("console.count", "count", () => console.count),
    s("console.countReset", "countReset", () => console.countReset),
    s("console.debug", "debug", () => console.debug),
    s("console.dir", "dir", () => console.dir),
    s("console.dirxml", "dirxml", () => console.dirxml),
    s("console.error", "error", () => console.error),
    s("console.info", "info", () => console.info),
    s("console.log", "log", () => console.log),
    s("console.table", "table", () => console.table),
    s("console.trace", "trace", () => console.trace),
    s("console.warn", "warn", () => console.warn),
    m("Crypto", "getRandomValues"),
    m("Crypto", "randomUUID"),
    s("CSS.supports", "supports", () => (g.CSS as { supports?: unknown } | undefined)?.supports),
    m("Date", "getTimezoneOffset"),
    s("document.fonts.check", "check", () => document.fonts?.check),
    m("Document", "createElement"),
    m("Document", "hasFocus"),
    m("Document", "querySelector"),
    m("Document", "querySelectorAll"),
    m("Element", "attachShadow"),
    m("Element", "getBoundingClientRect"),
    m("Element", "setAttribute"),
    m("Error", "toString"),
    s("eval", "eval", () => g.eval),
    m("EventTarget", "addEventListener"),
    m("EventTarget", "dispatchEvent"),
    m("EventTarget", "removeEventListener"),
    s("fetch", "fetch", () => g.fetch),
    m("Function", "apply"),
    m("Function", "bind"),
    m("Function", "toString"),
    m("GPU", "requestAdapter"),
    m("HTMLCanvasElement", "getContext"),
    m("HTMLCanvasElement", "toDataURL"),
    m("HTMLElement", "attachShadow"),
    m("HTMLElement", "click"),
    m("HTMLElement", "querySelector"),
    m("HTMLElement", "querySelectorAll"),
    m("HTMLMediaElement", "canPlayType"),
    s("Intl.DateTimeFormat.prototype.resolvedOptions", "resolvedOptions", () => Intl.DateTimeFormat.prototype.resolvedOptions),
    m("Keyboard", "getLayoutMap"),
    m("MediaCapabilities", "decodingInfo"),
    m("MediaDevices", "enumerateDevices"),
    s("MediaSource.isTypeSupported", "isTypeSupported", () => (g.MediaSource as { isTypeSupported?: unknown } | undefined)?.isTypeSupported),
    m("MutationObserver", "observe"),
    m("Navigator", "getBattery"),
    m("Navigator", "getGamepads"),
    m("Navigator", "sendBeacon"),
    m("NavigatorUAData", "getHighEntropyValues"),
    m("NavigatorUAData", "toJSON"),
    m("Node", "appendChild"),
    m("Node", "removeChild"),
    s("Object.defineProperty", "defineProperty", () => Object.defineProperty),
    s("Object.getOwnPropertyNames", "getOwnPropertyNames", () => Object.getOwnPropertyNames),
    m("Object", "toString"),
    m("Performance", "getEntries"),
    m("Performance", "getEntriesByType"),
    m("Performance", "mark"),
    m("Performance", "now"),
    m("Permissions", "query"),
    m("ReadableStream", "pipeTo"),
    m("RTCPeerConnection", "createDataChannel"),
    m("RTCPeerConnection", "createOffer"),
    m("RTCPeerConnection", "setLocalDescription"),
    s("RTCRtpReceiver.getCapabilities", "getCapabilities", () => (g.RTCRtpReceiver as { getCapabilities?: unknown } | undefined)?.getCapabilities),
    m("SpeechSynthesis", "getVoices"),
    m("Storage", "getItem"),
    m("Storage", "removeItem"),
    m("Storage", "setItem"),
    s("String.fromCodePoint", "fromCodePoint", () => String.fromCodePoint),
    m("String", "charAt"),
    m("String", "charCodeAt"),
    m("String", "includes"),
    m("String", "indexOf"),
    m("String", "toString"),
    s("structuredClone", "structuredClone", () => g.structuredClone),
    m("SubtleCrypto", "digest"),
    s("Summarizer.availability", "availability", () => (g.Summarizer as { availability?: unknown } | undefined)?.availability),
    m("TrustedTypePolicy", "createHTML"),
    m("TrustedTypePolicy", "createScript"),
    m("TrustedTypePolicy", "createScriptURL"),
    m("TrustedTypePolicyFactory", "createPolicy"),
    s("URL.createObjectURL", "createObjectURL", () => URL.createObjectURL),
    s("URL.revokeObjectURL", "revokeObjectURL", () => URL.revokeObjectURL),
    m("WebGL2RenderingContext", "bufferData"),
    m("WebGL2RenderingContext", "getExtension"),
    m("WebGL2RenderingContext", "getParameter"),
    m("WebGL2RenderingContext", "getShaderPrecisionFormat"),
    m("WebGL2RenderingContext", "getSupportedExtensions"),
    m("WebGL2RenderingContext", "readPixels"),
    m("WebGLRenderingContext", "bufferData"),
    m("WebGLRenderingContext", "getExtension"),
    m("WebGLRenderingContext", "getParameter"),
    m("WebGLRenderingContext", "getShaderPrecisionFormat"),
    m("WebGLRenderingContext", "getSupportedExtensions"),
    m("WebGLRenderingContext", "readPixels"),
    winMethod("cancelAnimationFrame"),
    winMethod("clearTimeout"),
    winMethod("matchMedia"),
    winMethod("postMessage"),
    winMethod("requestAnimationFrame"),
    winMethod("setInterval"),
    winMethod("setTimeout"),
    m("Worker", "terminate"),
    m("XMLHttpRequest", "open"),
    m("XMLHttpRequest", "send"),
    s("AudioContext", "AudioContext", () => g.AudioContext, true),
    s("BigInt", "BigInt", () => g.BigInt, true),
    s("Blob", "Blob", () => g.Blob, true),
    s("BroadcastChannel", "BroadcastChannel", () => g.BroadcastChannel, true),
    s("FontFace", "FontFace", () => g.FontFace, true),
    s("OfflineAudioContext", "OfflineAudioContext", () => g.OfflineAudioContext, true),
    s("PerformanceObserver", "PerformanceObserver", () => g.PerformanceObserver, true),
    s("Proxy", "Proxy", () => g.Proxy, true),
    s("RTCPeerConnection", "RTCPeerConnection", () => g.RTCPeerConnection, true),
    s("Worker", "Worker", () => g.Worker, true),
  ];
}

function build56GetterTargets(): ApiTarget[] {
  const g = globalThis as Record<string, unknown>;
  const gt = (ctorName: string, prop: string, fallbackObj?: object): ApiTarget => ({
    label: `${ctorName}.prototype.${prop}`,
    expectedName: `get ${prop}`,
    isCtor: false,
    resolve: () => getOwnOrProtoGetter(g[ctorName], prop, fallbackObj),
  });

  return [
    gt("Document", "activeElement"),
    gt("Document", "fonts"),
    gt("Document", "hidden"),
    gt("Document", "visibilityState"),
    gt("Element", "clientHeight"),
    gt("Element", "clientWidth"),
    gt("HTMLElement", "offsetHeight"),
    gt("HTMLElement", "offsetWidth"),
    gt("KeyboardEvent", "code"),
    gt("KeyboardEvent", "key"),
    gt("MessageEvent", "data"),
    gt("MessageEvent", "origin"),
    gt("MessageEvent", "source"),
    gt("MouseEvent", "clientX"),
    gt("MouseEvent", "clientY"),
    gt("MouseEvent", "screenX"),
    gt("MouseEvent", "screenY"),
    gt("Navigator", "appVersion"),
    gt("Navigator", "connection"),
    gt("Navigator", "cookieEnabled"),
    gt("Navigator", "deviceMemory"),
    gt("Navigator", "hardwareConcurrency"),
    gt("Navigator", "language"),
    gt("Navigator", "languages"),
    gt("Navigator", "keyboard"),
    gt("Navigator", "maxTouchPoints"),
    gt("Navigator", "mediaCapabilities"),
    gt("Navigator", "mimeTypes"),
    gt("Navigator", "pdfViewerEnabled"),
    gt("Navigator", "platform"),
    gt("Navigator", "plugins"),
    gt("Navigator", "permissions"),
    gt("Navigator", "userAgent"),
    gt("Navigator", "userAgentData"),
    gt("Navigator", "vendor"),
    gt("Navigator", "webdriver"),
    gt("NavigatorUAData", "brands"),
    gt("NavigatorUAData", "mobile"),
    gt("NavigatorUAData", "platform"),
    gt("NetworkInformation", "downlink"),
    gt("NetworkInformation", "downlinkMax"),
    gt("NetworkInformation", "effectiveType"),
    gt("NetworkInformation", "rtt"),
    gt("NetworkInformation", "saveData"),
    gt("NetworkInformation", "type"),
    gt("PointerEvent", "pointerType"),
    gt("Screen", "availHeight"),
    gt("Screen", "availWidth"),
    gt("Screen", "colorDepth"),
    gt("Screen", "height"),
    gt("Screen", "pixelDepth"),
    gt("Screen", "width"),
    gt("Window", "crypto", window),
    gt("Window", "isSecureContext", window),
    gt("Window", "performance", window),
    gt("Window", "speechSynthesis", window),
  ];
}

function inspectNativeFunction(
  fn: (...args: unknown[]) => unknown,
  itemIndex: number,
  expectedName: string,
  isCtor: boolean,
  truthyAnomalies: number[],
  falsyAnomalies: number[]
) {
  const base = itemIndex * 16;
  const nativeRe = /^function\s+[\w\s$]*\(\)\s*\{\s*\[native code\]\s*\}$/;

  // +0: fn.toString() native regex
  try {
    if (!nativeRe.test(fn.toString().toLocaleString().toString())) {
      falsyAnomalies.push(base + 0);
    }
  } catch {
    falsyAnomalies.push(base + 0);
  }
  // +1: Function.prototype.toString.call(fn)
  try {
    if (!nativeRe.test(Function.prototype.toString.call(fn))) {
      falsyAnomalies.push(base + 1);
    }
  } catch {
    falsyAnomalies.push(base + 1);
  }
  // +3: accessing fn.arguments must throw TypeError on non-constructor native methods
  if (!isCtor) {
    try {
      void (fn as unknown as { arguments?: unknown }).arguments;
      truthyAnomalies.push(base + 3);
    } catch {
      // expected throw
    }
  }
  // +5: non-constructor native methods should not have .prototype
  if (!isCtor && Object.prototype.hasOwnProperty.call(fn, "prototype")) {
    falsyAnomalies.push(base + 5);
  }
  // +6: own property names should be ["length", "name"] for non-constructors
  if (!isCtor) {
    const names = Object.getOwnPropertyNames(fn).sort().join(",");
    if (names !== "length,name") falsyAnomalies.push(base + 6);
  }
  // +7: no own toString descriptor
  if (Object.getOwnPropertyDescriptor(fn, "toString") !== undefined) {
    falsyAnomalies.push(base + 7);
  }
  // +9: no own arguments descriptor
  if (Object.getOwnPropertyDescriptor(fn, "arguments") !== undefined) {
    falsyAnomalies.push(base + 9);
  }
  // +10: Function.prototype.toString contains [native code]
  try {
    if (!Function.prototype.toString.call(fn).includes("[native code]")) {
      falsyAnomalies.push(base + 10);
    }
  } catch {
    falsyAnomalies.push(base + 10);
  }
  // +12: prototype chain === Function.prototype
  if (!isCtor && Object.getPrototypeOf(fn) !== Function.prototype) {
    falsyAnomalies.push(base + 12);
  }
  // +15: expected fn.name
  if (fn.name !== expectedName) {
    falsyAnomalies.push(base + 15);
  }
}

export const CF_RUNTIME_MATRIX_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#07",
    code: "#07",
    vendor: "cf",
    category: "runtime-matrices",
    title: "186 项 Web API 原生描述符矩阵与微秒级耗时采样",
    summary: "逐项检测 130 个方法 + 56 个 Getter 的原生完整性（toString/arguments/ownProps/prototype/name，id = idx*16+sub）并记录 µs 耗时",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=170 · 5 字段（186 目标）",
    collect() {
      const targets = [...build130MethodTargets(), ...build56GetterTargets()];
      const missingIndices: Array<{ index: number; label: string }> = [];
      const truthyAnomalies: number[] = [];
      const falsyAnomalies: number[] = [];
      const timingsUs: Array<number | null> = [];
      const anomalyDetails: Array<{ id: number; index: number; subCheck: number; label: string }> = [];

      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const t0 = performance.now();
        const fn = target.resolve();
        if (typeof fn !== "function") {
          missingIndices.push({ index: i, label: target.label });
          timingsUs.push(null);
          continue;
        }
        const beforeT = truthyAnomalies.length;
        const beforeF = falsyAnomalies.length;
        inspectNativeFunction(
          fn as (...args: unknown[]) => unknown,
          i,
          target.expectedName,
          target.isCtor,
          truthyAnomalies,
          falsyAnomalies
        );
        for (let k = beforeT; k < truthyAnomalies.length; k++) {
          const id = truthyAnomalies[k];
          anomalyDetails.push({ id, index: i, subCheck: id % 16, label: target.label });
        }
        for (let k = beforeF; k < falsyAnomalies.length; k++) {
          const id = falsyAnomalies[k];
          anomalyDetails.push({ id, index: i, subCheck: id % 16, label: target.label });
        }
        timingsUs.push(Math.round((performance.now() - t0) * 1000));
      }

      const validTimings = timingsUs.filter((v): v is number => v !== null);
      const avgUs = validTimings.length
        ? Math.round(validTimings.reduce((a, b) => a + b, 0) / validTimings.length)
        : 0;

      return {
        totalTargets: targets.length,
        methodCount: 130,
        getterCount: 56,
        missingCount: missingIndices.length,
        missingTargets: missingIndices,
        truthyAnomalyIds: truthyAnomalies,
        falsyAnomalyIds: falsyAnomalies,
        anomalyDetails,
        avgInspectUs: avgUs,
        timingsUsSampleFirst30: timingsUs.slice(0, 30),
      };
    },
    formatPreview(data) {
      const d = data as {
        totalTargets?: number;
        missingCount?: number;
        anomalyDetails?: unknown[];
        avgInspectUs?: number;
      };
      return `${d.totalTargets} APIs · missing=${d.missingCount} · hooked=${d.anomalyDetails?.length ?? 0} · avg=${d.avgInspectUs}µs`;
    },
  },
  {
    id: "cf:#15",
    code: "#15",
    vendor: "cf",
    category: "runtime-matrices",
    title: "performance.memory 6×3 采样与 TrustedTypes / replaceState 策略",
    summary: "连续 6 轮采样 Chromium 堆内存（36 进制编码），并检验 srcdoc CSP eval 拦截、Trusted Types 3 位掩码与跨源 history.replaceState",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=163 · 6 字段",
    timeoutMs: 3000,
    async collect() {
      const perf = performance as Performance & {
        memory?: {
          totalJSHeapSize: number;
          usedJSHeapSize: number;
          jsHeapSizeLimit: number;
        };
      };
      const hasMemory = Boolean(perf.memory);
      const memoryBase36: string[] = [];
      if (perf.memory) {
        for (let r = 0; r < 6; r++) {
          memoryBase36.push(
            perf.memory.totalJSHeapSize.toString(36),
            perf.memory.usedJSHeapSize.toString(36),
            perf.memory.jsHeapSizeLimit.toString(36)
          );
        }
      }

      // srcdoc iframe CSP + TrustedTypes test
      const hasTrustedTypes = Boolean(
        (window as unknown as { trustedTypes?: { createPolicy?: unknown } }).trustedTypes
          ?.createPolicy
      );

      let srcdocCspEvalBlocked: string = "pending";
      let ttMask = hasTrustedTypes ? 0 : -1;
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.srcdoc =
        `<!doctype html><html><head>` +
        `<meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'">` +
        `</head><body></body></html>`;
      document.body.appendChild(iframe);
      try {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 1000);
          iframe.onload = () => {
            window.clearTimeout(timer);
            resolve();
          };
        });
        const iw = iframe.contentWindow as (Window & typeof globalThis) | null;
        const idoc = iframe.contentDocument;
        if (iw && idoc) {
          try {
            iw.eval("this");
            srcdocCspEvalBlocked = "eval_allowed";
          } catch {
            srcdocCspEvalBlocked = "blocked_by_csp_or_tt";
          }

          if (hasTrustedTypes) {
            let mask = 0;
            try {
              const d = idoc.createElement("div");
              d.innerHTML = "<b>t</b>";
            } catch {
              mask |= 1;
            }
            try {
              iw.eval("0");
            } catch {
              mask |= 2;
            }
            try {
              const sc = idoc.createElement("script");
              sc.src = "data:,0";
            } catch {
              mask |= 4;
            }
            ttMask = mask;
          }
        }
      } finally {
        iframe.remove();
      }

      // Cross-origin history.replaceState security check
      let crossOriginReplaceState = "pending";
      const prevHref = window.location.href;
      try {
        window.history.replaceState({}, "", "https://example.org/");
        window.history.replaceState({}, "", prevHref);
        crossOriginReplaceState = "unexpectedly_allowed";
      } catch {
        crossOriginReplaceState = "blocked_security_error";
      }

      return {
        hasPerformanceMemory: hasMemory,
        memoryBase36Samples18: memoryBase36,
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
  },
  {
    id: "cf:#35",
    code: "#35",
    vendor: "cf",
    category: "runtime-matrices",
    title: "JS/HTML 规范行为矩阵与 WebAuthn 6 项客户端能力",
    summary: "执行 JS 类型强转/DOMParser/DOM 异常边界规范测试、Blob 换行符检测，及 PublicKeyCredential.getClientCapabilities() 6 项能力向量",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=29 · 7 字段（140 项矩阵 + WebAuthn）",
    timeoutMs: 3500,
    async collect() {
      const nativeNewlineSize = new Blob(["a\nb"], { endings: "native" }).size;
      const isWindowsCrlf = nativeNewlineSize === 3;

      const safeTest = (name: string, fn: () => unknown) => {
        try {
          return { name, value: fn() };
        } catch (err) {
          return { name, error: safeErrorMessage(err) };
        }
      };

      const expectDomException = (name: string, expectedErrName: string, fn: () => void) => {
        try {
          fn();
          return { name, code: 0, actual: "no_throw" };
        } catch (err) {
          if (err instanceof DOMException) {
            return {
              name,
              code: err.name === expectedErrName ? 1 : 0,
              actual: err.name,
            };
          }
          return { name, code: -1, actual: safeErrorMessage(err) };
        }
      };

      // Representative full-spectrum JS coercion, HTML serialization & DOM exception checks from #35[2]
      const jsAndHtmlMatrix = [
        safeTest("loose_eq_1", () => ("1" as unknown) == 1),
        safeTest("sci_5e_minus_7", () => "" + 5e-7 === "5e-7"),
        safeTest("sci_5e25", () => "" + 5e25 === "5e+25"),
        safeTest("parseInt_5e25_12", () => parseInt(String(5e25), 12) === 5),
        safeTest("baNaNa", () => "b" + "a" + +"a" + "a" === "baNaNa"),
        safeTest("document_all_instanceof", () => document.all instanceof Object),
        safeTest("parseInt_null_24", () => parseInt(String(null), 24) === 23),
        safeTest("float_01_plus_02", () => !(0.1 + 0.2 === 0.3)),
        safeTest("math_max_empty", () => "" + Math.max() === "-Infinity"),
        safeTest("typeof_module", () => typeof (globalThis as Record<string, unknown>).module),
        safeTest("typeof_global", () => typeof (globalThis as Record<string, unknown>).global),
        safeTest("typeof_process", () => typeof (window as unknown as Record<string, unknown>).process),
        safeTest("typeof_pyimport", () => typeof (globalThis as Record<string, unknown>).pyimport),
        safeTest("domparser_malformed_p", () =>
          new DOMParser().parseFromString("<p>A</div><p>B</p>", "text/html").body.innerHTML
        ),
        safeTest("domparser_entity_attr", () =>
          new DOMParser().parseFromString('<div data-foo="&#34;"></div>', "text/html").body.innerHTML
        ),
        safeTest("input_maxLength", () => document.createElement("input").maxLength),
        safeTest("shadow_getRootNode", () => {
          const d = document.createElement("div");
          const sr = d.attachShadow({ mode: "open" });
          const sp = document.createElement("span");
          sr.appendChild(sp);
          return sp.getRootNode({ composed: false }) === sr;
        }),
        safeTest("structuredClone_bigint", () => structuredClone(Object(BigInt(611))).toString()),
        safeTest("structuredClone_regex", () => structuredClone(/\u0067\u0075\u006c\u0065/).toString()),
        safeTest("no_happyDOM", () => !Reflect.has(window, "happyDOM")),
        safeTest("no_HappyDOM_ua", () => !navigator.userAgent.includes("HappyDOM")),
        safeTest("css_supports_invalid", () => !CSS.supports("display", "invalid")),
        safeTest("detached_div_rects_0", () => document.createElement("div").getClientRects().length === 0),
        safeTest("template_ownerDocument_diff", () => document.createElement("template").content.ownerDocument !== document),
        safeTest("createHTMLDocument_location_null", () => document.implementation.createHTMLDocument("").location === null),
        safeTest("datatransfer_case_fold", () => {
          const dt = new DataTransfer();
          dt.setData("x", "a");
          dt.setData("X", "b");
          return dt.types.length === 1;
        }),
      ];

      const domExceptionChecks = [
        expectDomException("dataset_hyphen_syntax", "SyntaxError", () => {
          document.createElement("div").dataset["foo-bar"] = "x";
        }),
        expectDomException("matches_bad_selector", "SyntaxError", () => {
          document.createElement("div").matches("[");
        }),
        expectDomException("dispatch_uninit_event", "InvalidStateError", () => {
          document.createElement("div").dispatchEvent(document.createEvent("Event"));
        }),
        expectDomException("cssSheet_deleteRule_0", "IndexSizeError", () => {
          new CSSStyleSheet().deleteRule(0);
        }),
        expectDomException("html_createCDATASection", "NotSupportedError", () => {
          document.createCDATASection("a");
        }),
        expectDomException("createElement_space", "InvalidCharacterError", () => {
          document.createElement("a b");
        }),
      ];

      // WebAuthn PublicKeyCredential.getClientCapabilities() 6-bool vector
      const webAuthnKeys = [
        "extension:largeBlob",
        "hybridTransport",
        "passkeyPlatformAuthenticator",
        "userVerifyingPlatformAuthenticator",
        "extension:credentialProtectionPolicy",
        "extension:enforceCredentialProtectionPolicy",
      ] as const;

      let webAuthnCapabilities: Record<string, boolean> | string = "api_unavailable";
      const pkc = (window as unknown as {
        PublicKeyCredential?: {
          getClientCapabilities?: () => Promise<Record<string, boolean>>;
        };
      }).PublicKeyCredential;
      if (pkc && typeof pkc.getClientCapabilities === "function") {
        try {
          const caps = await pkc.getClientCapabilities();
          const out: Record<string, boolean> = {};
          for (const k of webAuthnKeys) out[k] = Boolean(caps[k]);
          webAuthnCapabilities = out;
        } catch (err) {
          webAuthnCapabilities = `error:${safeErrorMessage(err)}`;
        }
      }

      return {
        nativeNewlineByteSize: nativeNewlineSize,
        isWindowsCrlf,
        matrixCheckCount: jsAndHtmlMatrix.length + domExceptionChecks.length,
        domExceptionsPassed: domExceptionChecks.filter((c) => c.code === 1).length,
        domExceptionsTotal: domExceptionChecks.length,
        webAuthnCapabilities,
        jsAndHtmlMatrix,
        domExceptionChecks,
      };
    },
    formatPreview(data) {
      const d = data as {
        domExceptionsPassed?: number;
        domExceptionsTotal?: number;
        webAuthnCapabilities?: Record<string, boolean> | string;
      };
      const wa =
        typeof d.webAuthnCapabilities === "object" && d.webAuthnCapabilities
          ? `${Object.values(d.webAuthnCapabilities).filter(Boolean).length}/6`
          : String(d.webAuthnCapabilities);
      return `DOMEx=${d.domExceptionsPassed}/${d.domExceptionsTotal} · WebAuthn=${wa}`;
    },
  },
];
