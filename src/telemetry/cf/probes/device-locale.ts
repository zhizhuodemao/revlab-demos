import type { ProbeDefinition } from "../../core/types";
import { runInWorker, safeErrorMessage } from "../../core/utils";

type NavigatorExtended = Navigator & {
  deviceMemory?: number;
  connection?: {
    downlink?: number;
    downlinkMax?: number;
    effectiveType?: string;
    rtt?: number;
    saveData?: boolean;
    type?: string;
  };
  userAgentData?: {
    brands?: Array<{ brand: string; version: string }>;
    mobile?: boolean;
    platform?: string;
    getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>>;
  };
  keyboard?: {
    getLayoutMap?: () => Promise<Map<string, string>>;
  };
};

const WORKER_NAVIGATOR_SCRIPT = `
self.onmessage = function () {
  var nav = self.navigator || {};
  self.postMessage({
    platform: nav.platform ?? null,
    languages: Array.isArray(nav.languages) ? Array.from(nav.languages) : null,
    hardwareConcurrency: nav.hardwareConcurrency ?? null,
    deviceMemory: nav.deviceMemory ?? null,
    userAgent: nav.userAgent ?? null
  });
};
`;

const WORKER_OPFS_SCRIPT = `
self.onmessage = async function () {
  try {
    if (!self.navigator || !self.navigator.storage || !self.navigator.storage.getDirectory) {
      self.postMessage({ supported: false, error: "getDirectory_unavailable", flushMs: null });
      return;
    }
    var root = await self.navigator.storage.getDirectory();
    var fileName = "_revlab_opfs_" + Math.random().toString(36).slice(2, 10);
    var handle = await root.getFileHandle(fileName, { create: true });
    var flushMs = null;
    if (typeof handle.createSyncAccessHandle === "function") {
      var access = await handle.createSyncAccessHandle();
      try {
        access.write(new Uint8Array([42]), { at: 0 });
        var t0 = performance.now();
        access.flush();
        flushMs = performance.now() - t0;
      } finally {
        access.close();
      }
    }
    try { await root.removeEntry(fileName); } catch (_) {}
    self.postMessage({ supported: true, error: null, flushMs: flushMs });
  } catch (err) {
    self.postMessage({
      supported: true,
      error: String(err && err.message ? err.message : err).slice(0, 100),
      flushMs: null
    });
  }
};
`;

function histTimezoneOffset(year: number): number {
  const d1 = new Date(`${year}-12-01`).getTime();
  const d2 = new Date(`12/1/${year}`).getTime();
  return ~~((d1 - d2) / 60000);
}

