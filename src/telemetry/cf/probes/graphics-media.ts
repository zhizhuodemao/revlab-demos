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
  33321, 33323, 32849, 32856, 35907, 32857, 33189, 33190, 36012, 36168, 35056,
  36013, 32854, 32855, 36194, 33325, 33327, 34842, 33326, 33328, 34836, 35898,
  33330, 33332, 33334, 33336, 33338, 33340, 36220, 36226, 36208, 36214, 33329,
  33331, 33333, 33335, 33337, 33339, 36221, 36227, 36209, 36215, 36756, 36757,
  36758, 36759, 35899, 35901, 35902, 33322, 33324, 32852, 34843,
] as const;

const EMOJI_10 = ["😀", "🤣", "😱", "👍", "🔥", "🚀", "🧠", "🐶", "🏠", "☀️"] as const;

const AUDIO_MIMES_8 = [
  'audio/mp4; codecs="mp4a.40.2"',
  'audio/mp4; codecs="ac-3"',
  'audio/mp4; codecs="ec-3"',
  'audio/mp4; codecs="opus"',
  'audio/webm; codecs="opus"',
  'audio/webm; codecs="vorbis"',
  'audio/ogg; codecs="vorbis"',
  'audio/ogg; codecs="flac"',
] as const;

const VIDEO_MIMES_10 = [
  'video/mp4; codecs="avc1.42E01E"',
  'video/mp4; codecs="avc1.4D401E"',
  'video/mp4; codecs="avc1.64001E"',
  'video/mp4; codecs="hev1.1.6.L93.B0"',
  'video/mp4; codecs="av01.0.01M.08"',
  'video/mp4; codecs="vp09.00.10.08"',
  'video/webm; codecs="vp8"',
  'video/webm; codecs="vp09.00.10.08"',
  'video/webm; codecs="av01.0.01M.08"',
  'video/ogg; codecs="theora"',
] as const;

function readCtxAttrs2d(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) {
  const fn = (ctx as CanvasRenderingContext2D & { getContextAttributes?: () => Record<string, unknown> })
    .getContextAttributes;
  if (typeof fn !== "function") return null;
  const a = fn.call(ctx);
  return {
    alpha: a.alpha ? 1 : 0,
    colorSpace: a.colorSpace ?? "srgb",
    colorType: a.colorType ?? "unorm8",
    desynchronized: a.desynchronized ? 1 : 0,
    willReadFrequently: a.willReadFrequently ? 1 : 0,
  };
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

function renderWebglShaderHash(gl: WebGLRenderingContext): Promise<string> {
  const vsSrc = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const fsSrc = `precision highp float; void main(){ vec2 u = gl_FragCoord.xy / 16.0; gl_FragColor = vec4(sin(u.x*3.14159), cos(u.y*2.71828), u.x*u.y, 1.0); }`;
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.viewport(0, 0, 16, 16);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const px = new Uint8Array(16 * 16 * 4);
  gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, px);
  return sha256Hex(px).then((h) => h.slice(0, 32));
}

