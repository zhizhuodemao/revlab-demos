import type { ProbeDefinition } from "../../core/types";
import { bytesToHex, safeErrorMessage, sha256Hex } from "../../core/utils";

const WEBGPU_LIMIT_NAMES = [
  "maxTextureDimension1D",
  "maxTextureDimension2D",
  "maxTextureDimension3D",
  "maxTextureArrayLayers",
  "maxBindGroups",
  "maxBindGroupsPlusVertexBuffers",
  "maxBindingsPerBindGroup",
  "maxDynamicUniformBuffersPerPipelineLayout",
  "maxDynamicStorageBuffersPerPipelineLayout",
  "maxSampledTexturesPerShaderStage",
  "maxSamplersPerShaderStage",
  "maxStorageBuffersPerShaderStage",
  "maxStorageTexturesPerShaderStage",
  "maxUniformBuffersPerShaderStage",
  "maxUniformBufferBindingSize",
  "maxStorageBufferBindingSize",
  "minUniformBufferOffsetAlignment",
  "minStorageBufferOffsetAlignment",
  "maxVertexBuffers",
  "maxBufferSize",
  "maxVertexAttributes",
  "maxVertexBufferArrayStride",
  "maxInterStageShaderVariables",
  "maxColorAttachments",
  "maxColorAttachmentBytesPerSample",
  "maxComputeWorkgroupStorageSize",
  "maxComputeInvocationsPerWorkgroup",
  "maxComputeWorkgroupSizeX",
  "maxComputeWorkgroupSizeY",
  "maxComputeWorkgroupSizeZ",
  "maxComputeWorkgroupsPerDimension",
  "minSubgroupSize",
  "maxSubgroupSize",
  "maxImmediateSize",
  "maxStorageBuffersInFragmentStage",
  "maxStorageTexturesInFragmentStage",
  "maxStorageBuffersInVertexStage",
  "maxStorageTexturesInVertexStage",
] as const;

const WEBGL2_INTERNAL_FORMATS = [
  33321, 36756, 33330, 33329, 33332, 33331, 33334, 33333, 33323, 36757, 33336,
  33335, 33338, 33337, 33340, 33339, 32849, 36758, 35905, 36221, 36239, 36215,
  36233, 36209, 36227, 32856, 36759, 35907, 32857, 36220, 36238, 36975, 36214,
  36232, 36208, 36226, 34842, 34836, 35898, 35901, 33325, 33326, 33327, 33328,
  33189, 33190, 36012, 36168, 35056, 36013, 32854, 32855, 36194,
] as const;

/** Exact fn_207699: TextDecoder("iso-8859-1").decode(buf) -> SHA-256 -> prefix 32 */
async function cfBufferSha256_32(buf: ArrayBuffer | ArrayBufferView): Promise<string> {
  const latin1 = new TextDecoder("iso-8859-1").decode(buf);
  return (await sha256Hex(latin1)).slice(0, 32);
}

const EMOJI_10 = ["😀", "🤣", "😱", "👍", "🔥", "🚀", "🧠", "🐶", "🏠", "☀️"] as const;

function readCtxAttrs2d(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const fn = (ctx as CanvasRenderingContext2D & { getContextAttributes?: () => Record<string, unknown> })
    .getContextAttributes;
  if (typeof fn !== "function") return null;
  const a = fn.call(ctx);
  return [
    a.alpha ? 1 : 0,
    a.colorSpace ?? "srgb",
    a.colorType ?? "unorm8",
    a.desynchronized ? 1 : 0,
    a.willReadFrequently ? 1 : 0,
  ];
}

function readWebglCtxAttrs(gl: WebGLRenderingContext | WebGL2RenderingContext) {
  const a = gl.getContextAttributes();
  if (!a) return null;
  return [
    a.alpha ? 1 : 0,
    a.antialias ? 1 : 0,
    a.depth ? 1 : 0,
    a.desynchronized ? 1 : 0,
    a.failIfMajorPerformanceCaveat ? 1 : 0,
    a.powerPreference ?? "default",
    a.premultipliedAlpha ? 1 : 0,
    a.preserveDrawingBuffer ? 1 : 0,
    a.stencil ? 1 : 0,
  ];
}

const CF_WEBGL_VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}";

const CF_WEBGL_FS_16X16 =
  "precision mediump float;void main(){gl_FragColor=vec4(sin(1.0),cos(1.0),sin(1.0)*cos(1.0),1.0);}";

const CF_WEBGL_FS_HIGHP_4X1 = `precision highp float;
void main() {
  float a = gl_FragCoord.x;
  float b = 1.0;
  for (int i = 0; i < 20; i++) { b = b * 1.1 + 0.001; }
  float c = sin(cos(sin(cos(a * 0.1))));
  float d = 1.0;
  for (int i = 0; i < 10; i++) { d = inversesqrt(d + 0.01); }
  float e = fract(a * 12345.6789);
  gl_FragColor = vec4(
    fract(b * 0.5 + 0.5),
    fract(c * 0.5 + 0.5),
    fract(d * 0.5 + 0.5),
    fract(e)
  );
}`;

const CF_WEBGPU_WGSL =
  "@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{var p=array<vec2f,3>(vec2f(0,.5),vec2f(-.5,-.5),vec2f(.5,-.5));return vec4f(p[i],0,1);}@fragment fn fs()->@location(0) vec4f{return vec4f(sin(1.0),cos(1.0),sin(1.0)*cos(1.0),1.0);}";

async function renderWebglShaders(
  gl: WebGLRenderingContext
): Promise<{ shader16x16Hash32: string; highp4x1: [string, number] }> {
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, CF_WEBGL_VS);
  const fs16 = compile(gl.FRAGMENT_SHADER, CF_WEBGL_FS_16X16);
  const fsHighp = compile(gl.FRAGMENT_SHADER, CF_WEBGL_FS_HIGHP_4X1);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );

  let shader16x16Hash32 = "unavailable";
  if (gl.getShaderParameter(fs16, gl.COMPILE_STATUS)) {
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs16);
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      const loc = gl.getAttribLocation(prog, "p");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      gl.canvas.width = 16;
      gl.canvas.height = 16;
      gl.viewport(0, 0, 16, 16);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      const px = new Uint8Array(16 * 16 * 4);
      gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, px);
      shader16x16Hash32 = await cfBufferSha256_32(px.buffer);
    }
    gl.deleteProgram(prog);
  }
  gl.deleteShader(fs16);

  let highp4x1: [string, number] = ["error", 0];
  try {
    const pFmt = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const highpSupported = pFmt && pFmt.precision > 0 ? 1 : 0;
    if (gl.getShaderParameter(fsHighp, gl.COMPILE_STATUS)) {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fsHighp);
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        const loc = gl.getAttribLocation(prog, "p");
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.canvas.width = 4;
        gl.canvas.height = 1;
        gl.viewport(0, 0, 4, 1);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        const px = new Uint8Array(16);
        gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        highp4x1 = [bytesToHex(px), highpSupported];
      }
      gl.deleteProgram(prog);
    }
  } catch {
    highp4x1 = ["error", 0];
  }

  gl.deleteShader(vs);
  gl.deleteShader(fsHighp);
  gl.deleteBuffer(buf);
  return { shader16x16Hash32, highp4x1 };
}

