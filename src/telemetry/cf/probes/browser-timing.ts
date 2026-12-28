import type { ProbeDefinition } from "../../core/types";
import { runInWorker, safeErrorMessage } from "../../core/utils";

/**
 * Assemble a minimal, clean, self-authored WebAssembly 1.0 module exporting
 * 4 CPU micro-benchmark kernels:
 *   k0(n): i32 mul/add loop (golden-ratio step)
 *   k1(n): i32 shift/xor loop
 *   k2(n): i32 rotl/add byte-mix loop
 *   k3(n): f32 mul/add/div loop
 */
export function buildEducationalBenchWasm(): Uint8Array {
  const leb = (n: number): number[] => {
    const out: number[] = [];
    let v = n >>> 0;
    do {
      let b = v & 0x7f;
      v >>>= 7;
      if (v !== 0) b |= 0x80;
      out.push(b);
    } while (v !== 0);
    return out;
  };
  const sleb = (n: number): number[] => {
    const out: number[] = [];
    let v = n | 0;
    let more = true;
    while (more) {
      let b = v & 0x7f;
      v >>= 7;
      if ((v === 0 && (b & 0x40) === 0) || (v === -1 && (b & 0x40) !== 0)) {
        more = false;
      } else {
        b |= 0x80;
      }
      out.push(b);
    }
    return out;
  };
  const f32Bytes = (val: number): number[] => {
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, val, true);
    return Array.from(new Uint8Array(buf));
  };
  const section = (id: number, body: number[]): number[] => [
    id,
    ...leb(body.length),
    ...body,
  ];
  const vec = (items: number[][]): number[] => [
    ...leb(items.length),
    ...items.flat(),
  ];

  // Type 0: (param i32) -> (result i32)
  const typeSec = section(1, vec([[0x60, 0x01, 0x7f, 0x01, 0x7f]]));
  // 4 functions, all type 0
  const funcSec = section(3, [0x04, 0x00, 0x00, 0x00, 0x00]);
  // Exports: k0, k1, k2, k3
  const expItem = (name: string, idx: number) => [
    name.length,
    ...Array.from(name, (c) => c.charCodeAt(0)),
    0x00,
    idx,
  ];
  const exportSec = section(
    7,
    vec([expItem("k0", 0), expItem("k1", 1), expItem("k2", 2), expItem("k3", 3)])
  );

  // Common i32 loop helper: param 0 = n, local 1 = acc(i32), local 2 = i(i32)
  const makeI32LoopBody = (stepOps: number[]): number[] => {
    const body = [
      0x01, // 1 local decl group
      0x02,
      0x7f, // 2 x i32 locals (local 1 = acc, local 2 = i)
      0x41,
      ...sleb(1),
      0x21,
      0x01, // acc = 1
      0x03,
      0x40, // loop
      0x20,
      0x02, // local.get i
      0x20,
      0x00, // local.get n
      0x49, // i32.lt_u
      0x04,
      0x40, // if
      ...stepOps,
      0x20,
      0x02,
      0x41,
      0x01,
      0x6a, // i + 1
      0x21,
      0x02, // local.set i
      0x0c,
      0x01, // br 1 (back to loop)
      0x0b, // end if
      0x0b, // end loop
      0x20,
      0x01, // return acc
      0x0b, // end func
    ];
    return [...leb(body.length), ...body];
  };

  // k0: acc = acc * 1664525 + 1013904223
  const k0 = makeI32LoopBody([
    0x20, 0x01,
    0x41, ...sleb(1664525),
    0x6c, // i32.mul
    0x41, ...sleb(1013904223),
    0x6a, // i32.add
    0x21, 0x01,
  ]);
  // k1: acc = (acc ^ (acc << 5)) + i
  const k1 = makeI32LoopBody([
    0x20, 0x01,
    0x20, 0x01,
    0x41, 0x05,
    0x74, // i32.shl
    0x73, // i32.xor
    0x20, 0x02,
    0x6a, // i32.add
    0x21, 0x01,
  ]);
  // k2: acc = rotl(acc, 7) ^ 0x9e3779b9
  const k2 = makeI32LoopBody([
    0x20, 0x01,
    0x41, 0x07,
    0x77, // i32.rotl
    0x41, ...sleb(-1640531527),
    0x73, // i32.xor
    0x21, 0x01,
  ]);
  // k3: f32 loop: param 0 = n, local 1 = i(i32), local 2 = f(f32)
  const k3Raw = [
    0x02, // 2 local decl groups
    0x01, 0x7f, // local 1: i32
    0x01, 0x7d, // local 2: f32
    0x43, ...f32Bytes(1.5),
    0x21, 0x02, // f = 1.5
    0x03, 0x40, // loop
    0x20, 0x01,
    0x20, 0x00,
    0x49, // i < n
    0x04, 0x40, // if
    0x20, 0x02,
    0x43, ...f32Bytes(1.000001),
    0x94, // f32.mul
    0x43, ...f32Bytes(0.5),
    0x92, // f32.add
    0x43, ...f32Bytes(1.000002),
    0x95, // f32.div
    0x21, 0x02,
    0x20, 0x01,
    0x41, 0x01,
    0x6a,
    0x21, 0x01,
    0x0c, 0x01,
    0x0b,
    0x0b,
    0x20, 0x02,
    0xbc, // i32.reinterpret_f32
    0x0b,
  ];
  const k3 = [...leb(k3Raw.length), ...k3Raw];

  const codeSec = section(10, vec([k0, k1, k2, k3]));
  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...typeSec,
    ...funcSec,
    ...exportSec,
    ...codeSec,
  ]);
}