export const CF_DEVICE_LOCALE_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#02",
    code: "#02",
    vendor: "cf",
    category: "device-locale",
    title: "Web Worker self.navigator 跨线程硬件一致性",
    summary: "在独立 Web Worker 线程读取 platform/languages/hardwareConcurrency/deviceMemory/userAgent，与主线程交叉比对专抓仅 Hook 主线程 navigator 的伪造",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=184 · 2 顶层字段（5 项嵌套）",
    timeoutMs: 5000,
    async collect() {
      const workerNav = await runInWorker<Record<string, unknown>>(
        WORKER_NAVIGATOR_SCRIPT,
        null,
        4500
      );
      const nav = navigator as NavigatorExtended;
      const mainNav = {
        platform: nav.platform ?? null,
        languages: Array.isArray(nav.languages) ? Array.from(nav.languages) : null,
        hardwareConcurrency: nav.hardwareConcurrency ?? null,
        deviceMemory: nav.deviceMemory ?? null,
        userAgent: nav.userAgent ?? null,
      };
      const mismatches = Object.keys(mainNav).filter(
        (k) => JSON.stringify(mainNav[k as keyof typeof mainNav]) !== JSON.stringify(workerNav[k])
      );
      return {
        status: 0,
        workerNavigator: workerNav,
        mainNavigatorDiff: mismatches,
      };
    },
    formatPreview(data) {
      const d = data as { workerNavigator?: { platform?: string; hardwareConcurrency?: number }; mainNavigatorDiff?: string[] };
      return `${d.workerNavigator?.platform ?? "-"} · ${d.workerNavigator?.hardwareConcurrency ?? "-"} cores · diff=${d.mainNavigatorDiff?.length ?? 0}`;
    },
  },
  {
    id: "cf:#13",
    code: "#13",
    vendor: "cf",
    category: "device-locale",
    title: "Network Information (navigator.connection)",
    summary: "读取 downlink/downlinkMax/effectiveType/rtt/saveData/type 6 项网络状态，桌面 Chrome 下 downlinkMax 与 type 应为 null",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=145 · 6 字段",
    collect() {
      const conn = (navigator as NavigatorExtended).connection;
      const read = (key: keyof NonNullable<NavigatorExtended["connection"]>) => {
        if (!conn) return null;
        try {
          const v = conn[key];
          return v === undefined ? null : v;
        } catch (err) {
          return String(err);
        }
      };
      return {
        downlink: read("downlink"),
        downlinkMax: read("downlinkMax"),
        effectiveType: read("effectiveType"),
        rtt: read("rtt"),
        saveData: read("saveData"),
        type: read("type"),
      };
    },
    formatPreview(data) {
      const d = data as Record<string, unknown>;
      return `${d.effectiveType ?? "N/A"} · rtt=${d.rtt ?? "-"}ms · downlink=${d.downlink ?? "-"}`;
    },
  },
  {
    id: "cf:#17",
    code: "#17",
    vendor: "cf",
    category: "device-locale",
    title: "UA-CH 高熵客户端提示 (navigator.userAgentData)",
    summary: "调用 getHighEntropyValues 抽取 architecture/bitness/brands/fullVersionList/mobile/model/platform/platformVersion 8 元结构",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=201 · 2 顶层字段（8 项嵌套）",
    timeoutMs: 2500,
    async collect() {
      const uaData = (navigator as NavigatorExtended).userAgentData;
      if (!uaData || typeof uaData.getHighEntropyValues !== "function") {
        return { data: "unsupported", error: null };
      }
      try {
        const res = await uaData.getHighEntropyValues([
          "architecture",
          "bitness",
          "formFactor",
          "fullVersionList",
          "model",
          "platformVersion",
        ]);
        return {
          data: {
            architecture: res.architecture ?? null,
            bitness: res.bitness ?? null,
            brands: uaData.brands ?? res.brands ?? [],
            fullVersionList: res.fullVersionList ?? [],
            mobile: uaData.mobile ?? res.mobile ?? false,
            model: res.model ?? "",
            platform: uaData.platform ?? res.platform ?? "",
            platformVersion: res.platformVersion ?? "",
          },
          error: null,
        };
      } catch (err) {
        return { data: null, error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { data?: { platform?: string; platformVersion?: string; architecture?: string } | string };
      if (!d.data || typeof d.data === "string") return String(d.data);
      return `${d.data.platform} ${d.data.platformVersion} (${d.data.architecture})`;
    },
  },
  {
    id: "cf:#20",
    code: "#20",
    vendor: "cf",
    category: "device-locale",
    title: "物理键盘布局 (navigator.keyboard.getLayoutMap)",
    summary: "枚举物理键位到字符映射表（约 48 键），结合 navigator.language 联合校验地区与硬件键盘一致性",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=110 · 4 字段",
    timeoutMs: 2500,
    async collect() {
      const kb = (navigator as NavigatorExtended).keyboard;
      const lang = (navigator.language || "missing").toLowerCase();
      if (!kb || typeof kb.getLayoutMap !== "function") {
        return { error: null, errorCode: null, layoutMap: {}, language: lang, keyCount: 0 };
      }
      try {
        const map = await kb.getLayoutMap();
        const layoutMap: Record<string, string> = {};
        for (const [k, v] of map.entries()) {
          layoutMap[k] = v;
        }
        return {
          error: null,
          errorCode: null,
          keyCount: Object.keys(layoutMap).length,
          language: lang,
          layoutMap,
        };
      } catch (err) {
        const code = (err as { code?: unknown })?.code ?? String(err);
        return {
          error: String(err),
          errorCode: code,
          keyCount: 0,
          language: lang,
          layoutMap: {},
        };
      }
    },
    formatPreview(data) {
      const d = data as { keyCount?: number; language?: string; error?: string | null };
      return d.error ? `受限 (${d.language})` : `${d.keyCount ?? 0} keys · lang=${d.language}`;
    },
  },
  {
    id: "cf:#24",
    code: "#24",
    vendor: "cf",
    category: "device-locale",
    title: "Storage Quota + OPFS flush() 磁盘延迟（无痕检测）",
    summary: "同时测量 storage.estimate().quota 与 Worker 内 OPFS createSyncAccessHandle().flush() 落盘耗时，构成无痕模式双信号",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=105 · 5 字段",
    timeoutMs: 3000,
    async collect() {
      let estimateFinished = false;
      let quota: number | null = null;
      if (navigator.storage && typeof navigator.storage.estimate === "function") {
        try {
          const est = await navigator.storage.estimate();
          estimateFinished = true;
          quota = typeof est.quota === "number" ? est.quota : null;
        } catch {
          estimateFinished = true;
        }
      }

      let opfsFinished = false;
      let opfsError: string | null = null;
      let flushMs: number | null = null;
      if (navigator.storage && typeof navigator.storage.getDirectory === "function") {
        try {
          const res = await runInWorker<{
            supported: boolean;
            error: string | null;
            flushMs: number | null;
          }>(WORKER_OPFS_SCRIPT, null, 2000);
          opfsFinished = res.supported;
          opfsError = res.error;
          flushMs = res.flushMs;
        } catch (err) {
          opfsFinished = true;
          opfsError = safeErrorMessage(err);
        }
      }

      return {
        estimateFinished,
        quotaBytes: quota,
        quotaGB: quota !== null ? Math.round((quota / 1024 ** 3) * 100) / 100 : null,
        opfsFinished,
        opfsError,
        opfsFlushMs: flushMs,
      };
    },
    formatPreview(data) {
      const d = data as { quotaGB?: number | null; opfsFlushMs?: number | null };
      const q = d.quotaGB !== null && d.quotaGB !== undefined ? `${d.quotaGB} GB` : "N/A";
      const f =
        d.opfsFlushMs !== null && d.opfsFlushMs !== undefined
          ? `${d.opfsFlushMs.toFixed(2)} ms`
          : "N/A";
      return `quota=${q} · OPFS flush=${f}`;
    },
  },
  {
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
  },
  {
    id: "cf:#31",
    code: "#31",
    vendor: "cf",
    category: "device-locale",
    title: "Intl 国际化与 HTML5 表单原生校验文案一致性",
    summary: "采集 7 个 Intl 构造器 locale 及格式化文案，并借 <input type='date|time'> 的 C++ validationMessage 暴露真实浏览器 UI 语言",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=16 · 16 字段",
    collect() {
      const safe = <T,>(fn: () => T): { val: T | null; err: string | null } => {
        try {
          return { val: fn(), err: null };
        } catch (err) {
          return { val: null, err: String(err) };
        }
      };

      const dtf = safe(() =>
        new Intl.DateTimeFormat(undefined, {
          month: "long",
          timeZoneName: "long",
        }).format(630883200000)
      );
      const disp = safe(() =>
        new Intl.DisplayNames(undefined, { type: "language" }).of("eo-UA")
      );
      const listFmt = safe(() =>
        new Intl.ListFormat(undefined, {
          style: "long",
          type: "disjunction",
        }).format(["alpha", "beta", "gamma"])
      );
      const numFmt = safe(() =>
        new Intl.NumberFormat(undefined, {
          notation: "compact",
          compactDisplay: "long",
        }).format(21000000000000000)
      );

      let intlErr: string | null = null;
      const localeSet = new Set<string>();
      try {
        const ctors = [
          () => new Intl.Collator().resolvedOptions().locale,
          () => new Intl.DateTimeFormat().resolvedOptions().locale,
          () => new Intl.DisplayNames(undefined, { type: "language" }).resolvedOptions().locale,
          () => new Intl.ListFormat().resolvedOptions().locale,
          () => new Intl.NumberFormat().resolvedOptions().locale,
          () => new Intl.PluralRules().resolvedOptions().locale,
          () => new Intl.RelativeTimeFormat().resolvedOptions().locale,
        ];
        for (const fn of ctors) {
          try {
            const loc = fn();
            if (loc) localeSet.add(loc);
          } catch {
            // ignore individual ctor mismatch
          }
        }
      } catch (err) {
        intlErr = String(err);
      }

      const dtfLocale = Intl.DateTimeFormat().resolvedOptions().locale;
      const navLang = navigator.language || "";
      const langMatches = dtfLocale.toLowerCase() === navLang.toLowerCase();

      // Native HTML5 date/time validationMessage (C++ localized resource bundle)
      const dateInput = document.createElement("input");
      dateInput.type = "date";
      dateInput.step = "1";
      dateInput.max = "2001-11-23";
      dateInput.value = "2001-11-25";
      const dateMsg1 = dateInput.validationMessage;
      dateInput.max = "2001-11-24";
      const dateMsg2 = dateInput.validationMessage;
      const utcDateSample = Date.UTC(2001, 10, 23);
      const dateIntlLong = new Intl.DateTimeFormat(undefined, {
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(utcDateSample);
      const dateIntlShort = new Intl.DateTimeFormat(undefined, {
        timeZone: "UTC",
        year: "2-digit",
        month: "2-digit",
        day: "2-digit",
      }).format(utcDateSample);

      const timeInput = document.createElement("input");
      timeInput.type = "time";
      timeInput.step = "1";
      timeInput.max = "23:25:49";
      timeInput.value = "23:27:49";
      const timeMsg1 = timeInput.validationMessage;
      timeInput.max = "23:26:49";
      const timeMsg2 = timeInput.validationMessage;
      const timeIntl = new Intl.DateTimeFormat(undefined, {
        timeZone: "UTC",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }).format(Date.UTC(2001, 10, 23, 23, 25, 49));

      return {
        navigatorLanguage: navLang,
        documentLang: (document.documentElement.lang || navLang).toLowerCase(),
        dateTimeFormatLong: dtf.val,
        displayNamesEoUa: disp.val,
        listFormatDisjunction: listFmt.val,
        numberFormatCompact: numFmt.val,
        intlResolvedLocales: [...localeSet],
        navigatorLanguages: Array.from(navigator.languages || []),
        intlMatchesNavigatorLanguage: langMatches,
        errors: {
          intlLocales: intlErr,
          dateTimeFormat: dtf.err,
          displayNames: disp.err,
          listFormat: listFmt.err,
          numberFormat: numFmt.err,
        },
        dateValidationMessages: [dateMsg1, dateMsg2, dateIntlLong, dateIntlShort],
        timeValidationMessages: [timeMsg1, timeMsg2, timeIntl],
      };
    },
    formatPreview(data) {
      const d = data as { navigatorLanguage?: string; displayNamesEoUa?: string; intlMatchesNavigatorLanguage?: boolean };
      return `${d.navigatorLanguage} · "${d.displayNamesEoUa ?? "-"}" · match=${d.intlMatchesNavigatorLanguage}`;
    },
  },
];
