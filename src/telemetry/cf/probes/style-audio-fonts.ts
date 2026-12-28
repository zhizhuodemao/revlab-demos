import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage, sha256Hex } from "../../core/utils";

/** Exact 64 candidate system fonts from #21 (fn_484488) */
export const CF_64_CANDIDATE_FONTS = [
  "Cambria Math",
  "Lucida Console",
  "Segoe UI Emoji",
  "Segoe Fluent Icons",
  "Nirmala UI",
  "Leelawadee UI",
  "HoloLens MDL2 Assets",
  "Bahnschrift",
  "Aldhabi",
  "Gadugi",
  "Myanmar Text",
  "Javanese Text",
  "Ink Free",
  "Apple Symbols",
  "Skia",
  "Geneva",
  "Luminari",
  "PingFang HK Light",
  "Galvji",
  "InaiMathi Bold",
  "Arimo",
  "Ubuntu",
  "Ubuntu Sans",
  "Ubuntu Sans Mono",
  "Cousine",
  "Tinos",
  "DejaVu Sans",
  "Liberation Sans",
  "Cantarell",
  "Adwaita Sans",
  "Adwaita Mono",
  "Droid Sans Mono",
  "Cutive Mono",
  "Dancing Script",
  "MS Outlook",
  "ZWAdobeF",
  "Liberation Mono",
  "OpenSymbol",
  "Source Code Pro",
  "FreeMono",
  "FreeSans",
  "FreeSerif",
  "IPAGothic",
  "KacstOne",
  "Loma",
  "Unifont",
  "WenQuanYi Zen Hei",
  "Noto Color Emoji",
  "Noto Sans",
  "Noto Serif",
  "Noto Sans Mono",
  "Jomolhari",
  "Caladea",
  "Carlito",
  "Arial",
  "Verdana",
  "Times New Roman",
  "Georgia",
  "Courier New",
  "Segoe UI",
  "Helvetica",
  "Tahoma",
  "Trebuchet MS",
  "Impact",
] as const;

/** Exact 14 CSS system colors from #21 (fn_457294) */
export const CF_14_SYSTEM_COLORS = [
  "Highlight",
  "HighlightText",
  "AccentColor",
  "AccentColorText",
  "SelectedItem",
  "SelectedItemText",
  "-moz-dialog",
  "-moz-dialogtext",
  "Canvas",
  "CanvasText",
  "ButtonFace",
  "ButtonText",
  "Field",
  "FieldText",
] as const;