function renderHighp4x1(gl: WebGLRenderingContext): [string, number] {
  try {
    const pFmt = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    const highpSupported = pFmt && pFmt.precision > 0 ? 1 : 0;
    const vsSrc = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
    const fsSrc = `precision highp float; void main(){ float x = gl_FragCoord.x * 0.25; gl_FragColor = vec4(0.895 + x*0.01, 0.808, 1.0, 0.84 - x*0.2); }`;
    const mk = (t: number, s: string) => {
      const sh = gl.createShader(t)!;
      gl.shaderSource(sh, s);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, mk(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    gl.viewport(0, 0, 4, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const px = new Uint8Array(4 * 1 * 4);
    gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return [bytesToHex(px), highpSupported];
  } catch {
    return ["error", 0];
  }
}

export const CF_GRAPHICS_MEDIA_PROBES: ProbeDefinition[] = [
  {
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
      // [0] Canvas 2D composite drawing hash
      const c2d = document.createElement("canvas");
      c2d.width = 240;
      c2d.height = 80;
      const ctx = c2d.getContext("2d");
      let canvas2dHash32 = "unavailable";
      let canvasStability = [0, 0, 0];
      let emojiMetrics10: unknown[] = [];
      let colorGamutTests: unknown[] = [];
      let offscreenCheck: Record<string, unknown> = { supported: false };

      if (ctx) {
        const grad = ctx.createRadialGradient(60, 40, 5, 120, 40, 90);
        grad.addColorStop(0, "#0ea5e9");
        grad.addColorStop(0.5, "#6366f1");
        grad.addColorStop(1, "#ec4899");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 240, 80);
        ctx.shadowBlur = 4;
        ctx.shadowColor = "rgba(15,23,42,0.4)";
        ctx.beginPath();
        ctx.arc(48, 40, 22, 0, Math.PI * 2);
        ctx.ellipse(150, 40, 32, 16, 0.35, 0, Math.PI * 2);
        ctx.moveTo(10, 70);
        ctx.bezierCurveTo(60, 10, 180, 70, 230, 12);
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.font = "16px Arial";
        ctx.fillStyle = "#0f172a";
        ctx.fillText("RevLab CF #11 🇺🇸", 14, 46);
        ctx.strokeText("Canvas2D", 136, 66);
        const imgData = ctx.getImageData(0, 0, 240, 80);
        canvas2dHash32 = (await sha256Hex(new Uint8Array(imgData.data.buffer))).slice(0, 32);

        // [6] Canvas stability checks: filter grayscale + repeated text + solid fill
        const testC = document.createElement("canvas");
        testC.width = 64;
        testC.height = 24;
        const tctx = testC.getContext("2d")!;
        tctx.filter = "grayscale(1)";
        tctx.fillStyle = "#f06d06";
        tctx.fillRect(0, 0, 16, 16);
        const gp = tctx.getImageData(4, 4, 1, 1).data;
        const filterLevel = gp[0] === gp[1] && gp[1] === gp[2] ? 2 : 0;

        tctx.filter = "none";
        tctx.clearRect(0, 0, 64, 24);
        tctx.font = "16px Arial";
        tctx.fillStyle = "#111";
        tctx.fillText("Hwmqxli", 2, 18);
        const p1 = tctx.getImageData(0, 0, 64, 24).data;
        tctx.clearRect(0, 0, 64, 24);
        tctx.fillText("Hwmqxli", 2, 18);
        const p2 = tctx.getImageData(0, 0, 64, 24).data;
        let textDiff = 0;
        for (let i = 0; i < p1.length; i++) if (p1[i] !== p2[i]) textDiff++;

        tctx.fillStyle = "#f06d06";
        tctx.fillRect(0, 0, 16, 16);
        const s1 = tctx.getImageData(0, 0, 16, 16).data;
        const s2 = tctx.getImageData(0, 0, 16, 16).data;
        let solidDiff = 0;
        for (let i = 0; i < s1.length; i++) if (s1[i] !== s2[i]) solidDiff++;
        canvasStability = [filterLevel, textDiff, solidDiff];

        // [13][5] 10 Emoji x 12 TextMetrics
        tctx.font = "16px sans-serif";
        emojiMetrics10 = EMOJI_10.map((em) => {
          const m = tctx.measureText(em);
          return {
            emoji: em,
            width: m.width,
            actualAscent: m.actualBoundingBoxAscent,
            actualDescent: m.actualBoundingBoxDescent,
            fontAscent: m.fontBoundingBoxAscent,
            fontDescent: m.fontBoundingBoxDescent,
          };
        });

        // [13][7] 4 colorSpace x colorType tests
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
              ...(ct === "float16" ? { colorType: "float16" } : {}),
            } as CanvasRenderingContext2DSettings);
            if (!gctx) return { colorSpace: cs, colorType: ct, ok: false };
            gctx.fillStyle = "color(display-p3 1 0.25 0.5)";
            gctx.fillRect(0, 0, 4, 4);
            const id = gctx.getImageData(1, 1, 1, 1);
            return {
              colorSpace: cs,
              colorType: ct,
              ok: true,
              attrs: readCtxAttrs2d(gctx),
              pixel: Array.from(id.data),
            };
          } catch (err) {
            return { colorSpace: cs, colorType: ct, ok: false, error: safeErrorMessage(err) };
          }
        });

        // [13][8..10] OffscreenCanvas parity check
        if (typeof OffscreenCanvas !== "undefined") {
          try {
            const oc = new OffscreenCanvas(49, 44);
            const octx = oc.getContext("2d");
            const mc = document.createElement("canvas");
            mc.width = 49;
            mc.height = 44;
            const mctx = mc.getContext("2d");
            if (octx && mctx) {
              const paint = (g: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => {
                g.fillStyle = "#1e293b";
                g.fillRect(0, 0, 49, 44);
                g.fillStyle = "#38bdf8";
                g.beginPath();
                g.arc(24, 22, 14, 0, Math.PI * 2);
                g.fill();
              };
              paint(octx);
              paint(mctx);
              const oh = (await sha256Hex(new Uint8Array(octx.getImageData(0, 0, 49, 44).data.buffer))).slice(0, 32);
              const mh = (await sha256Hex(new Uint8Array(mctx.getImageData(0, 0, 49, 44).data.buffer))).slice(0, 32);
              offscreenCheck = {
                supported: true,
                transferToImageBitmap: typeof oc.transferToImageBitmap === "function" ? 1 : 0,
                createImageBitmap: typeof createImageBitmap === "function" ? 1 : 0,
                offscreenHash32: oh,
                mainHash32: mh,
                hashesMatch: oh === mh,
              };
            }
          } catch (err) {
            offscreenCheck = { supported: true, error: safeErrorMessage(err) };
          }
        }
      }

      // WebGL 1
      const glCanvas = document.createElement("canvas");
      glCanvas.width = 16;
      glCanvas.height = 16;
      const gl = glCanvas.getContext("webgl") as WebGLRenderingContext | null;
      let webgl1: Record<string, unknown> = { available: false };
      let webgl1ShaderHash32 = "unavailable";
      let highp4x1: [string, number] = ["unavailable", 0];
      let vertexAttribBoundary: unknown = null;
      let webgl1ExtSet = new Set<string>();

      if (gl) {
        const dbg = gl.getExtension("WEBGL_debug_renderer_info");
        const exts = gl.getSupportedExtensions() || [];
        webgl1ExtSet = new Set(exts);
        const precisions: number[] = [];
        for (const sh of [gl.FRAGMENT_SHADER, gl.VERTEX_SHADER]) {
          for (const pr of [
            gl.LOW_FLOAT,
            gl.MEDIUM_FLOAT,
            gl.HIGH_FLOAT,
            gl.LOW_INT,
            gl.MEDIUM_INT,
            gl.HIGH_INT,
          ]) {
            const p = gl.getShaderPrecisionFormat(sh, pr);
            precisions.push(p?.rangeMin ?? 0, p?.rangeMax ?? 0, p?.precision ?? 0);
          }
        }
        webgl1ShaderHash32 = await renderWebglShaderHash(gl);
        highp4x1 = renderHighp4x1(gl);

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
          maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
          maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
          maxViewportDims: Array.from(gl.getParameter(gl.MAX_VIEWPORT_DIMS) || []),
          maxVertexAttribs: maxAttribs,
          maxVaryingVectors: gl.getParameter(gl.MAX_VARYING_VECTORS),
          maxFragmentUniformVectors: gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS),
          maxVertexUniformVectors: gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS),
          maxAnisotropy: aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : null,
          contextAttributes: readWebglCtxAttrs(gl),
          shaderPrecisionCount: precisions.length,
          drawingBufferColorSpace: (gl as WebGLRenderingContext & { drawingBufferColorSpace?: string }).drawingBufferColorSpace ?? null,
        };
      }

      // WebGL 2
      const gl2Canvas = document.createElement("canvas");
      gl2Canvas.width = 16;
      gl2Canvas.height = 16;
      const gl2 = gl2Canvas.getContext("webgl2") as WebGL2RenderingContext | null;
      let webgl2: Record<string, unknown> = { available: false };

      if (gl2) {
        const msaaSupported: Array<{ format: number; samples: number[] }> = [];
        for (const fmt of WEBGL2_INTERNAL_FORMATS) {
          try {
            const s = gl2.getInternalformatParameter(gl2.RENDERBUFFER, fmt, gl2.SAMPLES);
            if (s && s.length) msaaSupported.push({ format: fmt, samples: Array.from(s) });
          } catch {
            // unsupported format
          }
        }
        const floatFormats = [33325, 33327, 34842, 33326, 33328, 34836, 35898];
        gl2.getExtension("EXT_color_buffer_float");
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

        webgl2 = {
          available: true,
          loseContextExt: Boolean(gl2.getExtension("WEBGL_lose_context")) ? 1 : 0,
          version: gl2.getParameter(gl2.VERSION),
          shadingLanguageVersion: gl2.getParameter(gl2.SHADING_LANGUAGE_VERSION),
          max3dTextureSize: gl2.getParameter(gl2.MAX_3D_TEXTURE_SIZE),
          maxDrawBuffers: gl2.getParameter(gl2.MAX_DRAW_BUFFERS),
          maxColorAttachments: gl2.getParameter(gl2.MAX_COLOR_ATTACHMENTS),
          maxSamples: gl2.getParameter(gl2.MAX_SAMPLES),
          maxUniformBlockSize: gl2.getParameter(gl2.MAX_UNIFORM_BLOCK_SIZE),
          contextAttributes: readWebglCtxAttrs(gl2),
          internalFormatsTested: WEBGL2_INTERNAL_FORMATS.length,
          internalFormatsWithMsaa: msaaSupported.length,
          ext13Bitmap,
          floatFbo7Bitmap: floatFboFlags,
        };
      }

      // WebGPU ([3], [5], [17])
      interface GpuAdapterLike {
        info?: { vendor?: string; architecture?: string; device?: string; description?: string; isFallbackAdapter?: boolean };
        features: Iterable<string>;
        limits: Record<string, number | undefined>;
      }
      interface GpuApiLike {
        requestAdapter: (opts?: { forceFallbackAdapter?: boolean }) => Promise<GpuAdapterLike | null>;
        getPreferredCanvasFormat: () => string;
        wgslLanguageFeatures?: Iterable<string>;
      }
      const navGpu = (navigator as Navigator & { gpu?: GpuApiLike }).gpu;
      let webgpu: Record<string, unknown> = { available: false };
      let fallbackAdapterProbe = "api_unavailable";
      if (navGpu) {
        try {
          const adapter = await navGpu.requestAdapter();
          const fallback = await navGpu.requestAdapter({ forceFallbackAdapter: true });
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
            webgpu = {
              available: true,
              info: {
                vendor: adapter.info?.vendor ?? "",
                architecture: adapter.info?.architecture ?? "",
                device: adapter.info?.device ?? "",
                description: adapter.info?.description ?? "",
              },
              preferredCanvasFormat: navGpu.getPreferredCanvasFormat(),
              featureCount: features.length,
              features,
              wgslFeatureCount: wgslFeatures.length,
              wgslFeatures,
              limitCount: WEBGPU_LIMIT_NAMES.length,
              adapterLimits,
            };
          } else {
            webgpu = { available: true, adapter: null };
          }
        } catch (err) {
          webgpu = { available: true, error: safeErrorMessage(err) };
        }
      }

      return {
        canvas2dHash32,
        canvasStability,
        offscreenCheck,
        emojiMetrics10,
        colorGamutTests,
        webgl1,
        webgl1ShaderHash32,
        webgl1Highp4x1: highp4x1,
        vertexAttribBoundary,
        webgl2,
        webgpu,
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
  },
  {
    id: "cf:#25",
    code: "#25",
    vendor: "cf",
    category: "graphics-media",
    title: "WebRTC 编解码、ICE/SDP 收集与媒体解码能力",
    summary: "采集 RTCRtpReceiver 音视频编解码表、本地 RTCPeerConnection ICE 候选与 SDP、8 音频/10 视频 MediaSource 与 decodingInfo 位掩码",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=8 · 17 字段",
    timeoutMs: 4000,
    async collect() {
      const audioCodecs =
        typeof RTCRtpReceiver !== "undefined" &&
        typeof RTCRtpReceiver.getCapabilities === "function"
          ? (RTCRtpReceiver.getCapabilities("audio")?.codecs || []).map(
              (c) => `${c.mimeType}/${c.clockRate}${c.sdpFmtpLine ? `;${c.sdpFmtpLine}` : ""}`
            )
          : [];
      const videoCodecs =
        typeof RTCRtpReceiver !== "undefined" &&
        typeof RTCRtpReceiver.getCapabilities === "function"
          ? (RTCRtpReceiver.getCapabilities("video")?.codecs || []).map(
              (c) => `${c.mimeType}/${c.clockRate}${c.sdpFmtpLine ? `;${c.sdpFmtpLine}` : ""}`
            )
          : [];

      // MediaSource.isTypeSupported
      const mseAudio = AUDIO_MIMES_8.map((m) =>
        typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(m) ? 1 : 0
      );
      const mseVideo = VIDEO_MIMES_10.map((m) =>
        typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(m) ? 1 : 0
      );

      // navigator.mediaCapabilities.decodingInfo bitmask: bit0=supported, bit1=smooth, bit2=powerEfficient
      const queryMask = async (type: "audio" | "video", contentType: string): Promise<number> => {
        if (!navigator.mediaCapabilities?.decodingInfo) return 0;
        try {
          const cfg: MediaDecodingConfiguration =
            type === "audio"
              ? { type: "media-source", audio: { contentType, channels: "2", bitrate: 128000, samplerate: 48000 } }
              : { type: "media-source", video: { contentType, width: 1920, height: 1080, bitrate: 2000000, framerate: 30 } };
          const info = await navigator.mediaCapabilities.decodingInfo(cfg);
          return (info.supported ? 1 : 0) | (info.smooth ? 2 : 0) | (info.powerEfficient ? 4 : 0);
        } catch {
          return 0;
        }
      };
      const [mcAudio, mcVideo] = await Promise.all([
        Promise.all(AUDIO_MIMES_8.map((m) => queryMask("audio", m))),
        Promise.all(VIDEO_MIMES_10.map((m) => queryMask("video", m))),
      ]);

      // Local RTCPeerConnection ICE/SDP gathering
      let rtcStatus = "unavailable";
      let iceCandidates: Array<{ candidate: string; elapsedMs: number }> = [];
      let sdpLength = 0;
      let sdpPreview = "";
      let iceGatheringState = "unknown";
      let firstCandidateMs: number | null = null;
      let totalIceMs = 0;
      let rtcError: string | null = null;

      if (typeof RTCPeerConnection !== "undefined") {
        rtcStatus = "enabled";
        const pc = new RTCPeerConnection();
        const t0 = Date.now();
        try {
          pc.createDataChannel("revlab");
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(() => resolve(), 1500);
            pc.onicecandidate = (ev) => {
              if (ev.candidate) {
                const dt = Date.now() - t0;
                if (firstCandidateMs === null) firstCandidateMs = dt;
                iceCandidates.push({ candidate: ev.candidate.candidate, elapsedMs: dt });
              } else {
                window.clearTimeout(timer);
                resolve();
              }
            };
            pc.createOffer()
              .then((offer) => pc.setLocalDescription(offer))
              .catch((err) => {
                rtcError = safeErrorMessage(err);
                window.clearTimeout(timer);
                resolve();
              });
          });
          totalIceMs = Date.now() - t0;
          iceGatheringState = pc.iceGatheringState;
          const sdp = pc.localDescription?.sdp || "";
          sdpLength = sdp.length;
          sdpPreview = sdp.slice(0, 320);
        } catch (err) {
          rtcError = safeErrorMessage(err);
        } finally {
          try {
            pc.close();
          } catch {
            // ignore
          }
        }
      }

      // canvas.captureStream() track constraint test ([16])
      let captureStreamConstraintOk = false;
      try {
        const c = document.createElement("canvas");
        c.width = 16;
        c.height = 16;
        c.getContext("2d")?.fillRect(0, 0, 16, 16);
        const csFn = (c as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
        if (typeof csFn === "function") {
          const stream = csFn.call(c, 1);
          const track = stream.getVideoTracks()[0];
          if (track) {
            await track.applyConstraints({ aspectRatio: { max: 1.5 } });
            const applied = track.getConstraints();
            captureStreamConstraintOk = Boolean(applied);
            track.stop();
          }
        }
      } catch {
        captureStreamConstraintOk = false;
      }

      return {
        rtcStatus,
        rtcError,
        audioCodecCount: audioCodecs.length,
        videoCodecCount: videoCodecs.length,
        audioCodecs,
        videoCodecs,
        iceCandidateCount: iceCandidates.length,
        firstCandidateMs,
        totalIceMs,
        iceGatheringState,
        iceCandidates,
        sdpLength,
        sdpPreview,
        mediaVectors4: {
          mseAudio8: mseAudio,
          mseVideo10: mseVideo,
          decodingInfoAudio8: mcAudio,
          decodingInfoVideo10: mcVideo,
        },
        captureStreamConstraintOk,
      };
    },
    formatPreview(data) {
      const d = data as {
        audioCodecCount?: number;
        videoCodecCount?: number;
        iceCandidateCount?: number;
        iceGatheringState?: string;
      };
      return `codecs=${d.audioCodecCount}a/${d.videoCodecCount}v · ICE=${d.iceCandidateCount} (${d.iceGatheringState})`;
    },
  },
];
