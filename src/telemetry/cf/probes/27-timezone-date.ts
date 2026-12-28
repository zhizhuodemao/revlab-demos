import type { ProbeDefinition } from "../../core/types";

function histTimezoneOffset(year: number): number {
  const d1 = new Date(`${year}-12-01`).getTime();
  const d2 = new Date(`12/1/${year}`).getTime();
  return ~~((d1 - d2) / 60000);
}

export const probe: ProbeDefinition = {
    id: "cf:#27",
    code: "#27",
    vendor: "cf",
    category: "device-locale",
    title: "历史 IANA 时区偏移与多源时钟交叉校验",
    summary: "计算 999/1060/1937/1945/1989 年 tzdb 历史偏移，并用 Date 差值、getTimezoneOffset、Intl 与 C++ 层 createHTMLDocument().lastModified 交叉比对",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=142 · 10 字段",
    collect() {
      const now = new Date();
      const isoDate = JSON.stringify(now).slice(1, 11); // YYYY-MM-DD
      const [y, m, d] = isoDate.split("-");
      const parsedTodayOffset = ~~(
        (new Date(`${m}/${d}/${y}`).getTime() - new Date(isoDate).getTime()) / 60000
      );
      const tzOffset = now.getTimezoneOffset();
      const ianaTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const cppLastModified = document.implementation.createHTMLDocument("").lastModified;
      return {
        hist999: histTimezoneOffset(999),
        hist1060: histTimezoneOffset(1060),
        hist1937: histTimezoneOffset(1937),
        hist1945: histTimezoneOffset(1945),
        hist1989: histTimezoneOffset(1989),
        parsedTodayOffset,
        getTimezoneOffset: tzOffset,
        ianaTimeZone: ianaTz,
        cppDocLastModified: cppLastModified,
        epochMs: now.getTime(),
      };
    },
    formatPreview(data) {
      const d = data as { ianaTimeZone?: string; getTimezoneOffset?: number; hist1060?: number };
      return `${d.ianaTimeZone} (offset=${d.getTimezoneOffset}, 1060=${d.hist1060})`;
    },
  };