const WORKER_WASM_BENCH_SCRIPT = `
self.onmessage = async function (ev) {
  try {
    var payload = ev.data;
    if (typeof WebAssembly === "undefined") {
      self.postMessage({ errorCode: "wasm_unavailable", errorDetail: null });
      return;
    }
    var bytes = new Uint8Array(payload.bytes);
    var tInit0 = performance.now();
    var instRes = await WebAssembly.instantiate(bytes);
    var initMs = performance.now() - tInit0;
    var exports = instRes.instance.exports;
    var order = payload.order;
    var iters = payload.iters;
    var matrix = [];
    var tRun0 = performance.now();
    for (var i = 0; i < order.length; i++) {
      var fn = exports["k" + order[i]];
      var count = iters[i];
      fn(Math.min(count, 20000)); // warmup
      var rounds = [];
      for (var r = 0; r < 3; r++) {
        var ts = performance.now();
        fn(count);
        rounds.push(Math.round((performance.now() - ts) * 1000) / 1000);
      }
      matrix.push(rounds);
    }
    var totalMs = performance.now() - tRun0;
    self.postMessage({
      order: order,
      iters: iters,
      roundMatrixMs: matrix,
      instantiateMs: Math.round(initMs * 1000) / 1000,
      totalRunMs: Math.round(totalMs * 1000) / 1000,
      errorCode: null,
      errorDetail: null
    });
  } catch (err) {
    self.postMessage({
      errorCode: "wasm_runtime_error",
      errorDetail: String(err).slice(0, 256)
    });
  }
};
`;

const WORKER_PERF_RESOLUTION_SCRIPT = `
self.onmessage = function () {
  try {
    var minDelta = Infinity;
    for (var i = 0; i < 5000; i++) {
      var a = performance.now();
      var b = performance.now();
      var d = b - a;
      if (d > 0 && d < minDelta) minDelta = d;
    }
    self.postMessage({ minStepMs: Number.isFinite(minDelta) ? String(minDelta) : "0" });
  } catch (err) {
    self.postMessage({ minStepMs: "error:" + String(err) });
  }
};
`;

