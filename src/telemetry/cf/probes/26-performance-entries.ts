import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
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
        if (e.entryType === "frame" || e.entryType === "render") {
          return {
            entryType: e.entryType,
            name: e.name,
            startTime: e.startTime,
            duration: e.duration,
          };
        }
        if (e.entryType === "first-input") {
          const fi = e as PerformanceEntry & {
            processingStart?: number;
            scrollUpdateLatency?: number;
          };
          return {
            entryType: e.entryType,
            firstInput: fi.processingStart !== undefined ? fi.processingStart - fi.startTime : null,
            scrollUpdateLatency: fi.scrollUpdateLatency ?? null,
            startTime: fi.startTime,
            duration: fi.duration,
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
        entries: normalized,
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
  };