export const CF_STYLE_AUDIO_FONT_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#19",
    code: "#19",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "离屏 SVG Emoji 与文本几何 4 项 SHA-256 指纹",
    summary: "在离屏 iframe 渲染 4 条 Emoji + 15 条 serif SVG <text>，计算 getExtentOfChar/getComputedTextLength/getBBox 与卸载后文本长度的 4 项 SHA-256",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=229 · 6 字段",
    timeoutMs: 4000,
    async collect() {
      if (typeof String.fromCodePoint !== "function") {
        return { capabilityError: "missing_fromCodePoint" };
      }
      const wrapper = document.createElement("div");
      wrapper.style.cssText =
        "position:absolute;left:-10000px;top:0;width:100vw;height:100vh;visibility:hidden;pointer-events:none;";
      const iframe = document.createElement("iframe");
      iframe.style.cssText = "width:100%;height:100%;border:0;";
      wrapper.appendChild(iframe);
      document.body.appendChild(wrapper);

      try {
        const idoc = iframe.contentDocument!;
        idoc.open();
        idoc.write("<!doctype html><html><body></body></html>");
        idoc.close();

        const svgNS = "http://www.w3.org/2000/svg";
        const svg = idoc.createElementNS(svgNS, "svg");
        const g = idoc.createElementNS(svgNS, "g");
        svg.appendChild(g);

        const emojis = ["😀", "👩‍❤️‍💋‍👨", "👨‍👩‍👧‍👦", "👨‍👩‍👦"];
        const textNodes: SVGTextElement[] = [];

        for (const em of emojis) {
          const t = idoc.createElementNS(svgNS, "text");
          t.setAttribute("x", "32");
          t.setAttribute("y", "32");
          // Note: CSSOM ignores "!important" in style property assignment, matching real Chrome behavior
          t.style.fontSize = "150px !important";
          t.style.transform = "scale(1.000998)";
          t.textContent = em;
          g.appendChild(t);
          textNodes.push(t);
        }

        for (let i = 0; i < 15; i++) {
          const t = idoc.createElementNS(svgNS, "text");
          t.setAttribute("x", "32");
          t.setAttribute("y", "32");
          t.style.font = "italic 150px serif";
          t.style.transform = "scale(1.000998)";
          t.textContent = `${i.toString(16).padStart(2, "0")}`.repeat(32);
          g.appendChild(t);
          textNodes.push(t);
        }

        idoc.body.appendChild(svg);

        // 1. First emoji getExtentOfChar(0) sum
        const ext = textNodes[0].getExtentOfChar(0);
        const extentSum =
          (Number.isNaN(ext.x) ? 0 : ext.x) +
          (Number.isNaN(ext.y) ? 0 : ext.y) +
          (Number.isNaN(ext.width) ? 0 : ext.width) +
          (Number.isNaN(ext.height) ? 0 : ext.height);

        // 2. Unique getComputedTextLength() sum * 1e-5
        const uniqueLengths = new Set<number>();
        for (const tn of textNodes) uniqueLengths.add(tn.getComputedTextLength());
        let lenSum = 0;
        for (const v of uniqueLengths) lenSum += v;
        const scaledLengthSum = lenSum * 0.00001;

        // 3. <g> getBBox() abs sum
        const bbox = g.getBBox();
        const bboxAbsSum =
          Math.abs(bbox.x) +
          Math.abs(bbox.y) +
          Math.abs(bbox.width) +
          Math.abs(bbox.height);

        // Unmount before 4th measurement (returns 0 -> SHA-256("0"))
        wrapper.remove();
        const detachedLen = textNodes[0].getComputedTextLength();

        const [hExtent, hLengths, hBbox, hDetached] = await Promise.all([
          sha256Hex(String(extentSum)),
          sha256Hex(String(scaledLengthSum)),
          sha256Hex(String(bboxAbsSum)),
          sha256Hex(String(detachedLen)),
        ]);

        return {
          rawMetrics: {
            extentSum,
            scaledLengthSum,
            bboxAbsSum,
            detachedLen,
          },
          hashes: {
            extentSha256: hExtent,
            textLengthsSha256: hLengths,
            bboxSha256: hBbox,
            detachedSha256: hDetached,
          },
          error: null,
        };
      } catch (err) {
        wrapper.remove();
        return { error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { hashes?: { extentSha256?: string; detachedSha256?: string } };
      return d.hashes
        ? `ext=${d.hashes.extentSha256?.slice(0, 12)}… · detached=${d.hashes.detachedSha256?.slice(0, 10)}…`
        : "error";
    },
  },
  {
    id: "cf:#21",
    code: "#21",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "64 系统字体、DPI、表单控件、14 系统色与 TextMetrics",
    summary: "三路并行：FontFace(local) + Canvas 测 64 字体、matchMedia DPI、14 CSS 系统色、3 组多语种 TextMetrics 与 rAF 布局抖动校验",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=37 · 16 字段（64 字体 + 14 系统色）",
    timeoutMs: 5000,
    async collect() {
      // Task A: 64 fonts via FontFace.load()
      const matchedFonts: string[] = [];
      let fontChannel = "fontface_missing";
      if (typeof FontFace !== "undefined") {
        fontChannel = "fontface_load";
        await Promise.all(
          CF_64_CANDIDATE_FONTS.map(async (name) => {
            try {
              const ff = new FontFace(name, `local("${name}")`);
              await ff.load();
              matchedFonts.push(name);
            } catch {
              // not installed
            }
          })
        );
      }
      matchedFonts.sort();
      const matchedFontsSha256 = await sha256Hex(matchedFonts.join("|"));

      // Task B: DPI + Canvas 64 font widths + TextMetrics + 14 system colors + native controls
      const dpr = window.devicePixelRatio;
      const dpiChecks = [1, 1.25, 1.5, 1.75, 2].map((r) => ({
        dppx: r,
        matches: window.matchMedia(`(resolution: ${r}dppx)`).matches,
      }));
      const dprSelfMatch = window.matchMedia(`(resolution: ${dpr}dppx)`).matches;

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      ctx.font = "32px monospace";
      const baselineWidth = ctx.measureText("Hwmqxli").width;
      const canvasDeviatedFonts: Array<{ font: string; width: number }> = [];
      for (const font of CF_64_CANDIDATE_FONTS) {
        ctx.font = `32px "${font}", monospace`;
        const w = ctx.measureText("Hwmqxli").width;
        if (w !== baselineWidth) {
          canvasDeviatedFonts.push({ font, width: w });
        }
      }

      ctx.font = '72px "Segoe UI"';
      const segoeWidth = ctx.measureText("mmmmmmmmmmlli").width;
      ctx.font = "72px monospace";
      const mono72Width = ctx.measureText("mmmmmmmmmmlli").width;

      // 3-script TextMetrics (16px Arial)
      ctx.font = "16px Arial";
      const measure5 = (sample: string) => {
        const m = ctx.measureText(sample);
        return {
          sample,
          width: m.width,
          actualBoundingBoxAscent: m.actualBoundingBoxAscent,
          actualBoundingBoxDescent: m.actualBoundingBoxDescent,
          fontBoundingBoxAscent: m.fontBoundingBoxAscent,
          fontBoundingBoxDescent: m.fontBoundingBoxDescent,
        };
      };
      const textMetrics3 = [
        measure5("Hwmqxli"),
        measure5("ภาษาไทย"),
        measure5("😀👩‍💻"),
      ];

      // 14 CSS system colors + 3 native form controls inside hidden container
      const host = document.createElement("div");
      host.style.cssText =
        "position:fixed;left:-9999px;top:-9999px;visibility:hidden;pointer-events:none;";
      document.body.appendChild(host);
      const systemColors: Record<string, string> = {};
      const formControls: Record<string, unknown> = {};
      let rafDiffs: number[] = [0, 0, 0];
      try {
        const span = document.createElement("span");
        host.appendChild(span);
        for (const kw of CF_14_SYSTEM_COLORS) {
          span.style.color = "";
          span.style.color = kw;
          systemColors[kw] = getComputedStyle(span).color || "empty";
        }

        const inp = document.createElement("input");
        const sel = document.createElement("select");
        const opt = document.createElement("option");
        opt.textContent = "Hwmqxli";
        sel.appendChild(opt);
        const btn = document.createElement("button");
        btn.textContent = "Hwmqxli";
        host.appendChild(inp);
        host.appendChild(sel);
        host.appendChild(btn);

        const boxOf = (el: { offsetWidth: number; offsetHeight: number; getBoundingClientRect: () => DOMRect }) => {
          const r = el.getBoundingClientRect();
          return {
            offsetWidth: el.offsetWidth,
            offsetHeight: el.offsetHeight,
            rectWidth: r.width,
            rectHeight: r.height,
          };
        };
        formControls.input = boxOf(inp);
        formControls.select = boxOf(sel);
        formControls.button = boxOf(btn);

        // Task C: rAF layout width stability across 3 pairs
        const pairs = [
          ["ab".repeat(30), "cd".repeat(30)],
          ["ef".repeat(30), "gh".repeat(30)],
          ["ij".repeat(30), "kl".repeat(30)],
        ];
        const els = pairs.map(([a, b]) => {
          const s1 = document.createElement("span");
          const s2 = document.createElement("span");
          s1.style.cssText = "display:inline-block;font:14px monospace;";
          s2.style.cssText = "display:inline-block;font:14px monospace;";
          s1.textContent = a;
          s2.textContent = b;
          host.appendChild(s1);
          host.appendChild(s2);
          return [s1, s2] as const;
        });

        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        rafDiffs = els.map(([s1, s2]) =>
          Math.abs(s1.getBoundingClientRect().width - s2.getBoundingClientRect().width)
        );
      } finally {
        host.remove();
      }

      const jitterCount = rafDiffs.filter((d) => d > 0.01).length;

      return {
        fontChannel,
        totalCandidateFonts: CF_64_CANDIDATE_FONTS.length,
        matchedFontCount: matchedFonts.length,
        matchedFonts,
        matchedFontsSha256,
        canvasBaselineMonospaceWidth: baselineWidth,
        canvasDeviatedCount: canvasDeviatedFonts.length,
        canvasDeviatedFonts,
        segoeVsMono72: { segoeUI: segoeWidth, monospace: mono72Width },
        dpi: { devicePixelRatio: dpr, dprSelfMatch, checks: dpiChecks },
        systemColors,
        formControls,
        textMetrics3,
        rafWidthDiffs: rafDiffs,
        rafJitterCount: jitterCount,
      };
    },
    formatPreview(data) {
      const d = data as { matchedFontCount?: number; canvasDeviatedCount?: number; rafJitterCount?: number };
      return `FontFace=${d.matchedFontCount}/64 · Canvas=${d.canvasDeviatedCount}/64 · jitter=${d.rafJitterCount}`;
    },
  },
  {
    id: "cf:#36",
    code: "#36",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "空白 iframe getComputedStyle 摘要 + 自定义 CSS 变量",
    summary: "在 1×1 空白 iframe 序列化 body 的 getComputedStyle 计算 SHA-256 前 32 位，并扫描 documentElement.computedStyleMap() 中的 '--*' 属性",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=185 · 3 字段",
    timeoutMs: 3000,
    async collect() {
      const iframe = document.createElement("iframe");
      iframe.style.cssText =
        "position:fixed;left:-9999px;width:1px;height:1px;border:0;visibility:hidden;";
      document.body.appendChild(iframe);
      let styleHash32 = "error";
      let stylePropertyCount = 0;
      let iframeError: string | null = null;
      try {
        const idoc = iframe.contentDocument!;
        idoc.open();
        idoc.write("<html><head></head><body></body></html>");
        idoc.close();
        const cs = iframe.contentWindow!.getComputedStyle(idoc.body);
        stylePropertyCount = cs.length;
        const serialized = JSON.stringify(cs);
        styleHash32 = (await sha256Hex(serialized)).slice(0, 32);
      } catch (err) {
        iframeError = safeErrorMessage(err);
      } finally {
        iframe.remove();
      }

      const customProps: Record<string, string> = {};
      let styleMapStatus = "ok";
      const el = document.documentElement as HTMLElement & {
        computedStyleMap?: () => Iterable<[string, unknown]>;
      };
      if (typeof el.computedStyleMap === "function") {
        try {
          let seen = 0;
          for (const [k, v] of el.computedStyleMap()) {
            if (++seen > 2048) break;
            if (k.startsWith("--") && k.length <= 256) {
              customProps[k] = String(v).slice(0, 256);
            }
          }
        } catch (err) {
          styleMapStatus = `error:${safeErrorMessage(err)}`;
        }
      } else {
        styleMapStatus = "unsupported";
      }

      return {
        blankIframeStyleSha256_32: styleHash32,
        computedStylePropertyCount: stylePropertyCount,
        customCssVarCount: Object.keys(customProps).length,
        customCssVars: customProps,
        styleMapStatus,
        error: iframeError,
      };
    },
    formatPreview(data) {
      const d = data as { blankIframeStyleSha256_32?: string; computedStylePropertyCount?: number; customCssVarCount?: number };
      return `${d.blankIframeStyleSha256_32?.slice(0, 16)}… (${d.computedStylePropertyCount} props, ${d.customCssVarCount} --vars)`;
    },
  },
  {
    id: "cf:#39",
    code: "#39",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "OfflineAudioContext 双遍音频指纹与常量扰动检测",
    summary: "用相同三角波(9998.123456 Hz) + 压缩器渲染两遍并对比 SHA-256，再用 1,000 点全 0.5 常量缓冲检测音频防指纹噪声注入",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=156 · 5 字段",
    timeoutMs: 4000,
    async collect() {
      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;
      if (!OfflineCtx || typeof AudioContext === "undefined") {
        return { error: "audio_api_missing" };
      }

      const renderPass = async (): Promise<string> => {
        const ctx = new OfflineCtx(1, 1000, 44100);
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = 9998.123456;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -52;
        comp.knee.value = 40;
        comp.ratio.value = 12;
        comp.attack.value = 0.0001;
        comp.release.value = 0.25;

        osc.connect(comp);
        comp.connect(ctx.destination);
        osc.start(0);

        const rendered = await ctx.startRendering();
        const ch0 = rendered.getChannelData(0);
        return sha256Hex(Array.from(ch0).join("|"));
      };

      const renderConst05 = async (): Promise<{
        hasMultiValues: boolean;
        deviatesFromHalf: boolean;
        uniqueCount: number;
      }> => {
        const ctx = new OfflineCtx(1, 1000, 44100);
        const buf = ctx.createBuffer(1, 1000, 44100);
        buf.getChannelData(0).fill(0.5);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        const rendered = await ctx.startRendering();
        const set = new Set(rendered.getChannelData(0));
        return {
          hasMultiValues: set.size !== 1,
          deviatesFromHalf: set.size === 1 ? !set.has(0.5) : true,
          uniqueCount: set.size,
        };
      };

      try {
        const [pass1Hash, pass2Hash, constCheck] = await Promise.all([
          renderPass(),
          renderPass(),
          renderConst05(),
        ]);
        return {
          error: null,
          pass1Sha256: pass1Hash,
          pass2Sha256: pass2Hash,
          passesIdentical: pass1Hash === pass2Hash,
          constBufferMultiValueNoise: constCheck.hasMultiValues,
          constBufferDeviatesFrom05: constCheck.deviatesFromHalf,
          constBufferUniqueValues: constCheck.uniqueCount,
        };
      } catch (err) {
        return { error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { pass1Sha256?: string; passesIdentical?: boolean; constBufferMultiValueNoise?: boolean };
      if (!d.pass1Sha256) return "unavailable";
      return `${d.pass1Sha256.slice(0, 14)}… · deterministic=${d.passesIdentical} · noise=${d.constBufferMultiValueNoise}`;
    },
  },
];
