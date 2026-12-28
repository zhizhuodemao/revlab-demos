import type { ProbeDefinition } from "../../core/types";
import { sha256Hex } from "../../core/utils";
import { getCfInnerSandbox } from "../sandbox";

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

export const probe: ProbeDefinition = {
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
      // Task A: 64 fonts via shuffled FontFace.load() with document.fonts.check() fallback (fn_150885)
      const matchedFonts: string[] = [];
      let fontChannel = "fontface_missing";
      const shuffledIndices = Array.from({ length: CF_64_CANDIDATE_FONTS.length }, (_, i) => i);
      for (let i = shuffledIndices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
      }
      if (typeof FontFace !== "undefined") {
        fontChannel = "fontface_load";
        await Promise.all(
          shuffledIndices.map(async (idx) => {
            const name = CF_64_CANDIDATE_FONTS[idx];
            try {
              const ff = new FontFace(name, `local("${name}")`);
              await ff.load();
              matchedFonts.push(name);
            } catch {
              // not installed
            }
          })
        );
      } else if (document.fonts && typeof document.fonts.check === "function") {
        fontChannel = "fonts_check";
        for (const idx of shuffledIndices) {
          const name = CF_64_CANDIDATE_FONTS[idx];
          try {
            if (document.fonts.check(`12px "${name}"`)) {
              matchedFonts.push(name);
            }
          } catch {
            // ignore
          }
        }
      }
      matchedFonts.sort();
      const matchedFontsSha256 = await sha256Hex(matchedFonts.join("|"));
      const matchedSet = new Set(matchedFonts);
      const fontMatrix64 = CF_64_CANDIDATE_FONTS.map((name) => ({
        font: name,
        installed: matchedSet.has(name),
      }));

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
      const canvasAllFontWidths64: number[] = [];
      for (const font of CF_64_CANDIDATE_FONTS) {
        ctx.font = `32px "${font}", monospace`;
        const w = ctx.measureText("Hwmqxli").width;
        canvasAllFontWidths64.push(w);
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

      // 14 CSS system colors + 3 native form controls inside exact fn_466712 Closed Shadow DOM (all: initial)
      const sandbox = getCfInnerSandbox();
      const sdoc = sandbox.doc;
      const swin = sandbox.win;
      const host = sdoc.createElement("div");
      host.setAttribute("aria-hidden", "true");
      host.style.all = "initial";
      host.style.position = "fixed";
      host.style.left = "-10000px";
      host.style.top = "0";
      host.style.display = "block";
      host.style.visibility = "hidden";
      host.style.pointerEvents = "none";
      const shadowRoot = host.attachShadow({ mode: "closed" });
      const mountParent = sdoc.body || sdoc.documentElement;
      mountParent.appendChild(host);
      const systemColors: Record<string, string> = {};
      const formControls: Record<string, unknown> = {};
      let rafDiffs: number[] = [0, 0, 0];
      try {
        const span = sdoc.createElement("span");
        shadowRoot.appendChild(span);
        for (const kw of CF_14_SYSTEM_COLORS) {
          span.style.color = "";
          span.style.color = kw;
          systemColors[kw] = swin.getComputedStyle(span).color || "empty";
        }

        const inp = sdoc.createElement("input");
        const sel = sdoc.createElement("select");
        const opt = sdoc.createElement("option");
        opt.textContent = "Hwmqxli";
        sel.appendChild(opt);
        const btn = sdoc.createElement("button");
        btn.textContent = "Hwmqxli";
        shadowRoot.appendChild(inp);
        shadowRoot.appendChild(sel);
        shadowRoot.appendChild(btn);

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

        // Task C: rAF layout width stability across 3 exact 24-char pairs (fn_611054 / fn_662452)
        const rafHost = sdoc.createElement("div");
        rafHost.setAttribute("aria-hidden", "true");
        rafHost.style.cssText =
          "position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;";
        sdoc.body.appendChild(rafHost);
        const pairs = [
          ["abababababababababababab", "cdcdcdcdcdcdcdcdcdcdcdcd"],
          ["efefefefefefefefefefefef", "ghghghghghghghghghghghgh"],
          ["ijijijijijijijijijijijij", "klklklklklklklklklklklkl"],
        ];
        const els = pairs.map(([a, b]) => {
          const row = sdoc.createElement("div");
          row.style.cssText =
            "position:absolute;left:0;top:0;display:block;margin:0;padding:0;border:0;white-space:nowrap;";
          const s1 = sdoc.createElement("span");
          const s2 = sdoc.createElement("span");
          s1.style.cssText = "display:inline-block;font:14px monospace;";
          s2.style.cssText = "display:inline-block;font:14px monospace;";
          s1.textContent = a;
          s2.textContent = b;
          row.appendChild(s1);
          row.appendChild(s2);
          rafHost.appendChild(row);
          return [s1, s2] as const;
        });

        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (!settled) {
              settled = true;
              resolve();
            }
          };
          const t = window.setTimeout(done, 120);
          swin.requestAnimationFrame(() => {
            window.clearTimeout(t);
            done();
          });
        });
        rafDiffs = els.map(([s1, s2]) =>
          Math.abs(s1.getBoundingClientRect().width - s2.getBoundingClientRect().width)
        );
        rafHost.remove();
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
        fontMatrix64,
        canvasBaselineMonospaceWidth: baselineWidth,
        canvasAllFontWidths64,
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
  };
