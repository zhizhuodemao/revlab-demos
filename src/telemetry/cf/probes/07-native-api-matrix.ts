import type { ProbeDefinition } from "../../core/types";

interface ApiTarget {
  label: string;
  expectedName: string;
  isCtor: boolean;
  callMode: number; // 0 = Reflect.apply(fn, null, []), 1 = Reflect.construct(dummy, [], fn), 2+ = special/ctor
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
  const m = (ctorName: string, prop: string, callMode = 0): ApiTarget => ({
    label: `${ctorName}.prototype.${prop}`,
    expectedName: prop,
    isCtor: false,
    callMode,
    resolve: () => getProtoMethod(g[ctorName], prop),
  });
  const s = (
    label: string,
    expectedName: string,
    resolve: () => unknown,
    isCtor = false,
    callMode = isCtor ? 3 : 1
  ): ApiTarget => ({
    label,
    expectedName,
    isCtor,
    callMode,
    resolve,
  });
  const winMethod = (prop: string, callMode = 7): ApiTarget => ({
    label: `Window.prototype.${prop}`,
    expectedName: prop,
    isCtor: false,
    callMode,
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
    s("console.count", "count", () => console.count, false, 1),
    s("console.countReset", "countReset", () => console.countReset, false, 1),
    s("console.debug", "debug", () => console.debug, false, 1),
    s("console.dir", "dir", () => console.dir, false, 1),
    s("console.dirxml", "dirxml", () => console.dirxml, false, 1),
    s("console.error", "error", () => console.error, false, 1),
    s("console.info", "info", () => console.info, false, 1),
    s("console.log", "log", () => console.log, false, 1),
    s("console.table", "table", () => console.table, false, 1),
    s("console.trace", "trace", () => console.trace, false, 1),
    s("console.warn", "warn", () => console.warn, false, 1),
    m("Crypto", "getRandomValues"),
    m("Crypto", "randomUUID"),
    s("CSS.supports", "supports", () => (g.CSS as { supports?: unknown } | undefined)?.supports, false, 4),
    m("Date", "getTimezoneOffset"),
    s("document.fonts.check", "check", () => document.fonts?.check, false, 15),
    m("Document", "createElement"),
    m("Document", "hasFocus"),
    m("Document", "querySelector"),
    m("Document", "querySelectorAll"),
    m("Element", "attachShadow"),
    m("Element", "getBoundingClientRect"),
    m("Element", "setAttribute"),
    m("Error", "toString"),
    s("eval", "eval", () => g.eval, false, 14),
    m("EventTarget", "addEventListener"),
    m("EventTarget", "dispatchEvent"),
    m("EventTarget", "removeEventListener"),
    s("fetch", "fetch", () => g.fetch, false, 13),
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
    m("HTMLMediaElement", "canPlayType", 25),
    s("Intl.DateTimeFormat.prototype.resolvedOptions", "resolvedOptions", () => Intl.DateTimeFormat.prototype.resolvedOptions, false, 0),
    m("Keyboard", "getLayoutMap"),
    m("MediaCapabilities", "decodingInfo"),
    m("MediaDevices", "enumerateDevices"),
    s("MediaSource.isTypeSupported", "isTypeSupported", () => (g.MediaSource as { isTypeSupported?: unknown } | undefined)?.isTypeSupported, false, 18),
    m("MutationObserver", "observe"),
    m("Navigator", "getBattery"),
    m("Navigator", "getGamepads"),
    m("Navigator", "sendBeacon"),
    m("NavigatorUAData", "getHighEntropyValues"),
    m("NavigatorUAData", "toJSON"),
    m("Node", "appendChild"),
    m("Node", "removeChild"),
    s("Object.defineProperty", "defineProperty", () => Object.defineProperty, false, 16),
    s("Object.getOwnPropertyNames", "getOwnPropertyNames", () => Object.getOwnPropertyNames, false, 5),
    m("Object", "toString", 23),
    m("Performance", "getEntries"),
    m("Performance", "getEntriesByType"),
    m("Performance", "mark"),
    m("Performance", "now"),
    m("Permissions", "query"),
    m("ReadableStream", "pipeTo", 24),
    m("RTCPeerConnection", "createDataChannel"),
    m("RTCPeerConnection", "createOffer"),
    m("RTCPeerConnection", "setLocalDescription"),
    s("RTCRtpReceiver.getCapabilities", "getCapabilities", () => (g.RTCRtpReceiver as { getCapabilities?: unknown } | undefined)?.getCapabilities, false, 19),
    m("SpeechSynthesis", "getVoices"),
    m("Storage", "getItem", 22),
    m("Storage", "removeItem"),
    m("Storage", "setItem"),
    s("String.fromCodePoint", "fromCodePoint", () => String.fromCodePoint, false, 17),
    m("String", "charAt"),
    m("String", "charCodeAt"),
    m("String", "includes"),
    m("String", "indexOf"),
    m("String", "toString"),
    s("structuredClone", "structuredClone", () => g.structuredClone, false, 6),
    m("SubtleCrypto", "digest"),
    s("Summarizer.availability", "availability", () => (g.Summarizer as { availability?: unknown } | undefined)?.availability, false, 1),
    m("TrustedTypePolicy", "createHTML"),
    m("TrustedTypePolicy", "createScript"),
    m("TrustedTypePolicy", "createScriptURL"),
    m("TrustedTypePolicyFactory", "createPolicy"),
    s("URL.createObjectURL", "createObjectURL", () => URL.createObjectURL, false, 20),
    s("URL.revokeObjectURL", "revokeObjectURL", () => URL.revokeObjectURL, false, 21),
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
    winMethod("cancelAnimationFrame", 8),
    winMethod("clearTimeout", 10),
    winMethod("matchMedia", 11),
    winMethod("postMessage", 12),
    winMethod("requestAnimationFrame", 7),
    winMethod("setInterval", 1),
    winMethod("setTimeout", 9),
    m("Worker", "terminate"),
    m("XMLHttpRequest", "open"),
    m("XMLHttpRequest", "send"),
    s("AudioContext", "AudioContext", () => g.AudioContext, true, 3),
    s("BigInt", "BigInt", () => g.BigInt, true, 1),
    s("Blob", "Blob", () => g.Blob, true, 3),
    s("BroadcastChannel", "BroadcastChannel", () => g.BroadcastChannel, true, 3),
    s("FontFace", "FontFace", () => g.FontFace, true, 3),
    s("OfflineAudioContext", "OfflineAudioContext", () => g.OfflineAudioContext, true, 3),
    s("PerformanceObserver", "PerformanceObserver", () => g.PerformanceObserver, true, 3),
    s("Proxy", "Proxy", () => g.Proxy, true, 2),
    s("RTCPeerConnection", "RTCPeerConnection", () => g.RTCPeerConnection, true, 3),
    s("Worker", "Worker", () => g.Worker, true, 3),
  ];
}

function checkMethodCallBehavior(fn: (...args: unknown[]) => unknown, mode: number): string {
  function dummyCtor() {}
  const swallowPromise = (res: unknown): boolean => {
    if (res && typeof (res as Promise<unknown>).then === "function") {
      (res as Promise<unknown>).then(null, () => {});
      return true;
    }
    return false;
  };

  try {
    switch (mode) {
      case 0: {
        try {
          const res = Reflect.apply(fn, null, []);
          swallowPromise(res);
          return "nonthrow";
        } catch (err) {
          return err instanceof TypeError ? "pass" : "error";
        }
      }
      case 1: {
        try {
          Reflect.construct(dummyCtor, [], fn);
          return "nonthrow";
        } catch {
          return "pass";
        }
      }
      case 2: {
        return Object.getOwnPropertyDescriptor(fn, "prototype") === undefined ? "pass" : "nonthrow";
      }
      case 3: {
        try {
          const inst = Reflect.construct(dummyCtor, [], fn);
          return inst !== null && typeof inst === "object" ? "pass" : "nonthrow";
        } catch {
          return "error";
        }
      }
      case 4:
        return Reflect.apply(fn, window.CSS, ["color", ""]) === false ? "pass" : "nonthrow";
      case 5:
        return Array.isArray(Reflect.apply(fn, Object, [window])) ? "pass" : "nonthrow";
      case 6: {
        const probe = { k: "v" };
        const cloned = Reflect.apply(fn, window, [probe]) as Record<string, unknown> | undefined;
        return cloned !== probe && cloned?.k === "v" ? "pass" : "nonthrow";
      }
      case 7: {
        const id = Reflect.apply(fn, window, [() => {}]);
        if (typeof id === "number") {
          window.cancelAnimationFrame(id);
          return "pass";
        }
        return "nonthrow";
      }
      case 8:
        return Reflect.apply(fn, window, [0]) === undefined ? "pass" : "nonthrow";
      case 9: {
        const id = Reflect.apply(fn, window, [() => {}, 0]);
        if (typeof id === "number") {
          window.clearTimeout(id);
          return "pass";
        }
        return "nonthrow";
      }
      case 10:
        return Reflect.apply(fn, window, [0]) === undefined ? "pass" : "nonthrow";
      case 11: {
        const mql = Reflect.apply(fn, window, ["all"]) as MediaQueryList | undefined;
        return mql?.matches === true ? "pass" : "nonthrow";
      }
      case 12: {
        try {
          Reflect.apply(fn, window, []);
          return "nonthrow";
        } catch {
          return "pass";
        }
      }
      case 13: {
        const res = Reflect.apply(fn, window, ["data:,"]);
        return swallowPromise(res) ? "pass" : "nonthrow";
      }
      case 14: {
        const probe = {};
        return Reflect.apply(fn, window, [probe]) === probe ? "pass" : "nonthrow";
      }
      case 15:
        return typeof Reflect.apply(fn, document.fonts, ["16px serif"]) === "boolean"
          ? "pass"
          : "nonthrow";
      case 16: {
        const obj: Record<string, unknown> = {};
        const ret = Reflect.apply(fn, Object, [obj, "p", { get: () => "ok" }]);
        return ret === obj && obj.p === "ok" ? "pass" : "nonthrow";
      }
      case 17:
        return Reflect.apply(fn, String, [65]) === "A" ? "pass" : "nonthrow";
      case 18:
        return Reflect.apply(fn, window.MediaSource, [""]) === false ? "pass" : "nonthrow";
      case 19:
        return Reflect.apply(fn, window.RTCRtpReceiver, [""]) === null ? "pass" : "nonthrow";
      case 20: {
        try {
          Reflect.apply(fn, window.URL, []);
          return "nonthrow";
        } catch {
          return "pass";
        }
      }
      case 21:
        return Reflect.apply(fn, window.URL, [""]) === undefined ? "pass" : "nonthrow";
      case 22: {
        const key = String(Math.random()) + String(Date.now());
        return Reflect.apply(fn, window.localStorage, [key]) === null ? "pass" : "nonthrow";
      }
      case 23:
        return Reflect.apply(fn, null, []) === "[object Null]" ? "pass" : "nonthrow";
      case 24: {
        try {
          const res = Reflect.apply(fn, null, []);
          return swallowPromise(res) ? "pass" : "nonthrow";
        } catch {
          return "error";
        }
      }
      case 25: {
        const video = document.createElement("video");
        return Reflect.apply(fn, video, [""]) === "" ? "pass" : "nonthrow";
      }
      default:
        return "pass";
    }
  } catch {
    return "error";
  }
}

function build56GetterTargets(): ApiTarget[] {
  const g = globalThis as Record<string, unknown>;
  const gt = (ctorName: string, prop: string, fallbackObj?: object): ApiTarget => ({
    label: `${ctorName}.prototype.${prop}`,
    expectedName: `get ${prop}`,
    isCtor: false,
    callMode: 0,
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

function checkCircularProtoError(fn: object): Error | false {
  try {
    const orig = Object.getPrototypeOf(fn);
    try {
      Object.setPrototypeOf(fn, fn);
      fn.toString();
    } catch (err) {
      Object.setPrototypeOf(fn, orig);
      return err instanceof Error ? err : false;
    }
    Object.setPrototypeOf(fn, orig);
    return false;
  } catch {
    return false;
  }
}

function isV8Engine(): boolean {
  try {
    String.fromCodePoint(-1);
    return false;
  } catch (err) {
    return err instanceof Error && err.message.length === 21;
  }
}

function inspectNativeFunction(
  fn: (...args: unknown[]) => unknown,
  itemIndex: number,
  expectedName: string,
  isCtor: boolean,
  isV8: boolean,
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
    if (!nativeRe.test(String.prototype.toString.call(String.prototype.toLocaleString.call(Function.prototype.toString.call(fn))))) {
      falsyAnomalies.push(base + 1);
    }
  } catch {
    falsyAnomalies.push(base + 1);
  }
  // +2: circular prototype Object.setPrototypeOf(fn, fn) -> fn.toString() throws TypeError (name.length === 9)
  const circErr = checkCircularProtoError(fn);
  if (circErr === false || circErr.name.length !== 9) {
    falsyAnomalies.push(base + 2);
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
    if (Function.prototype.toString.call(fn).indexOf("[native code]") === -1) {
      falsyAnomalies.push(base + 10);
    }
  } catch {
    falsyAnomalies.push(base + 10);
  }
  // +11: V8-specific Object.create(fn).toString() throws TypeError
  if (isV8) {
    try {
      Object.create(fn).toString();
      truthyAnomalies.push(base + 11);
    } catch (err) {
      if (!(err instanceof TypeError)) {
        falsyAnomalies.push(base + 11);
      }
    }
  }
  // +12: prototype chain === Function.prototype
  if (!isCtor && Object.getPrototypeOf(fn) !== Function.prototype) {
    falsyAnomalies.push(base + 12);
  }
  // +13: V8-specific direct fn.toString().indexOf("[native code]") !== -1
  if (isV8) {
    try {
      if (fn.toString().indexOf("[native code]") === -1) {
        falsyAnomalies.push(base + 13);
      }
    } catch {
      falsyAnomalies.push(base + 13);
    }
  }
  // +15: expected fn.name
  if (fn.name !== expectedName) {
    falsyAnomalies.push(base + 15);
  }
}

export const probe: ProbeDefinition = {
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
      const isV8 = isV8Engine();
      const missingIndices: Array<{ index: number; label: string }> = [];
      const truthyAnomalies: number[] = [];
      const falsyAnomalies: number[] = [];
      const methodStatuses: string[] = [];
      const timingsUs: Array<number | null> = [];
      const anomalyDetails: Array<{ id: number; index: number; subCheck: number; label: string }> = [];

      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const t0 = performance.now();
        const fn = target.resolve();
        if (typeof fn !== "function") {
          missingIndices.push({ index: i, label: target.label });
          if (i < 130) methodStatuses.push("missing");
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
          isV8,
          truthyAnomalies,
          falsyAnomalies
        );
        if (i < 130) {
          methodStatuses.push(
            checkMethodCallBehavior(fn as (...args: unknown[]) => unknown, target.callMode)
          );
        }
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
        methodDescriptors130: methodStatuses,
        timingsUs,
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
  };
