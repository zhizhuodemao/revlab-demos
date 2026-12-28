import type { ProbeDefinition } from "../../core/types";
import { runInWorker } from "../../core/utils";

/**
 * Assemble a self-authored WebAssembly SIMD128 (v128 / 0xfd) module exporting
 * 4 CPU SIMD128 micro-benchmark kernels matching #16 (pc=636165):
 *   k0(n): i32x4.mul / i32x4.add / v128.xor loop
 *   k1(n): i16x8.add / i16x8.sub / i16x8.shl loop
 *   k2(n): i8x16.shuffle + v128.xor byte-lane permute loop
 *   k3(n): f32x4.mul / f32x4.add / f32x4.sub floating-point SIMD loop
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
  const i32x4Const = (a: number, b: number, c: number, d: number): number[] => {
    const buf = new ArrayBuffer(16);
    const dv = new DataView(buf);
    dv.setInt32(0, a, true);
    dv.setInt32(4, b, true);
    dv.setInt32(8, c, true);
    dv.setInt32(12, d, true);
    return [0xfd, 0x0c, ...Array.from(new Uint8Array(buf))];
  };
  const f32x4Const = (a: number, b: number, c: number, d: number): number[] => {
    const buf = new ArrayBuffer(16);
    const dv = new DataView(buf);
    dv.setFloat32(0, a, true);
    dv.setFloat32(4, b, true);
    dv.setFloat32(8, c, true);
    dv.setFloat32(12, d, true);
    return [0xfd, 0x0c, ...Array.from(new Uint8Array(buf))];
  };
  const simdOp = (opcode: number): number[] => [0xfd, ...leb(opcode)];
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

  // Common v128 SIMD128 loop helper: param 0 = n, local 1 = i(i32), local 2 = acc(v128), local 3 = c1(v128)
  const makeSimdLoopBody = (
    initAcc: number[],
    initC1: number[],
    stepOps: number[],
    extractOp: number[]
  ): number[] => {
    const body = [
      0x02, // 2 local decl groups
      0x01, 0x7f, // local 1: i32 (i)
      0x02, 0x7b, // local 2, 3: v128 (acc, c1)
      ...initAcc,
      0x21, 0x02, // local.set acc
      ...initC1,
      0x21, 0x03, // local.set c1
      0x03, 0x40, // loop
      0x20, 0x01, // local.get i
      0x20, 0x00, // local.get n
      0x49, // i32.lt_u
      0x04, 0x40, // if
      ...stepOps,
      0x20, 0x01,
      0x41, 0x01,
      0x6a, // i + 1
      0x21, 0x01, // local.set i
      0x0c, 0x01, // br 1 (continue loop)
      0x0b, // end if
      0x0b, // end loop
      0x20, 0x02, // local.get acc
      ...extractOp,
      0x0b, // end func
    ];
    return [...leb(body.length), ...body];
  };

  // k0: i32x4 mul + add + v128.xor (SIMD opcodes: i32x4.mul=0xb5, i32x4.add=0xae, v128.xor=0x51, i32x4.extract_lane=0x1b)
  const k0 = makeSimdLoopBody(
    i32x4Const(1, 3, 5, 7),
    i32x4Const(1664525, 2246822519 | 0, 3266489917 | 0, 668265263),
    [
      0x20, 0x02,
      0x20, 0x03,
      ...simdOp(0xb5), // i32x4.mul
      ...i32x4Const(1013904223, 374761393, 668265263, 1274126177),
      ...simdOp(0xae), // i32x4.add
      0x20, 0x02,
      ...simdOp(0x51), // v128.xor
      0x21, 0x02,
    ],
    [...simdOp(0x1b), 0x00] // i32x4.extract_lane 0
  );

  // k1: i16x8 add + sub + shl (i16x8.add=0x8e, i16x8.sub=0x91, i16x8.shl=0x8b, i32x4.extract_lane=0x1b)
  const k1 = makeSimdLoopBody(
    i32x4Const(0x12345678, 0x23456789, 0x3456789a, 0x456789ab),
    i32x4Const(0x01030507, 0x090b0d0f, 0x11131517, 0x191b1d1f),
    [
      0x20, 0x02,
      0x20, 0x03,
      ...simdOp(0x8e), // i16x8.add
      0x20, 0x02,
      0x41, 0x03,
      ...simdOp(0x8b), // i16x8.shl
      ...simdOp(0x51), // v128.xor
      0x20, 0x03,
      ...simdOp(0x91), // i16x8.sub
      0x21, 0x02,
    ],
    [...simdOp(0x1b), 0x00]
  );

  // k2: i8x16.shuffle + v128.xor (i8x16.shuffle=0x0d + 16 lane indices)
  const k2 = makeSimdLoopBody(
    i32x4Const(0x0f1e2d3c, 0x4b5a6978, 0x8796a5b4 | 0, 0xc3d2e1f0 | 0),
    i32x4Const(0x13579bdf, 0x2468ace0, 0xfdb97531 | 0, 0x0eca8642),
    [
      0x20, 0x02,
      0x20, 0x03,
      ...simdOp(0x0d), // i8x16.shuffle
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
      0x20, 0x02,
      ...simdOp(0x51), // v128.xor
      0x21, 0x02,
    ],
    [...simdOp(0x1b), 0x00]
  );

  // k3: f32x4 mul + add + sub (f32x4.mul=0xe6, f32x4.add=0xe4, f32x4.sub=0xe5, f32x4.extract_lane=0x1f, i32.reinterpret_f32=0xbc)
  void f32Bytes;
  const k3 = makeSimdLoopBody(
    f32x4Const(1.5, 2.25, 3.125, 4.0625),
    f32x4Const(1.000001, 0.999999, 1.000002, 0.999998),
    [
      0x20, 0x02,
      0x20, 0x03,
      ...simdOp(0xe6), // f32x4.mul
      ...f32x4Const(0.5, 0.25, 0.125, 0.0625),
      ...simdOp(0xe4), // f32x4.add
      ...f32x4Const(0.499999, 0.249999, 0.124999, 0.062499),
      ...simdOp(0xe5), // f32x4.sub
      0x21, 0x02,
    ],
    [...simdOp(0x1f), 0x00, 0xbc] // f32x4.extract_lane 0 -> i32.reinterpret_f32
  );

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
    var tDec0 = performance.now();
    var bytes = new Uint8Array(payload.bytes);
    var decMs = performance.now() - tDec0;
    var tInit0 = performance.now();
    var instRes = await WebAssembly.instantiate(bytes.buffer, {});
    var initMs = decMs + (performance.now() - tInit0);
    var exports = instRes.instance.exports;
    var order = payload.order;
    var iters = payload.iters;
    var rounds = payload.rounds || 3;
    var warmup = payload.warmup || 50000;
    var matrix = [];
    for (var d = 0; d < order.length; d++) matrix.push([]);
    var accSink = 0;
    // Exact pc=636165 scheduling: rounds outer, kernels inner, warmup before EVERY timed run
    var tRun0 = performance.now();
    for (var r = 0; r < rounds; r++) {
      for (var i = 0; i < order.length; i++) {
        var fn = exports["k" + order[i]];
        var count = iters[i];
        fn(Math.min(count, warmup) >>> 0);
        var ts = performance.now();
        var ret = fn(count >>> 0);
        var dt = performance.now() - ts;
        accSink += ret;
        matrix[i].push(dt);
      }
    }
    var totalMs = performance.now() - tRun0;
    self.__revlabWasmSink = accSink;
    self.postMessage({
      order: order,
      iters: iters,
      roundMatrixMs: matrix,
      instantiateMs: initMs,
      totalRunMs: totalMs,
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

export const probe: ProbeDefinition = {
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
        { bytes: Array.from(wasmBytes), order, iters, rounds: 3, warmup: 50000 },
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
  };