/** Exact fn_595819 Canvas 2D 48x48 scaled composite drawing */
async function renderCfCanvas2dComposite(): Promise<string> {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "unavailable";
  const sc = 48 / 125;
  ctx.scale(sc, sc);

  const ops: Array<Array<number | string>> = [
    [3, 11, "#F38020", 9, 14, 93, 48, 116, 111],
    [4, 58, 55, 31, 28, 1.4441705959829747, 0.5401125108618993, 4.052233984744969],
    [1, 16, "#809980", "27.77777777777778px aanotafontaa", 0, "Ry", 13, 67],
    [2, 3, "#FF6633", 54, 5, 54, 90, 32, 74, 71, 120],
    [2, 4, "#B3B31A", 76, 0, 1, 49, 103, 67, 49, 125],
    [4, 56, 57, 14, 8, 1.2273132071162383, 4.1926143018618225, 2.8853539230051624],
    [1, 14, "#809900", "11.904761904761905px aanotafontaa", 1, "@H1", 30, 73],
  ];
  const grads: Array<[number, number, number, number, number, number, number, string, string]> = [
    [0, 33, 18, 8, 42, 10, 226, "#809900", "#404041"],
    [0, 77, 98, 2, 27, 30, 206, "#809900", "#404041"],
    [0, 108, 12, 10, 65, 118, 169, "#1AB399", "#E666B3"],
    [0, 46, 47, 0, 101, 108, 207, "#4DB380", "#FF4D4D"],
    [0, 119, 123, 3, 109, 90, 137, "#E6B333", "#3366E6"],
    [0, 34, 47, 1, 37, 59, 245, "#809900", "#404041"],
  ];

  for (let i = 0; i < ops.length; i++) {
    if (i < grads.length) {
      const g = grads[i];
      const rg = ctx.createRadialGradient(g[1], g[2], g[3], g[4], g[5], g[6]);
      rg.addColorStop(0, g[7]);
      rg.addColorStop(1, g[8]);
      ctx.fillStyle = rg;
    }
    const op = ops[i];
    const kind = op[0] as number;
    let shouldFill = false;
    if (kind === 1) {
      ctx.shadowBlur = op[1] as number;
      ctx.shadowColor = op[2] as string;
      ctx.font = op[3] as string;
      if (op[4]) ctx.strokeText(op[5] as string, op[6] as number, op[7] as number);
      else ctx.fillText(op[5] as string, op[6] as number, op[7] as number);
    } else if (kind === 2) {
      ctx.shadowBlur = op[1] as number;
      ctx.shadowColor = op[2] as string;
      ctx.beginPath();
      ctx.moveTo(op[3] as number, op[4] as number);
      ctx.bezierCurveTo(
        op[5] as number,
        op[6] as number,
        op[7] as number,
        op[8] as number,
        op[9] as number,
        op[10] as number
      );
      ctx.stroke();
      shouldFill = true;
    } else if (kind === 3) {
      ctx.shadowBlur = op[1] as number;
      ctx.shadowColor = op[2] as string;
      ctx.beginPath();
      ctx.moveTo(op[3] as number, op[4] as number);
      ctx.quadraticCurveTo(op[5] as number, op[6] as number, op[7] as number, op[8] as number);
      ctx.stroke();
      shouldFill = true;
    } else if (kind === 4) {
      ctx.beginPath();
      if (typeof ctx.ellipse === "function") {
        ctx.ellipse(
          op[1] as number,
          op[2] as number,
          op[3] as number,
          op[4] as number,
          op[5] as number,
          op[6] as number,
          op[7] as number
        );
      } else {
        ctx.arc(op[1] as number, op[2] as number, op[3] as number, op[5] as number, op[6] as number);
      }
      ctx.stroke();
      shouldFill = true;
    }
    if (shouldFill) ctx.fill();
    ctx.shadowBlur = 0;
  }

  const img = ctx.getImageData(0, 0, 48, 48);
  return cfBufferSha256_32(img.data.buffer);
}

/** Exact fn_517935 49x44 3-circle multiply + evenodd cutout painter */
function paintThreeCircles49x44(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
) {
  ctx.scale(0.4, 0.4);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#f2f";
  ctx.beginPath();
  ctx.arc(40, 40, 40, 0, 2 * Math.PI, true);
  ctx.closePath();
  ctx.fill();

  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#2ff";
  ctx.beginPath();
  ctx.arc(80, 40, 40, 0, 2 * Math.PI, true);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ff2";
  ctx.beginPath();
  ctx.arc(60, 80, 40, 0, 2 * Math.PI, true);
  ctx.closePath();
  ctx.fill();

  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(61, 53, 20, 0, 2 * Math.PI, true);
  ctx.arc(61, 53, 10, 0, 2 * Math.PI, true);
  ctx.fill("evenodd");
}

