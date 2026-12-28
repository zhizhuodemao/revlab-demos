import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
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

      // Exact fn_673054 + fn_186023 native HTML5 date/time validationMessage with rangeOverflow check & 341-char cap
      const collectInputValidation = (
        inputType: "date" | "time",
        max1: string,
        max2: string,
        overflowVal: string,
        tsMs: number,
        intlOptionList: Intl.DateTimeFormatOptions[]
      ): string[] => {
        const out: string[] = [];
        for (const maxVal of [max1, max2]) {
          const inp = document.createElement("input");
          inp.type = inputType;
          inp.step = "1";
          inp.max = maxVal;
          inp.value = overflowVal;
          const msg =
            inp.validity && inp.validity.rangeOverflow === true
              ? String(inp.validationMessage || "").slice(0, 341)
              : "";
          out.push(msg);
        }
        for (const opts of intlOptionList) {
          try {
            out.push(new Intl.DateTimeFormat(undefined, opts).format(tsMs).slice(0, 341));
          } catch {
            out.push("");
          }
        }
        return out;
      };

      const dateValidationMessages = collectInputValidation(
        "date",
        "2001-11-23",
        "2001-11-24",
        "2001-11-25",
        1006473600000,
        [
          { day: "numeric", month: "numeric", timeZone: "UTC", year: "numeric" },
          { day: "numeric", month: "numeric", timeZone: "UTC", year: "2-digit" },
        ]
      );

      const timeValidationMessages = collectInputValidation(
        "time",
        "23:25:49",
        "23:26:49",
        "23:27:49",
        1006557949000,
        [{ hour: "numeric", minute: "numeric", second: "numeric", timeZone: "UTC" }]
      );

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
        dateValidationMessages,
        timeValidationMessages,
      };
    },
    formatPreview(data) {
      const d = data as { navigatorLanguage?: string; displayNamesEoUa?: string; intlMatchesNavigatorLanguage?: boolean };
      return `${d.navigatorLanguage} · "${d.displayNamesEoUa ?? "-"}" · match=${d.intlMatchesNavigatorLanguage}`;
    },
  };
