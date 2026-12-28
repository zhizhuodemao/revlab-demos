import type { ProbeDefinition } from "../../core/types";
import { createHiddenIframe } from "../../core/utils";
import { getCfInnerSandbox } from "../sandbox";

// Exact CF #01 (host-js/inner/11-clean-dead-vars.js L11281-L11400) helpers:
// SF[6] type map, SF[8] 24-key internal skip list, Ss(), Sb(), Sh(), SZ()
const CF01_TYPE_MAP: Record<string, string> = {
  object: "o",
  string: "s",
  undefined: "u",
  symbol: "z",
  number: "n",
  bigint: "I",
};

const CF01_INTERNAL_SKIP_KEYS = new Set<string>([
  "_cf_chl_opt",
  "_cf_chl_state",
  "_26fd1fbe9af3a291c92697b0",
  "_abc0464d1c196ed3ee9db056",
  "_ea7e3b1de7239e31f6e98ad2",
  "_e2b1c0be5495d614a6c02e76",
  "_1bba725b287b4ac49304b02c",
  "_15ac441b58a531e0b170717e",
  "_e206686701eba6cbde1df546",
  "_2cc9fdf947796463c4bc94df",
  "_40d6d60e280beb06a8ba61f8",
  "_91c9f13b73acb15f1c9f6c9e",
  "_f7bb7e87f33216de7c8a97ee",
  "_4538808870ce0e23b6b55b86",
  "_118d8e548bf25793090894b0",
  "_e8e558b236700f632bf44f4d",
  "_dd30bc03a5e40c01a5090357",
  "_9742ee05afa33fccd23c4e61",
  "_18755c99361ed6aa4ff6d62f",
  "_a95423cf473e12b37234cd9f",
  "_a48ee09a3c560005c6aea2b1",
  "_ccaa917f721b562586a81a98",
  "_95dfeb700ffa52efeb6fa599",
  "_d554f6a8c5ccd1c432c610ec",
]);

function cfSliceSurrogateSafe(str: string, limit: number): string {
  const prev = str.charCodeAt(limit - 1);
  const next = str.charCodeAt(limit);
  const isPair = prev >= 55296 && prev <= 56319 && next >= 56320 && next <= 57343;
  return isPair ? str.slice(0, limit + 1) : str.slice(0, limit);
}

function cfJoinArrayBounded(
  win: Window & typeof globalThis,
  arr: unknown[],
  maxLen: number,
  depth: number
): [string, boolean] {
  if (depth > 64) throw new RangeError();
  let out = "";
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    let part: string;
    if (item != null) {
      if (typeof item === "symbol") throw new TypeError();
      part = win.Array.isArray(item)
        ? cfJoinArrayBounded(win, item, maxLen - out.length, depth + 1)[0]
        : win.String(item);
    } else {
      part = "";
    }
    const piece = i === 0 ? part : `,${part}`;
    if (out.length + piece.length > maxLen) {
      return [out + cfSliceSurrogateSafe(piece, maxLen + 1 - out.length), true];
    }
    out += piece;
  }
  return [out, false];
}

function cfClassifySZ(win: Window & typeof globalThis, val: unknown): string {
  if (val == null) return val === undefined ? "u" : "x";
  const t = typeof val;
  if (t === "object") {
    try {
      if (win.Promise && val instanceof win.Promise) {
        val.catch(() => {});
        return "p";
      }
    } catch {
      // ignore
    }
  }
  if (win.Array.isArray(val)) return "a";
  if (val === win.Array) return "q0";
  if (val === true) return "T";
  if (val === false) return "F";
  if (t === "function") {
    try {
      return val instanceof win.Function &&
        win.Function.prototype.toString.call(val).indexOf("[native code]") > 0
        ? "N"
        : "f";
    } catch {
      return "f";
    }
  }
  return CF01_TYPE_MAP[t] || "?";
}

function cfCollectProtoAndOwnKeys(win: Window & typeof globalThis, obj: object): string[] {
  let keys: string[] = [];
  let cur: object | null = obj;
  while (cur !== null) {
    try {
      keys = keys.concat(Object.keys(cur));
    } catch {
      break;
    }
    try {
      cur = Object.getPrototypeOf(cur);
    } catch {
      break;
    }
  }
  if (win.Object.getOwnPropertyNames) {
    try {
      keys = keys.concat(win.Object.getOwnPropertyNames(obj));
    } catch {
      // ignore
    }
  }
  return win.Array.from(new win.Set(keys));
}

