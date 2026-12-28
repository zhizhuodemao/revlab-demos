import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#28",
    code: "#28",
    vendor: "cf",
    category: "network-tokens",
    title: "动态图像解码 (47×97 PNG) + Server-Timing 回执",
    summary: "注入 <link rel='preload'> 与隐藏 <img> 解码服务端动态 47×97 PNG，通过 PerformanceResourceTiming.serverTiming 读取回执",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "本站 Worker /api/cf-telemetry/di 动态返回合法 47×97 PNG + Server-Timing + Timing-Allow-Origin: *",
    sourceRef: "inner-fo-2 · tag=226 · 4 字段",
    timeoutMs: 6000,
    async collect(ctx) {
      const ts = String(Date.now());
      const url = new URL(
        `${ctx.apiBase}/di?sid=${encodeURIComponent(ctx.sessionId)}&ts=${ts}`,
        window.location.origin
      ).href;

      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = url;
      document.head.appendChild(link);

      const img = document.createElement("img");
      img.style.display = "none";
      img.alt = "";

      try {
        const dims = await new Promise<{ width: number; height: number; status: string }>(
          (resolve) => {
            const timer = window.setTimeout(() => {
              resolve({ width: -1, height: -1, status: "timeout" });
            }, 5000);
            img.onload = () => {
              window.clearTimeout(timer);
              resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, status: "ok" });
            };
            img.onerror = () => {
              window.clearTimeout(timer);
              resolve({ width: -1, height: -1, status: "img_error" });
            };
            img.src = url;
            document.body.appendChild(img);
          }
        );

        const entries = performance.getEntriesByName(
          url,
          "resource"
        ) as PerformanceResourceTiming[];
        const serverTimings: Array<{ name: string; duration: number; description: string }> = [];
        for (const entry of entries) {
          const st = entry.serverTiming || [];
          for (const item of st) {
            if (item.name === "revlab_di" && item.description.length <= 8192) {
              serverTimings.push({
                name: item.name,
                duration: item.duration,
                description: item.description,
              });
            }
          }
        }

        return {
          status: dims.status,
          decodedWidth: String(dims.width),
          decodedHeight: String(dims.height),
          serverTimestamp: ts,
          serverTimingReceipts: serverTimings,
        };
      } finally {
        img.remove();
        link.remove();
      }
    },
    formatPreview(data) {
      const d = data as { decodedWidth?: string; decodedHeight?: string; serverTimingReceipts?: unknown[] };
      return `${d.decodedWidth}×${d.decodedHeight} px · serverTiming=${d.serverTimingReceipts?.length ?? 0}`;
    },
  };
