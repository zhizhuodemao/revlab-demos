import type { ProbeDefinition } from "../../core/types";
import { float64ToUint32Pair } from "../../core/utils";

// 11 pure-JS polyfills matching #12 (fn_692760)
const acoshPoly = (x: number) => Math.log(x + Math.sqrt(x * x - 1));

const asinhPoly = (x: number) => {
  const ax = Math.abs(x);
  if (ax < Math.pow(2, -28)) return x;
  const y =
    ax > Math.pow(2, 28)
      ? Math.log(ax) + Math.LN2
      : Math.log(2 * ax + 1 / Math.sqrt(x * x + 1));
  return x < 0 ? -y : y;
};

const atanhPoly = (x: number) => Math.log((1 + x) / (1 - x)) / 2;

const cbrtPoly = (x: number) => {
  const y = Math.pow(Math.abs(x), 1 / 3);
  return x < 0 ? -y : y;
};

const coshPoly = (x: number) => (Math.exp(x) + Math.exp(-x)) / 2;

const expm1Poly = (x: number) => Math.exp(x) - 1;

const hypotPoly = (...args: number[]) => {
  let max = 0;
  let sum = 0;
  for (let i = 0; i < args.length; i++) {
    const a = Math.abs(args[i]);
    if (a > max) {
      const r = max / a;
      sum *= r * r;
      max = a;
    }
    if (max !== 0) {
      const r = a / max;
      sum += r * r;
    }
  }
  return max * Math.sqrt(sum);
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

export const probe: ProbeDefinition = {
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
  };