export const probe: ProbeDefinition = {
    id: "cf:#01",
    code: "#01",
    vendor: "cf",
    category: "dom-layout",
    title: "隔离 iframe 全局属性分桶盘点（5 作用域 + 外层 Diff）",
    summary: "在隐藏 iframe 内按 SZ() 15 枚类型码对 window/navigator/document/screen/screen.orientation 分桶倒排，并与外层 window/navigator 做差集",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=30 · 3 顶层字段（59 桶量级）",
    collect() {
      const iframe = createHiddenIframe();
      try {
        const iw = iframe.contentWindow as (Window & typeof globalThis) | null;
        const idoc = iframe.contentDocument;
        if (!iw || !idoc) return { error: "iframe_unavailable" };

        const buckets: Record<string, string[]> = {};
        const outerBuckets: Record<string, string[]> = {};
        const literalTypes = new Set(["n", "s", "a"]);

        const pushToBucket = (
          targetMap: Record<string, string[]>,
          winRef: Window & typeof globalThis,
          propName: string,
          rawKey: unknown
        ) => {
          let keyStr: string;
          if (winRef.Array.isArray(rawKey)) {
            keyStr = cfJoinArrayBounded(winRef, rawKey, 4096, 0)[0];
          } else {
            const s = winRef.String(rawKey);
            keyStr = s.length > 4096 ? cfSliceSurrogateSafe(s, 4097) : s;
          }
          if (!Object.prototype.hasOwnProperty.call(targetMap, keyStr)) {
            targetMap[keyStr] = [];
          }
          targetMap[keyStr].push(propName);
        };

        const scanScope = (
          winRef: Window & typeof globalThis,
          target: object | null | undefined,
          prefix: string,
          dest: Record<string, string[]>
        ) => {
          if (target === null || target === undefined) return;
          const keys = cfCollectProtoAndOwnKeys(winRef, target);
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const fullKey = prefix + k;
            if (target === window && CF01_INTERNAL_SKIP_KEYS.has(fullKey)) continue;
            try {
              const val = (target as Record<string, unknown>)[k];
              const code = cfClassifySZ(winRef, val);
              if (literalTypes.has(code)) {
                const isNumericStr =
                  code !== "s"
                    ? false
                    : !Number.isNaN(+(val as string));
                if (fullKey === "d.cookie") {
                  pushToBucket(dest, winRef, fullKey, "s");
                } else if (!isNumericStr) {
                  pushToBucket(dest, winRef, fullKey, val);
                }
              } else {
                pushToBucket(dest, winRef, fullKey, code);
              }
            } catch {
              pushToBucket(dest, winRef, fullKey, "i");
            }
          }
        };

        const sandbox = getCfInnerSandbox();
        const navTarget =
          (iw as unknown as { clientInformation?: Navigator }).clientInformation || iw.navigator;
        scanScope(iw, iw, "", buckets);
        scanScope(iw, navTarget, "n.", buckets);
        scanScope(iw, idoc, "d.", buckets);
        scanScope(iw, iw.screen, "s.", buckets);
        scanScope(iw, iw.screen?.orientation, "so.", buckets);

        // Scan clean Turnstile inner iframe window & navigator into temp map, then diff into buckets with "o." prefix
        scanScope(iw, sandbox.win, "", outerBuckets);
        scanScope(iw, sandbox.win.navigator, "n.", outerBuckets);

        const outerDiffKeys: string[] = [];
        for (const rawBucketKey of Object.keys(outerBuckets)) {
          const destKey = rawBucketKey === "f" ? "N" : rawBucketKey;
          const destArr = buckets[destKey] || (buckets[destKey] = []);
          const existingSet = new iw.Set<string>(destArr);
          for (const propName of outerBuckets[rawBucketKey]) {
            if (!existingSet.has(propName) && !CF01_INTERNAL_SKIP_KEYS.has(propName)) {
              const oKey = `o.${propName}`;
              destArr.push(oKey);
              existingSet.add(oKey);
              outerDiffKeys.push(oKey);
            }
          }
        }

        // 6-item isolated frame & navigation volume snapshot (fn_544334@544571-546007)
        let hasTouch = false;
        try {
          hasTouch = typeof (iw as unknown as { ontouchstart?: unknown }).ontouchstart !== "undefined";
          if (!hasTouch) {
            try {
              hasTouch = idoc.createEvent("TouchEvent") !== null;
            } catch {
              hasTouch = false;
            }
          }
        } catch {
          hasTouch = false;
        }

        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        let decodedSizeDiff: number | null = null;
        if (nav && typeof nav.decodedBodySize === "number") {
          const stList = (nav as PerformanceNavigationTiming & {
            serverTiming?: ReadonlyArray<PerformanceServerTiming>;
          }).serverTiming;
          const matchedSt = stList?.find((e) => typeof e.duration === "number" && e.duration > 0);
          decodedSizeDiff = matchedSt
            ? nav.decodedBodySize - matchedSt.duration
            : 0;
        }

        const bucketCounts = Object.fromEntries(
          Object.entries(buckets)
            .sort((a, b) => b[1].length - a[1].length)
            .map(([k, arr]) => [k, arr.length])
        );

        const bucketPreview = Object.fromEntries(
          Object.entries(buckets)
            .sort((a, b) => b[1].length - a[1].length)
            .slice(0, 25)
            .map(([k, arr]) => [k, { count: arr.length, sample: arr.slice(0, 8) }])
        );

        const totalProperties = Object.values(buckets).reduce((s, a) => s + a.length, 0);

        return {
          error: null,
          bucketCount: Object.keys(buckets).length,
          totalProperties,
          outerDiffCount: outerDiffKeys.length,
          outerDiffSample: outerDiffKeys.slice(0, 20),
          envSnapshot6: {
            touchCapable: hasTouch,
            iframeIsSecureContext: iw.isSecureContext,
            notificationPermission: typeof Notification !== "undefined" ? Notification.permission : null,
            decodedSizeDiff,
            decodedBodySize: nav?.decodedBodySize ?? null,
            encodedBodySize: nav?.encodedBodySize ?? null,
          },
          bucketCounts,
          topBuckets: bucketPreview,
          buckets,
        };
      } finally {
        iframe.remove();
      }
    },
    formatPreview(data) {
      const d = data as { bucketCount?: number; totalProperties?: number; outerDiffCount?: number };
      return `${d.bucketCount} buckets · ${d.totalProperties} props · outerDiff=${d.outerDiffCount}`;
    },
  };
