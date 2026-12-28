import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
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
      // Exact fn_540622: 1x1 offscreen canvas + "1px sans-serif" + fillText("🇺🇸", 0, 1)
      const canvas = document.createElement("canvas");
      canvas.height = 1;
      canvas.width = 1;
      Object.assign(canvas.style, {
        position: "absolute",
        left: "-9999px",
        top: "-9999px",
        visibility: "hidden",
      });
      const ctx = canvas.getContext("2d");
      if (!ctx) return { status: "ctx_unavailable", hasColorPixel: false };
      ctx.font = `${canvas.height}px sans-serif`;
      ctx.fillText("🇺🇸", 0, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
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
  };