export const CF_BROWSER_TIMING_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#03",
    code: "#03",
    vendor: "cf",
    category: "browser-timing",
    title: "JS 引擎 RangeError 文案长度指纹",
    summary: "执行 String.fromCodePoint(-1) 捕获 RangeError 并测量 e.message.length（V8=21 / SpiderMonkey=28 / JSC=18）",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=57 · 1 字段（同步写入 slot 46）",
    collect() {
      try {
        String.fromCodePoint(-1);
        return { messageLength: null, message: null, engineGuess: "no-throw" };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const len = msg.length;
        const engineGuess =
          len === 21 ? "V8 (Chromium)" : len === 28 ? "SpiderMonkey (Firefox)" : len === 18 ? "JavaScriptCore (Safari)" : "Other";
        return { messageLength: len, message: msg, engineGuess };
      }
    },
    formatPreview(data) {
      const d = data as { messageLength?: number | null; engineGuess?: string };
      return `len=${d.messageLength} (${d.engineGuess})`;
    },
  },
  {
    id: "cf:#08",
    code: "#08",
    vendor: "cf",
    category: "browser-timing",
    title: "Chrome 内置 AI (window.Summarizer.availability)",
    summary: "探测 Chromium Built-in AI 端侧模型状态（unavailable / downloadable / available），区分真实新版本 Chrome 与旧内核",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=139 · 2 字段",
    timeoutMs: 3000,
    async collect() {
      const win = window as Window & {
        Summarizer?: { availability?: () => Promise<string> };
      };
      if (!win.Summarizer || typeof win.Summarizer.availability !== "function") {
        return { availability: "api_missing", error: null };
      }
      try {
        const res = await win.Summarizer.availability();
        return { availability: res === null ? "null_result" : String(res), error: null };
      } catch (err) {
        return { availability: "error", error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { availability?: string };
      return String(d.availability ?? "-");
    },
  },
  {
    id: "cf:#10",
    code: "#10",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #1",
    summary: "服务端编译的 0 字段占位探针，仍完整执行 eval('this')===globalThis 反沙箱校验与 status=3 上报",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=141 · 0 字段（1 B）",
    collect() {
      // eslint-disable-next-line no-eval
      const globalThisMatches = (0, eval)("this") === globalThis;
      return { status: 3, globalThisMatches, fields: 0, note: "Zero-payload canary probe" };
    },
    formatPreview(data) {
      const d = data as { globalThisMatches?: boolean };
      return `status=3 · antiSandbox=${d.globalThisMatches}`;
    },
  },
  {
    id: "cf:#14",
    code: "#14",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #2",
    summary: "服务端灰度/编排用 0 字段占位探针，验证状态机执行与全局作用域一致性",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=15 · 0 字段（1 B）",
    collect() {
      // eslint-disable-next-line no-eval
      const globalThisMatches = (0, eval)("this") === globalThis;
      return { status: 3, globalThisMatches, fields: 0, note: "Zero-payload canary probe" };
    },
    formatPreview(data) {
      const d = data as { globalThisMatches?: boolean };
      return `status=3 · antiSandbox=${d.globalThisMatches}`;
    },
  },
  {
    id: "cf:#16",
    code: "#16",
    vendor: "cf",
    category: "browser-timing",
    title: "Web Worker 内嵌 WASM CPU 微基准",
    summary: "在 Worker 中实例化自研 4 核 WASM 基准模块（i32/shift/rotl/f32），采集实例化耗时、4×3 轮执行矩阵与页面可见性",
    mode: "async-serial",
    fidelity: "exact",
    fidelityNote: "使用自研开源教学 WASM 二进制（4 导出核函数），复现相同的 Worker 实例化 + 4×3 预热/计时矩阵采集机制",
    sourceRef: "inner-fo-2 · tag=199 · 8 字段",
    timeoutMs: 10000,
    async collect() {
      const wasmBytes = buildEducationalBenchWasm();
      const order = [3, 2, 0, 1];
      const iters = [250000, 350000, 350000, 350000];
      const visible =
        typeof document !== "undefined" && document.visibilityState !== "hidden";
      const res = await runInWorker<Record<string, unknown>>(
        WORKER_WASM_BENCH_SCRIPT,
        { bytes: Array.from(wasmBytes), order, iters },
        9000
      );
      return {
        ...res,
        wasmBinaryBytes: wasmBytes.length,
        documentVisible: visible,
      };
    },
    formatPreview(data) {
      const d = data as { instantiateMs?: number; totalRunMs?: number; errorCode?: string | null };
      if (d.errorCode) return String(d.errorCode);
      return `init=${d.instantiateMs}ms · run=${d.totalRunMs}ms (4×3)`;
    },
  },
  {
    id: "cf:#18",
    code: "#18",
    vendor: "cf",
    category: "browser-timing",
    title: "window.name 可写性、文档集合计数与事件属性类型",
    summary: "测试 window.name 改写回读、links/images/forms/cookie 长度，以及 6 个 document.on* 事件句柄 typeof（真实浏览器为 object）",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=180 · 5 字段",
    collect() {
      try {
        const origName = window.name;
        window.name = "";
        const readBackName = window.name;
        window.name = origName;

        const counts = [
          document.links ? document.links.length : false,
          document.images ? document.images.length : false,
          document.forms ? document.forms.length : false,
          document.cookie !== undefined ? document.cookie.length : false,
        ];
        const eventHandlerTypes = {
          onchange: typeof document.onchange,
          onclick: typeof document.onclick,
          onmouseover: typeof document.onmouseover,
          onmouseout: typeof document.onmouseout,
          onkeydown: typeof document.onkeydown,
          onload: typeof document.onload,
        };
        const hasTitle = document.title !== undefined && document.title.length > 0;
        return {
          windowNameReadBack: readBackName,
          collectionLengths: counts,
          eventHandlerTypes,
          hasNonEmptyTitle: hasTitle,
          error: null,
        };
      } catch (err) {
        return { error: String(err) };
      }
    },
    formatPreview(data) {
      const d = data as { collectionLengths?: unknown[]; hasNonEmptyTitle?: boolean };
      return `counts=${JSON.stringify(d.collectionLengths)} · title=${d.hasNonEmptyTitle}`;
    },
  },
  {
    id: "cf:#26",
    code: "#26",
    vendor: "cf",
    category: "browser-timing",
    title: "performance.getEntries() 规范化时序与自注入 Mark",
    summary: "主动注入带会话 ID 的 performance.mark，再遍历全部 performance entries 按 entryType 归一化提取时序与协议字段",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=224 · 1 字段（条目数组）",
    collect(ctx) {
      const markName = `_revlab_cf_mark_${ctx.sessionId}`;
      try {
        performance.mark(markName);
      } catch {
        // ignore
      }
      const raw = performance.getEntries();
      const normalized = raw.map((e) => {
        if (e.entryType === "navigation") {
          const n = e as PerformanceNavigationTiming;
          return {
            entryType: e.entryType,
            type: n.type,
            nextHopProtocol: n.nextHopProtocol,
            responseStart: n.responseStart,
            responseEnd: n.responseEnd,
            transferSize: n.transferSize,
            workerStart: n.workerStart,
          };
        }
        if (e.entryType === "resource") {
          const r = e as PerformanceResourceTiming;
          return {
            entryType: e.entryType,
            responseMinusRequest: r.responseEnd - r.requestStart,
            initiatorType: r.initiatorType,
            name: r.name,
            nextHopProtocol: r.nextHopProtocol,
            transferSize: r.transferSize,
            encodedBodySize: r.encodedBodySize,
            duration: r.duration,
          };
        }
        if (e.entryType === "visibility-state") {
          return { entryType: e.entryType, startTime: e.startTime, duration: e.duration };
        }
        if (e.entryType === "paint") {
          return { entryType: e.entryType, name: e.name };
        }
        if (e.entryType === "mark") {
          return { entryType: e.entryType, name: e.name };
        }
        if (e.entryType === "measure") {
          return {
            entryType: e.entryType,
            name: e.name,
            startTime: e.startTime,
            duration: e.duration,
          };
        }
        return { entryType: e.entryType };
      });
      const byType: Record<string, number> = {};
      for (const item of normalized) {
        byType[item.entryType] = (byType[item.entryType] || 0) + 1;
      }
      return {
        injectedMark: markName,
        totalEntries: normalized.length,
        countsByType: byType,
        entries: normalized.slice(0, 60),
      };
    },
    formatPreview(data) {
      const d = data as { totalEntries?: number; countsByType?: Record<string, number> };
      const summary = Object.entries(d.countsByType || {})
        .slice(0, 4)
        .map(([k, v]) => `${k}:${v}`)
        .join(" ");
      return `${d.totalEntries ?? 0} entries (${summary})`;
    },
  },
  {
    id: "cf:#29",
    code: "#29",
    vendor: "cf",
    category: "browser-timing",
    title: "导航、Gamepad、MediaQuery、Permissions 与 Battery",
    summary: "17 项复合探针：含 4 项 PermissionStatus.name（Chrome 暴露 video_capture/audio_capture）、7 项无障碍媒体查询与电池电量",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=221 · 17 字段",
    timeoutMs: 3500,
    async collect() {
      const navEntry = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const navType = navEntry?.type ?? "unavailable";

      let gamepads: unknown = "unavailable";
      if (typeof navigator.getGamepads === "function") {
        try {
          gamepads = Array.from(navigator.getGamepads()).map((g) =>
            g ? { id: g.id, connected: g.connected } : null
          );
        } catch (err) {
          gamepads = err instanceof DOMException && err.name === "SecurityError" ? "security_error" : String(err);
        }
      }

      const permNames = ["geolocation", "notifications", "camera", "microphone"] as const;
      const permissions: Array<[string, string]> = [];
      for (const p of permNames) {
        try {
          const st = await navigator.permissions.query({ name: p as PermissionName });
          permissions.push([st.name || p, st.state]);
        } catch {
          permissions.push([p, "error"]);
        }
      }

      const mq = (q: string) => {
        try {
          return window.matchMedia(q).matches;
        } catch {
          return false;
        }
      };

      const mediaQueries = {
        prefersColorSchemeDark: mq("(prefers-color-scheme: dark)"),
        forcedColorsActive: mq("(forced-colors: active)"),
        prefersContrastNonDefault:
          mq("(prefers-contrast: more)") ||
          mq("(prefers-contrast: less)") ||
          mq("(prefers-contrast: custom)"),
        prefersReducedMotion: mq("(prefers-reduced-motion: reduce)"),
        invertedColors: mq("(inverted-colors: inverted)"),
        prefersReducedData: mq("(prefers-reduced-data: reduce)"),
        prefersReducedTransparency: mq("(prefers-reduced-transparency: reduce)"),
      };

      let batteryValid = false;
      let batteryError: string | null = null;
      let battery: Record<string, unknown> | null = null;
      const navBat = navigator as Navigator & {
        getBattery?: () => Promise<{
          charging: boolean;
          chargingTime: number;
          dischargingTime: number;
          level: number;
        }>;
      };
      if (typeof navBat.getBattery === "function") {
        try {
          const b = await navBat.getBattery();
          batteryValid = true;
          battery = {
            charging: b.charging,
            chargingTime: b.chargingTime === Infinity ? -1 : b.chargingTime,
            dischargingTime: b.dischargingTime === Infinity ? -1 : b.dischargingTime,
            level: b.level,
          };
        } catch (err) {
          batteryError = safeErrorMessage(err);
        }
      }

      return {
        navigationType: navType,
        referrerOrUrl: document.referrer || window.location.href,
        gamepads,
        permissions,
        mediaQueries,
        batteryValid,
        batteryError,
        battery,
      };
    },
    formatPreview(data) {
      const d = data as { navigationType?: string; battery?: { level?: number; charging?: boolean } | null };
      const bat = d.battery ? `bat=${Math.round((d.battery.level ?? 0) * 100)}%` : "no-battery";
      return `nav=${d.navigationType} · ${bat}`;
    },
  },
  {
    id: "cf:#32",
    code: "#32",
    vendor: "cf",
    category: "browser-timing",
    title: "Web Worker performance.now() 时钟最小步进分辨率",
    summary: "在 Worker 内连续 5,000 次紧邻读取 performance.now()，取最小正差值探测浏览器时钟粗化粒度（Chrome 通常 ≈ 5 µs）",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=53 · 1 字段",
    timeoutMs: 3000,
    async collect() {
      const res = await runInWorker<{ minStepMs: string }>(
        WORKER_PERF_RESOLUTION_SCRIPT,
        null,
        2500
      );
      const num = Number(res.minStepMs);
      return {
        minStepMs: res.minStepMs,
        approxMicroseconds: Number.isFinite(num) ? Math.round(num * 10000) / 10 : null,
      };
    },
    formatPreview(data) {
      const d = data as { approxMicroseconds?: number | null; minStepMs?: string };
      return d.approxMicroseconds !== null
        ? `minStep ≈ ${d.approxMicroseconds} µs (${d.minStepMs} ms)`
        : String(d.minStepMs);
    },
  },
  {
    id: "cf:#34",
    code: "#34",
    vendor: "cf",
    category: "browser-timing",
    title: "零载荷 Canary 占位探针 #3",
    summary: "第 3 枚服务端 0 字段占位探针，仅执行标准反沙箱检查与状态推进",
    mode: "noop",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=248 · 0 字段（1 B）",
    collect() {
      // eslint-disable-next-line no-eval
      const globalThisMatches = (0, eval)("this") === globalThis;
      return { status: 3, globalThisMatches, fields: 0, note: "Zero-payload canary probe" };
    },
    formatPreview(data) {
      const d = data as { globalThisMatches?: boolean };
      return `status=3 · antiSandbox=${d.globalThisMatches}`;
    },
  },
  {
    id: "cf:#37",
    code: "#37",
    vendor: "cf",
    category: "browser-timing",
    title: "Canvas 彩色 Emoji 渲染能力检测（🇺🇸 像素色度）",
    summary: "在离屏 Canvas 绘制 '🇺🇸' 检查非透明像素是否存在 R!=G||R!=B 的彩色像素，专抓缺少彩色 Emoji 字体的无头 Linux",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=251 · 1 字段",
    collect() {
      const canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext("2d");
      if (!ctx) return { status: "ctx_unavailable", hasColorPixel: false };
      ctx.textBaseline = "top";
      ctx.font = "14px sans-serif";
      ctx.fillText("🇺🇸", 0, 0);
      const { data } = ctx.getImageData(0, 0, 16, 16);
      let hasColor = false;
      let sampleRgba: number[] | null = null;
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const a = data[i + 3];
        if (a !== 0 && (r !== g || r !== b)) {
          hasColor = true;
          sampleRgba = [r, g, b, a];
          break;
        }
      }
      return {
        status: hasColor ? "color_emoji_supported" : "monochrome_or_missing",
        hasColorPixel: hasColor,
        sampleColorPixelRgba: sampleRgba,
      };
    },
    formatPreview(data) {
      const d = data as { status?: string; sampleColorPixelRgba?: number[] | null };
      return `${d.status}${d.sampleColorPixelRgba ? ` rgba(${d.sampleColorPixelRgba.join(",")})` : ""}`;
    },
  },
  {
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
      const htmlAttrs = Array.from(document.documentElement.attributes, (a) => a.name);
      const bodyAttrs = Array.from(document.body.attributes, (a) => a.name);
      const customTags = new Set<string>();
      const all = document.getElementsByTagName("*");
      for (let i = 0; i < all.length; i++) {
        const tag = all[i].tagName.toLowerCase();
        if (tag.includes("-")) customTags.add(tag);
      }
      let hasUiPath = false;
      for (const node of Array.from(document.head.childNodes)) {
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
  },
];