export const probe: ProbeDefinition = {
    id: "cf:#11",
    code: "#11",
    vendor: "cf",
    category: "graphics-media",
    title: "Canvas 2D / OffscreenCanvas / WebGL 1&2 / WebGPU 全图形管线",
    summary: "采集 Canvas 2D 复合绘制与稳定性、10 Emoji TextMetrics、WebGL1/2 厂商渲染器/精度/53 像素格式、WebGPU 38 限值与软件回退探测",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=122 · 19 字段（全包体积最重）",
    timeoutMs: 6000,
    async collect() {
      // [0] & [1] Exact fn_595819 Canvas 2D 48x48 scaled composite drawing hash
      const canvas2dHash32 = await renderCfCanvas2dComposite();

      let canvasStability = [0, 0, 0];
      let canvasResample3: unknown[] | null = null;
      let canvasMultiplyStability6: number[] = [0, 0, 0, 0, 0, 0];
      let canvas2x2ArcRgba = "";
      let emojiUniqueGroups = 0;
      let emojiStepSum = 0;
      let emojiMetrics10: unknown[] = [];
      let ctxAttrsPair: unknown[] = [];
      let colorGamutTests: unknown[] = [];
      let threeCirclesMainHash32 = "";
      let offscreenCheck: Record<string, unknown> = { supported: false };

      {
        // [6] Exact fn_488418 + fn_727397 verbatim 3-element Canvas stability/AA/noise suite:
        //   [0]: subpixel/grayscale AA detection via 80x24 "Hwmqxli" + grayscale(1) difference downsample -> 0 | 1 | 2
        //   [1]: fn_727397 16x16 2-canvas anti-fake-canvas check (differs at (0,0) vs (1,0)) -> 1 if identical (fake), 0 if normal
        //   [2]: 16x16 #f06d06 double fillRect + readback noise check -> 1 if mutated (noise), 0 if deterministic
        const aaC1 = document.createElement("canvas");
        const aaC2 = document.createElement("canvas");
        const ctx1 = aaC1.getContext("2d", { willReadFrequently: true });
        const ctx2 = aaC2.getContext("2d", { willReadFrequently: true });
        let aaLevel = 0;
        let fakeCanvasIdentical = 0;
        let solidNoiseFlag = 0;

        if (ctx1) {
          // Part 0: 80x24 "Hwmqxli" + grayscale(1) difference downsample (fn_488418@488431-489860)
          const drawHwmqxli = () => {
            aaC1.width = 80;
            aaC1.height = 24;
            ctx1.fillStyle = "#ffffff";
            ctx1.fillRect(0, 0, aaC1.width, aaC1.height);
            ctx1.fillStyle = "#000000";
            ctx1.font = "16px Arial";
            ctx1.textBaseline = "top";
            ctx1.fillText("Hwmqxli", 2, 4);
          };
          drawHwmqxli();
          let diffDetected = 0;
          if (ctx2) {
            try {
              aaC2.width = 80;
              aaC2.height = 24;
              if (ctx2.filter !== undefined && ctx2.filter !== null) {
                ctx2.filter = "grayscale(1)";
                if (ctx2.filter === "grayscale(1)") {
                  ctx2.drawImage(aaC1, 0, 0);
                  ctx2.filter = "none";
                  ctx2.globalCompositeOperation = "difference";
                  ctx2.drawImage(aaC1, 0, 0);
                  ctx2.globalCompositeOperation = "source-over";
                  aaC1.width = 1;
                  aaC1.height = 1;
                  ctx1.drawImage(aaC2, 0, 0, 80, 24, 0, 0, 1, 1);
                  const dpx = ctx1.getImageData(0, 0, 1, 1).data;
                  diffDetected = dpx[0] > 1 || dpx[1] > 1 || dpx[2] > 1 ? 1 : 0;
                }
              }
            } catch {
              diffDetected = 0;
              ctx2.filter = "none";
              ctx2.globalCompositeOperation = "source-over";
            }
          }
          if (diffDetected) {
            aaLevel = 1;
          } else {
            drawHwmqxli();
            const px = ctx1.getImageData(0, 0, aaC1.width, aaC1.height).data;
            for (let i = 0; i < px.length; i += 4) {
              const r = px[i];
              const g = px[i + 1];
              const b = px[i + 2];
              const a = px[i + 3];
              if (a > 0 && (r < 250 || g < 250 || b < 250)) {
                aaLevel = 2;
                if (r !== g || g !== b) {
                  aaLevel = 1;
                  break;
                }
              }
            }
          }

          // Part 1: Exact fn_727397(ctx1, 0) vs fn_727397(ctx2, 1) on 16x16 canvases
          const paint727397 = (ctx: CanvasRenderingContext2D, xOff: number) => {
            ctx.fillStyle = "#f06d06";
            ctx.fillRect(0, 0, 16, 16);
            ctx.fillStyle = "#0000ff";
            ctx.beginPath();
            ctx.arc(8, 8, 5, 0, 2 * Math.PI);
            ctx.fill();
            ctx.fillStyle = "#00ff00";
            ctx.font = "8px serif";
            ctx.fillText("_a6da7b7a29d61d225d618b26", 3, 12);
            ctx.fillRect(xOff, 0, 1, 1);
          };
          aaC1.width = 16;
          aaC1.height = 16;
          aaC2.width = 16;
          aaC2.height = 16;
          if (ctx2) {
            paint727397(ctx1, 0);
            paint727397(ctx2, 1);
            const d1 = ctx1.getImageData(0, 0, 16, 16).data;
            const d2 = ctx2.getImageData(0, 0, 16, 16).data;
            let allEqual = 1;
            for (let i = 0; i < d1.length; i++) {
              if (d1[i] !== d2[i]) {
                allEqual = 0;
                break;
              }
            }
            fakeCanvasIdentical = allEqual;
          }

          // Part 2: 16x16 #f06d06 double fillRect + (0,0,1,1) readback stability (fn_488418@490252)
          aaC1.width = 16;
          aaC1.height = 16;
          ctx1.fillStyle = "#f06d06";
          ctx1.fillRect(0, 0, 16, 16);
          const p1 = ctx1.getImageData(0, 0, 1, 1).data;
          ctx1.fillRect(0, 0, 16, 16);
          const p2 = ctx1.getImageData(0, 0, 1, 1).data;
          solidNoiseFlag = p1[0] !== p2[0] || p1[1] !== p2[1] || p1[2] !== p2[2] ? 1 : 0;
        }
        const sctx = ctx1!;
        canvasStability = [aaLevel, fakeCanvasIdentical, solidNoiseFlag];

        // [7] Exact fn_591191 2x2 -> 257x158 drawImage resample probe
        try {
          const srcC = document.createElement("canvas");
          srcC.width = 2;
          srcC.height = 2;
          const srcCtx = srcC.getContext("2d", {
            alpha: false,
            colorSpace: "srgb",
            colorType: "unorm8",
            willReadFrequently: true,
          } as CanvasRenderingContext2DSettings);
          const dstC = document.createElement("canvas");
          dstC.width = 257;
          dstC.height = 158;
          const dstCtx = dstC.getContext("2d", {
            alpha: false,
            colorSpace: "srgb",
            colorType: "unorm8",
            willReadFrequently: false,
          } as CanvasRenderingContext2DSettings);
          if (srcCtx && dstCtx) {
            const img = srcCtx.createImageData(2, 2);
            for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
            img.data[12] = 255;
            img.data[13] = 131;
            img.data[14] = 2;
            srcCtx.putImageData(img, 0, 0);
            dstCtx.fillStyle = "#000";
            dstCtx.fillRect(0, 0, 257, 158);
            dstCtx.imageSmoothingEnabled = true;
            dstCtx.drawImage(srcC, 0, 0, 256, 256);
            const pxA = Array.from(dstCtx.getImageData(107, 157, 1, 1).data);
            const pxB = Array.from(dstCtx.getImageData(256, 128, 1, 1).data);
            canvasResample3 = [pxA, pxB, readCtxAttrs2d(dstCtx)];
          }
        } catch {
          canvasResample3 = null;
        }

        // [13][0] Exact fn_517935 2x2 black + (2,2,1,1) white + arc(0,0,2,0,1,true) RGBA string
        const c2 = document.createElement("canvas");
        c2.width = 2;
        c2.height = 2;
        const c2ctx = c2.getContext("2d", { willReadFrequently: true })!;
        c2ctx.fillStyle = "#000";
        c2ctx.fillRect(0, 0, 2, 2);
        c2ctx.fillStyle = "#fff";
        c2ctx.fillRect(2, 2, 1, 1);
        c2ctx.beginPath();
        c2ctx.arc(0, 0, 2, 0, 1, true);
        c2ctx.closePath();
        c2ctx.fill();
        canvas2x2ArcRgba = Array.from(c2ctx.getImageData(0, 0, 2, 2).data).join(",") + ",";

        // [13][1..2] & [13][5] 10 Emoji x 12 TextMetrics
        c2ctx.font = "16px sans-serif";
        const seenEmojiKeys = new Set<string>();
        emojiMetrics10 = EMOJI_10.map((em) => {
          const m = c2ctx.measureText(em);
          const asc = m.actualBoundingBoxAscent ?? 0;
          const desc = m.actualBoundingBoxDescent ?? 0;
          seenEmojiKeys.add(`${m.width}:${asc}:${desc}`);
          emojiStepSum += (m.width + asc + desc) * 0.00001;
          return [
            m.width ?? null,
            m.actualBoundingBoxLeft ?? null,
            m.actualBoundingBoxRight ?? null,
            m.actualBoundingBoxAscent ?? null,
            m.actualBoundingBoxDescent ?? null,
            m.fontBoundingBoxAscent ?? null,
            m.fontBoundingBoxDescent ?? null,
            m.emHeightAscent ?? null,
            m.emHeightDescent ?? null,
            m.hangingBaseline ?? null,
            m.alphabeticBaseline ?? null,
            m.ideographicBaseline ?? null,
          ];
        });
        emojiUniqueGroups = seenEmojiKeys.size;

        // [13][6] 2 x 5-tuple Canvas 2D getContextAttributes()
        ctxAttrsPair = [readCtxAttrs2d(c2ctx), readCtxAttrs2d(sctx)];

        // [13][7] 4 colorSpace x colorType tests in exact wire format
        const combos: Array<[PredefinedColorSpace, string]> = [
          ["srgb", "unorm8"],
          ["display-p3", "unorm8"],
          ["srgb", "float16"],
          ["display-p3", "float16"],
        ];
        colorGamutTests = combos.map(([cs, ct]) => {
          try {
            const c = document.createElement("canvas");
            c.width = 4;
            c.height = 4;
            const gctx = c.getContext("2d", {
              colorSpace: cs,
              willReadFrequently: true,
              ...(ct === "float16" ? { colorType: "float16" } : {}),
            } as CanvasRenderingContext2DSettings);
            if (!gctx) return [cs, ct, 0, null, null];
            gctx.fillStyle = "color(display-p3 1 0.25 0.5)";
            gctx.fillRect(0, 0, 4, 4);
            const id = gctx.getImageData(1, 1, 1, 1, {
              colorSpace: cs,
              ...(ct === "float16" ? { pixelFormat: "rgba-float16" } : {}),
            } as ImageDataSettings);
            const pxFormat = (id as ImageData & { pixelFormat?: string }).pixelFormat ?? "rgba-unorm8";
            return [
              cs,
              ct,
              1,
              readCtxAttrs2d(gctx),
              [id.colorSpace ?? cs, pxFormat, id.data.length, id.data[0], id.data[1], id.data[2], id.data[3]],
            ];
          } catch {
            return [cs, ct, 0, null, null];
          }
        });

        // [8] & [13][3],[8..10] Exact 49x44 3-circle multiply + evenodd cutout + region diff + OffscreenCanvas parity
        const mainC = document.createElement("canvas");
        mainC.width = 49;
        mainC.height = 44;
        const mctx = mainC.getContext("2d", { willReadFrequently: true })!;
        paintThreeCircles49x44(mctx);
        const fullData = mctx.getImageData(0, 0, 49, 44).data;
        threeCirclesMainHash32 = await cfBufferSha256_32(fullData.buffer);

        const rects: Array<[number, number, number, number]> = [
          [7, 0, 21, 17],
          [7, 9, 21, 17],
        ];
        let diffRectCount = 0;
        let diffPixelTotal = 0;
        let diffMask = 0;
        for (let rIdx = 0; rIdx < rects.length; rIdx++) {
          const [rx, ry, rw, rh] = rects[rIdx];
          const sub = mctx.getImageData(rx, ry, rw, rh).data;
          let rectDiff = 0;
          for (let row = 0; row < rh; row++) {
            const fullRowOff = ((ry + row) * 49 + rx) * 4;
            const subRowOff = row * rw * 4;
            for (let col = 0; col < rw * 4; col++) {
              if (sub[subRowOff + col] !== fullData[fullRowOff + col]) {
                rectDiff++;
              }
            }
          }
          if (rectDiff > 0) {
            diffRectCount++;
            diffPixelTotal += rectDiff;
            diffMask |= 1 << rIdx;
          }
        }

        let offscreenDiffFlag = 0;
        let offscreenDiffCount = 0;
        if (typeof OffscreenCanvas !== "undefined") {
          try {
            const oc = new OffscreenCanvas(49, 44);
            const octx = oc.getContext("2d");
            if (octx) {
              // Exact fn_474195: drawImage(mainC, 0, 0) copies rendered pixels onto OffscreenCanvas
              octx.drawImage(mainC, 0, 0);
              const oData = octx.getImageData(0, 0, 49, 44).data;
              const oh = await cfBufferSha256_32(oData.buffer);
              for (let i = 0; i < oData.length; i++) {
                if (oData[i] !== fullData[i]) offscreenDiffCount++;
              }
              if (offscreenDiffCount > 0) offscreenDiffFlag = 1;
              offscreenCheck = {
                supported: true,
                transferToImageBitmap: typeof oc.transferToImageBitmap === "function" ? 1 : 0,
                createImageBitmap: typeof createImageBitmap === "function" ? 1 : 0,
                ctxAttrs: readCtxAttrs2d(octx),
                offscreenHash32: oh,
                mainHash32: threeCirclesMainHash32,
                hashesMatch: oh === threeCirclesMainHash32,
              };
            }
          } catch (err) {
            offscreenCheck = { supported: true, error: safeErrorMessage(err) };
          }
        }
        canvasMultiplyStability6 = [
          diffRectCount,
          diffPixelTotal,
          diffMask,
          0,
          offscreenDiffFlag,
          offscreenDiffCount,
        ];
      }

      // WebGL 1 (powerPreference: "low-power" matches CF fn_65677)
      const glCanvas = document.createElement("canvas");
      glCanvas.width = 16;
      glCanvas.height = 16;
      const gl = glCanvas.getContext("webgl", {
        powerPreference: "low-power",
      }) as WebGLRenderingContext | null;
      let webgl1: Record<string, unknown> = { available: false };
      let webgl1ShaderHash32 = "unavailable";
      let highp4x1: [string, number] = ["unavailable", 0];
      let vertexAttribBoundary: unknown = null;
      let webgl1ExtSet = new Set<string>();
      let webgl1Wire9: unknown[] | null = null;
      let webgl1Wire12: unknown[] | null = null;

      // WebGL 2 (also created before assembling [9][10] cross-check & [13][4] checksum)
      const gl2Canvas = document.createElement("canvas");
      gl2Canvas.width = 16;
      gl2Canvas.height = 16;
      const gl2 = gl2Canvas.getContext("webgl2", {
        powerPreference: "low-power",
      }) as WebGL2RenderingContext | null;
      let webgl2: Record<string, unknown> = { available: false };
      let webgl2Wire10: unknown[] | null = null;
      let webgl2Wire14: unknown[] | null = null;
      let webgl2Wire15: unknown[] | null = null;
      let webgl2ParamChecksum = 0;

      if (gl) {
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        const exts = gl.getSupportedExtensions() || [];
        webgl1ExtSet = new Set(exts);
        const precPairs: Array<[number, number]> = [
          [gl.FRAGMENT_SHADER, gl.HIGH_INT],
          [gl.FRAGMENT_SHADER, gl.HIGH_FLOAT],
          [gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT],
          [gl.FRAGMENT_SHADER, gl.LOW_FLOAT],
          [gl.FRAGMENT_SHADER, gl.MEDIUM_INT],
          [gl.FRAGMENT_SHADER, gl.LOW_INT],
          [gl.VERTEX_SHADER, gl.HIGH_FLOAT],
          [gl.VERTEX_SHADER, gl.HIGH_INT],
          [gl.VERTEX_SHADER, gl.MEDIUM_FLOAT],
          [gl.VERTEX_SHADER, gl.LOW_FLOAT],
          [gl.VERTEX_SHADER, gl.MEDIUM_INT],
          [gl.VERTEX_SHADER, gl.LOW_INT],
        ];
        const precisions: number[] = [];
        for (const [sh, pr] of precPairs) {
          const p = gl.getShaderPrecisionFormat(sh, pr);
          precisions.push(p?.rangeMin ?? 0, p?.rangeMax ?? 0, p?.precision ?? 0);
        }
        const shRes = await renderWebglShaders(gl);
        webgl1ShaderHash32 = shRes.shader16x16Hash32;
        highp4x1 = shRes.highp4x1;

        // [18] MAX_VERTEX_ATTRIBS boundary probe
        const maxAttribs = gl.getParameter(gl.MAX_VERTEX_ATTRIBS) as number;
        const initErr = gl.getError();
        const lost = gl.isContextLost();
        const inBoundVal = gl.getVertexAttrib(maxAttribs - 1, gl.VERTEX_ATTRIB_ARRAY_ENABLED);
        const inBoundErr = gl.getError();
        const oobVal = gl.getVertexAttrib(maxAttribs, gl.VERTEX_ATTRIB_ARRAY_ENABLED);
        const oobErr = gl.getError();
        vertexAttribBoundary = {
          maxVertexAttribs: maxAttribs,
          initialError: initErr,
          isContextLost: lost,
          inBound: [inBoundVal, inBoundErr],
          outOfBounds: [oobVal, oobErr],
        };

        const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
        const deriv = gl.getExtension("OES_standard_derivatives");
        const timerQ = gl.getExtension("EXT_disjoint_timer_query");
        const multiview = gl.getExtension("OVR_multiview2");
        const ctxAttrs9 = readWebglCtxAttrs(gl) ?? [0, 0, 0, 0, 0, "default", 0, 0, 0];
        const glAny = gl as WebGLRenderingContext & {
          drawingBufferColorSpace?: string;
          unpackColorSpace?: string;
        };

        // Exact 34-extension probe table from fn_198989 / fn_65677 ([9][2])
        const allExtsSet = new Set([...exts, ...(gl2?.getSupportedExtensions() || [])]);
        const sampledExtCandidates = [
          "ANGLE_instanced_arrays",
          "EXT_blend_minmax",
          "EXT_color_buffer_half_float",
          "EXT_disjoint_timer_query",
          "EXT_float_blend",
          "EXT_frag_depth",
          "EXT_shader_texture_lod",
          "EXT_texture_compression_bptc",
          "EXT_texture_compression_rgtc",
          "EXT_texture_filter_anisotropic",
          "EXT_sRGB",
          "KHR_parallel_shader_compile",
          "OES_element_index_uint",
          "OES_fbo_render_mipmap",
          "OES_standard_derivatives",
          "OES_texture_float",
          "OES_texture_float_linear",
          "OES_texture_half_float",
          "OES_texture_half_float_linear",
          "OES_vertex_array_object",
          "WEBGL_color_buffer_float",
          "WEBGL_compressed_texture_astc",
          "WEBGL_compressed_texture_etc",
          "WEBGL_compressed_texture_etc1",
          "WEBGL_compressed_texture_pvrtc",
          "WEBGL_compressed_texture_s3tc",
          "WEBGL_compressed_texture_s3tc_srgb",
          "WEBGL_debug_renderer_info",
          "WEBGL_debug_shaders",
          "WEBGL_depth_texture",
          "WEBGL_draw_buffers",
          "WEBGL_lose_context",
          "WEBGL_multi_draw",
          "WEBGL_provoking_vertex",
        ];
        let sampledExt: string | null = null;
        for (const name of sampledExtCandidates) {
          if (allExtsSet.has(name)) sampledExt = name;
        }
        // Note: query WebGL2 MSAA internal formats BEFORE enabling EXT_color_buffer_float on gl2
        // (calling getExtension("EXT_color_buffer_float") mutates context state and unlocks float MSAA).
        const gl2ProbeCanvas = document.createElement("canvas");
        const gl2Probe = gl2ProbeCanvas.getContext("webgl2", { powerPreference: "low-power" }) as WebGL2RenderingContext | null;
        const gl2Ref = gl2Probe
          ? [
              gl2Probe.getParameter(gl2Probe.MAX_TEXTURE_SIZE),
              gl2Probe.getParameter(gl2Probe.MAX_RENDERBUFFER_SIZE),
              Array.from(gl2Probe.getParameter(gl2Probe.MAX_VIEWPORT_DIMS) || []),
              gl2Probe.getExtension("EXT_color_buffer_float") ? 1 : 0,
              gl2Probe.getExtension("EXT_texture_filter_anisotropic") ? 1 : 0,
              gl2Probe.getExtension("OES_texture_float_linear") ? 1 : 0,
            ]
          : null;

        // Exact 15-element [9] table (fn_65677)
        webgl1Wire9 = [
          exts.length,
          exts.join(","),
          sampledExt,
          gl.getParameter(gl.MAX_TEXTURE_SIZE),
          gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
          Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS) || []),
          maxAttribs,
          gl.getParameter(gl.MAX_VARYING_VECTORS),
          gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS),
          precisions,
          gl2Ref,
          gl.getParameter(gl.VERSION),
          gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
          gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
          Array.from(gl.getParameter(gl.COMPRESSED_TEXTURE_FORMATS) || []),
        ];

        // Exact 35-element [12] table (fn_65677)
        webgl1Wire12 = [
          aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : null,
          deriv ? gl.getParameter(deriv.FRAGMENT_SHADER_DERIVATIVE_HINT_OES) : null,
          timerQ ? gl.getParameter(timerQ.GPU_DISJOINT_EXT) : null,
          timerQ ? 1 : 0,
          multiview ? gl.getParameter(38449) : null,
          ...ctxAttrs9,
          Array.from(gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) || []),
          Array.from(gl.getParameter(gl.ALIASED_LINE_WIDTH_RANGE) || []),
          gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS),
          gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS),
          gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
          gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE),
          gl.getParameter(gl.SUBPIXEL_BITS),
          gl.getParameter(gl.RED_BITS),
          gl.getParameter(gl.GREEN_BITS),
          gl.getParameter(gl.BLUE_BITS),
          gl.getParameter(gl.ALPHA_BITS),
          gl.getParameter(gl.DEPTH_BITS),
          gl.getParameter(gl.STENCIL_BITS),
          gl.getParameter(gl.SAMPLE_BUFFERS),
          gl.getParameter(gl.SAMPLES),
          gl.getParameter(gl.STENCIL_VALUE_MASK),
          gl.getParameter(gl.STENCIL_WRITEMASK),
          gl.getParameter(gl.STENCIL_BACK_VALUE_MASK),
          gl.getParameter(gl.STENCIL_BACK_WRITEMASK),
          glAny.drawingBufferColorSpace ?? "srgb",
          glAny.unpackColorSpace ?? "srgb",
        ];

        webgl1 = {
          available: true,
          loseContextExt: Boolean(gl.getExtension("WEBGL_lose_context")) ? 1 : 0,
          vendor: gl.getParameter(gl.VENDOR),
          renderer: gl.getParameter(gl.RENDERER),
          unmaskedVendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
          unmaskedRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null,
          version: gl.getParameter(gl.VERSION),
          shadingLanguageVersion: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
          extensionCount: exts.length,
          extensions: exts,
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
          maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
          maxViewportDims: Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS) || []),
          maxVertexAttribs: maxAttribs,
          maxVaryingVectors: gl.getParameter(gl.MAX_VARYING_VECTORS),
          maxFragmentUniformVectors: gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS),
          maxVertexUniformVectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
          maxAnisotropy: aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : null,
          contextAttributes: ctxAttrs9,
          shaderPrecisionCount: precisions.length,
          drawingBufferColorSpace: glAny.drawingBufferColorSpace ?? null,
        };
      }

      if (gl2) {
        const gl2Any = gl2 as WebGL2RenderingContext & {
          drawingBufferColorSpace?: string;
          unpackColorSpace?: string;
        };
        const gl2ParamEnums = [
          gl2.MAX_3D_TEXTURE_SIZE,
          gl2.MAX_ELEMENTS_VERTICES,
          gl2.MAX_ELEMENTS_INDICES,
          gl2.MAX_TEXTURE_LOD_BIAS,
          gl2.MAX_DRAW_BUFFERS,
          gl2.MAX_VERTEX_UNIFORM_COMPONENTS,
          gl2.MAX_FRAGMENT_UNIFORM_COMPONENTS,
          gl2.MAX_ARRAY_TEXTURE_LAYERS,
          gl2.MAX_PROGRAM_TEXEL_OFFSET,
          gl2.MAX_VARYING_COMPONENTS,
          gl2.MAX_TRANSFORM_FEEDBACK_SEPARATE_COMPONENTS,
          gl2.MAX_TRANSFORM_FEEDBACK_INTERLEAVED_COMPONENTS,
          gl2.MAX_TRANSFORM_FEEDBACK_SEPARATE_ATTRIBS,
          gl2.MAX_COLOR_ATTACHMENTS,
          gl2.MAX_SAMPLES,
          gl2.MAX_VERTEX_UNIFORM_BLOCKS,
          gl2.MAX_FRAGMENT_UNIFORM_BLOCKS,
          gl2.MAX_COMBINED_UNIFORM_BLOCKS,
          gl2.MAX_UNIFORM_BUFFER_BINDINGS,
          gl2.MAX_UNIFORM_BLOCK_SIZE,
          gl2.MAX_COMBINED_VERTEX_UNIFORM_COMPONENTS,
          gl2.MAX_COMBINED_FRAGMENT_UNIFORM_COMPONENTS,
          gl2.MAX_VERTEX_OUTPUT_COMPONENTS,
          gl2.MAX_FRAGMENT_INPUT_COMPONENTS,
          gl2.MAX_SERVER_WAIT_TIMEOUT,
          gl2.MAX_ELEMENT_INDEX,
          gl2.UNIFORM_BUFFER_OFFSET_ALIGNMENT,
          gl2.MIN_PROGRAM_TEXEL_OFFSET,
          gl2.MAX_CLIENT_WAIT_TIMEOUT_WEBGL,
          gl2.IMPLEMENTATION_COLOR_READ_FORMAT,
          gl2.IMPLEMENTATION_COLOR_READ_TYPE,
        ];
        const gl2NumericVals = gl2ParamEnums.map((e) => gl2.getParameter(e));
        // Exact 37-element [10] table (fn_163646)
        webgl2Wire10 = [
          ...gl2NumericVals,
          gl2.getParameter(gl2.VERSION),
          gl2.getParameter(gl2.SHADING_LANGUAGE_VERSION),
          Array.from(gl2.getParameter(gl2.COMPRESSED_TEXTURE_FORMATS) || []),
          readWebglCtxAttrs(gl2),
          gl2Any.drawingBufferColorSpace ?? "srgb",
          gl2Any.unpackColorSpace ?? "srgb",
        ];

        // Exact fn_120180 checksum over numeric entries of [10]
        const sortedNums = webgl2Wire10
          .filter((v): v is number => typeof v === "number")
          .sort((a, b) => a - b);
        let xorHash = 0;
        for (let i = 0; i < sortedNums.length; i++) {
          xorHash = (sortedNums[i] + i) ^ xorHash;
        }
        webgl2ParamChecksum = xorHash;

        // Exact 53-format MSAA matrix [14] (fn_163646)
        const msaaSamples53: Array<number[] | null> = [];
        let msaaSupportedCount = 0;
        for (const fmt of WEBGL2_INTERNAL_FORMATS) {
          try {
            const s = gl2.getInternalformatParameter(gl2.RENDERBUFFER, fmt, gl2.SAMPLES);
            if (s && s.length) {
              msaaSamples53.push(Array.from(s));
              msaaSupportedCount++;
            } else {
              msaaSamples53.push(null);
            }
          } catch {
            msaaSamples53.push(null);
          }
        }
        webgl2Wire14 = [
          msaaSamples53,
          gl2.getParameter(gl2.IMPLEMENTATION_COLOR_READ_FORMAT),
          gl2.getParameter(gl2.IMPLEMENTATION_COLOR_READ_TYPE),
          Array.from(WEBGL2_INTERNAL_FORMATS),
        ];

        const floatFormats = [33325, 33327, 34842, 33326, 33328, 34836, 35898];
        const extFloat = gl2.getExtension("EXT_color_buffer_float");
        const extHalfFloat = gl2.getExtension("EXT_color_buffer_half_float");
        const extTimer2 = gl2.getExtension("EXT_disjoint_timer_query_webgl2");
        const astcExt = gl2.getExtension("WEBGL_compressed_texture_astc") as
          | { getSupportedProfiles?: () => string[] }
          | null;
        const parallelExt = gl2.getExtension("KHR_parallel_shader_compile") as
          | { MAX_SHADER_COMPILER_THREADS_KHR?: number }
          | null;
        const floatFboFlags = floatFormats.map((fmt) => {
          const rb = gl2.createRenderbuffer();
          const fb = gl2.createFramebuffer();
          gl2.bindRenderbuffer(gl2.RENDERBUFFER, rb);
          gl2.renderbufferStorage(gl2.RENDERBUFFER, fmt, 4, 4);
          gl2.bindFramebuffer(gl2.FRAMEBUFFER, fb);
          gl2.framebufferRenderbuffer(gl2.FRAMEBUFFER, gl2.COLOR_ATTACHMENT0, gl2.RENDERBUFFER, rb);
          const ok = gl2.checkFramebufferStatus(gl2.FRAMEBUFFER) === gl2.FRAMEBUFFER_COMPLETE ? 1 : 0;
          gl2.deleteFramebuffer(fb);
          gl2.deleteRenderbuffer(rb);
          return ok;
        });
        const extProbe13Names = [
          "WEBGL_compressed_texture_s3tc",
          "WEBGL_compressed_texture_s3tc_srgb",
          "WEBGL_compressed_texture_pvrtc",
          "WEBGL_compressed_texture_astc",
          "WEBGL_compressed_texture_etc",
          "WEBGL_compressed_texture_etc1",
          "WEBGL_compressed_texture_atc",
          "EXT_texture_compression_bptc",
          "EXT_texture_compression_rgtc",
          "WEBGL_debug_shaders",
          "OES_draw_buffers_indexed",
          "NV_shader_noperspective_interpolation",
          "WEBGL_provoking_vertex",
        ];
        const extSource = webgl1ExtSet.size > 0 ? webgl1ExtSet : new Set(gl2.getSupportedExtensions() || []);
        const ext13Bitmap = extProbe13Names.map((n) => (extSource.has(n) ? 1 : 0));

        // Exact 5-element [15] table (fn_496031)
        webgl2Wire15 = [
          ext13Bitmap,
          [extFloat ? 1 : 0, extHalfFloat ? 1 : 0, extTimer2 ? 1 : 0],
          astcExt && typeof astcExt.getSupportedProfiles === "function"
            ? astcExt.getSupportedProfiles()
            : null,
          floatFboFlags,
          parallelExt && parallelExt.MAX_SHADER_COMPILER_THREADS_KHR
            ? gl2.getParameter(parallelExt.MAX_SHADER_COMPILER_THREADS_KHR)
            : null,
        ];

        webgl2 = {
          available: true,
          loseContextExt: Boolean(gl2.getExtension("WEBGL_lose_context")) ? 1 : 0,
          version: gl2.getParameter(gl2.VERSION),
          shadingLanguageVersion: gl2.getParameter(gl2.SHADING_LANGUAGE_VERSION),
          extensions: Array.from(gl2.getSupportedExtensions() || []),
          max3dTextureSize: gl2.getParameter(gl2.MAX_3D_TEXTURE_SIZE),
          maxDrawBuffers: gl2.getParameter(gl2.MAX_DRAW_BUFFERS),
          maxColorAttachments: gl2.getParameter(gl2.MAX_COLOR_ATTACHMENTS),
          maxSamples: gl2.getParameter(gl2.MAX_SAMPLES),
          maxUniformBlockSize: gl2.getParameter(gl2.MAX_UNIFORM_BLOCK_SIZE),
          contextAttributes: readWebglCtxAttrs(gl2),
          internalFormatsTested: WEBGL2_INTERNAL_FORMATS.length,
          internalFormatsWithMsaa: msaaSupportedCount,
          ext13Bitmap,
          floatFbo7Bitmap: floatFboFlags,
        };
      }

      // WebGPU ([3] 9-element matrix, [5] 16x16 render mapAsync SHA-256, [17] fallback probe)
      interface GpuDeviceLike {
        features: Iterable<string>;
        limits: Record<string, number | undefined>;
        createTexture: (desc: Record<string, unknown>) => {
          createView: () => unknown;
          destroy?: () => void;
        };
        createShaderModule: (desc: { code: string }) => unknown;
        createRenderPipeline: (desc: Record<string, unknown>) => unknown;
        createCommandEncoder: () => {
          beginRenderPass: (desc: Record<string, unknown>) => {
            setPipeline: (p: unknown) => void;
            draw: (n: number) => void;
            end: () => void;
          };
          copyTextureToBuffer: (
            src: Record<string, unknown>,
            dst: Record<string, unknown>,
            size: number[]
          ) => void;
          finish: () => unknown;
        };
        createBuffer: (desc: { size: number; usage: number }) => {
          mapAsync: (mode: number) => Promise<void>;
          getMappedRange: () => ArrayBuffer;
          unmap: () => void;
          destroy?: () => void;
        };
        queue: { submit: (cmds: unknown[]) => void };
      }
      interface GpuAdapterLike {
        info?: {
          vendor?: string;
          architecture?: string;
          device?: string;
          description?: string;
          isFallbackAdapter?: boolean;
        };
        features: Iterable<string>;
        limits: Record<string, number | undefined>;
        requestDevice: () => Promise<GpuDeviceLike>;
      }
      interface GpuApiLike {
        requestAdapter: (opts?: {
          powerPreference?: "high-performance" | "low-power";
          forceFallbackAdapter?: boolean;
        }) => Promise<GpuAdapterLike | null>;
        getPreferredCanvasFormat: () => string;
        wgslLanguageFeatures?: Iterable<string>;
      }
      const navGpu = (navigator as Navigator & { gpu?: GpuApiLike }).gpu;
      let webgpu: Record<string, unknown> = { available: false };
      let webgpuWire3: unknown[] | null = null;
      let webgpuRenderHash32: string | null = null;
      let fallbackAdapterProbe = "api_unavailable";
      const packAdapterInfo = (a: GpuAdapterLike | null) =>
        a
          ? [
              a.info?.vendor ?? "",
              a.info?.architecture ?? "",
              a.info?.device ?? "",
              a.info?.description ?? "",
              a.info?.isFallbackAdapter ? 1 : 0,
            ]
          : null;
      const packLimits38 = (limObj: Record<string, number | undefined>) =>
        WEBGPU_LIMIT_NAMES.map((name) => (typeof limObj[name] === "number" ? limObj[name]! : null));

      if (navGpu) {
        try {
          const [adapter, hpAdapter, lpAdapter, fallback] = await Promise.all([
            navGpu.requestAdapter(),
            navGpu.requestAdapter({ powerPreference: "high-performance" }),
            navGpu.requestAdapter({ powerPreference: "low-power" }),
            navGpu.requestAdapter({ forceFallbackAdapter: true }),
          ]);
          fallbackAdapterProbe = !fallback
            ? "null_no_software_fallback"
            : fallback.info?.isFallbackAdapter
              ? "fallback_true"
              : "fallback_false";
          if (adapter) {
            const adapterLimits: Record<string, number | null> = {};
            const limObj = adapter.limits as unknown as Record<string, number | undefined>;
            for (const name of WEBGPU_LIMIT_NAMES) {
              adapterLimits[name] = typeof limObj[name] === "number" ? limObj[name]! : null;
            }
            const features = Array.from(adapter.features);
            const wgslFeatures = navGpu.wgslLanguageFeatures
              ? Array.from(navGpu.wgslLanguageFeatures)
              : [];
            const preferredFormat = navGpu.getPreferredCanvasFormat();

            let deviceTuple: unknown = null;
            let canvasConfig6: unknown = null;
            try {
              const device = await adapter.requestDevice();
              deviceTuple = [
                Array.from(device.features),
                packLimits38(device.limits as unknown as Record<string, number | undefined>),
              ];

              // [3][8] webgpu canvas getConfiguration()
              try {
                const wc = document.createElement("canvas");
                wc.width = 16;
                wc.height = 16;
                const wctx = wc.getContext("webgpu") as {
                  configure?: (c: Record<string, unknown>) => void;
                  getConfiguration?: () => Record<string, unknown> | null;
                  unconfigure?: () => void;
                } | null;
                if (wctx?.configure && wctx.getConfiguration) {
                  wctx.configure({
                    device,
                    format: preferredFormat,
                    usage: 16,
                    alphaMode: "premultiplied",
                    colorSpace: "srgb",
                    toneMapping: { mode: "standard" },
                    viewFormats: [],
                  });
                  const cfg = wctx.getConfiguration();
                  if (cfg) {
                    const tm = cfg.toneMapping as { mode?: string } | undefined;
                    canvasConfig6 = [
                      cfg.format ?? preferredFormat,
                      cfg.usage ?? 16,
                      cfg.alphaMode ?? "premultiplied",
                      cfg.colorSpace ?? "srgb",
                      tm?.mode ?? "standard",
                      Array.isArray(cfg.viewFormats) ? cfg.viewFormats : [],
                    ];
                  }
                  wctx.unconfigure?.();
                }
              } catch {
                canvasConfig6 = null;
              }

              // [5] Exact fn_121341 + fn_464507 16x16 WebGPU triangle render + mapAsync SHA-256
              try {
                const tex = device.createTexture({
                  size: [16, 16],
                  format: "rgba8unorm",
                  usage: 16 | 1, // RENDER_ATTACHMENT | COPY_SRC
                });
                const mod = device.createShaderModule({ code: CF_WEBGPU_WGSL });
                const pipe = device.createRenderPipeline({
                  layout: "auto",
                  vertex: { module: mod, entryPoint: "vs" },
                  fragment: {
                    module: mod,
                    entryPoint: "fs",
                    targets: [{ format: "rgba8unorm" }],
                  },
                });
                const enc = device.createCommandEncoder();
                const pass = enc.beginRenderPass({
                  colorAttachments: [
                    {
                      view: tex.createView(),
                      loadOp: "clear",
                      clearValue: [0, 0, 0, 1],
                      storeOp: "store",
                    },
                  ],
                });
                pass.setPipeline(pipe);
                pass.draw(3);
                pass.end();
                const bytesPerRow = Math.ceil((4 * 16) / 256) * 256;
                const readBuf = device.createBuffer({
                  size: 16 * bytesPerRow,
                  usage: 1 | 8, // MAP_READ | COPY_DST
                });
                enc.copyTextureToBuffer({ texture: tex }, { buffer: readBuf, bytesPerRow }, [16, 16]);
                device.queue.submit([enc.finish()]);
                await readBuf.mapAsync(1);
                const rawCopy = readBuf.getMappedRange().slice(0);
                readBuf.unmap();
                webgpuRenderHash32 = await cfBufferSha256_32(rawCopy);
                readBuf.destroy?.();
                tex.destroy?.();
              } catch {
                webgpuRenderHash32 = null;
              }
            } catch {
              // device request failed
            }

            webgpuWire3 = [
              packAdapterInfo(adapter),
              packLimits38(limObj),
              features,
              preferredFormat,
              wgslFeatures,
              Array.from(WEBGPU_LIMIT_NAMES),
              [packAdapterInfo(hpAdapter), packAdapterInfo(lpAdapter), packAdapterInfo(fallback)],
              deviceTuple,
              canvasConfig6,
            ];

            webgpu = {
              available: true,
              info: {
                vendor: adapter.info?.vendor ?? "",
                architecture: adapter.info?.architecture ?? "",
                device: adapter.info?.device ?? "",
                description: adapter.info?.description ?? "",
              },
              preferredCanvasFormat: preferredFormat,
              featureCount: features.length,
              features,
              wgslFeatureCount: wgslFeatures.length,
              wgslFeatures,
              limitCount: WEBGPU_LIMIT_NAMES.length,
              adapterLimits,
              renderHash32: webgpuRenderHash32,
            };
          } else {
            webgpu = { available: true, adapter: null };
          }
        } catch (err) {
          webgpu = { available: true, error: safeErrorMessage(err) };
        }
      }

      // Exact 11-element [13] Canvas2D/OffscreenCanvas suite (fn_517935)
      const canvasSuite11 = [
        canvas2x2ArcRgba,
        emojiUniqueGroups,
        emojiStepSum,
        threeCirclesMainHash32,
        webgl2ParamChecksum,
        emojiMetrics10,
        ctxAttrsPair,
        colorGamutTests,
        offscreenCheck.supported
          ? [
              offscreenCheck.transferToImageBitmap ?? 0,
              offscreenCheck.createImageBitmap ?? 0,
              offscreenCheck.ctxAttrs ?? null,
            ]
          : null,
        [49, 44, threeCirclesMainHash32],
        offscreenCheck.offscreenHash32 ? [49, 44, offscreenCheck.offscreenHash32] : null,
      ];

      return {
        canvas2dHash32,
        canvasStability,
        canvasResample3,
        canvasMultiplyStability6,
        canvasSuite11,
        offscreenCheck,
        emojiMetrics10,
        colorGamutTests,
        webgl1,
        webgl1Wire9,
        webgl1Wire12,
        webgl1ShaderHash32,
        webgl1Highp4x1: highp4x1,
        vertexAttribBoundary,
        webgl2,
        webgl2Wire10,
        webgl2Wire14,
        webgl2Wire15,
        webgpu,
        webgpuWire3,
        webgpuRenderHash32,
        fallbackAdapterProbe,
      };
    },
    formatPreview(data) {
      const d = data as {
        webgl1?: { unmaskedRenderer?: string | null; renderer?: string | null };
        webgpu?: { available?: boolean; info?: { vendor?: string; architecture?: string } };
      };
      const gpu = d.webgl1?.unmaskedRenderer || d.webgl1?.renderer || "No WebGL";
      const wgpu = d.webgpu?.info?.architecture ? ` · WebGPU:${d.webgpu.info.architecture}` : "";
      return `${String(gpu).slice(0, 44)}${wgpu}`;
    },
  };
