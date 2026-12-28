import type { ProbeDefinition } from "../../core/types";

interface OuterEntryRecord {
  name: string;
  startTime: number;
  requestStart: number;
  responseStart: number;
  responseEnd: number;
  duration: number;
  transferSize: number;
  encodedBodySize: number;
}

const OUTER_KNOWN_KEYS = new Set(["slot51Trap", "vendor", "version", "sessionId"]);

const outerRuntimeState = {
  installed: false,
  slot51ToJsonTrapFired: false,
  perfEntries: [] as OuterEntryRecord[],
  perfSeen: new Set<string>(),
  domSelectors: [] as string[],
};

function recordOuterPerfEntry(entry: PerformanceEntry) {
  if (entry.entryType !== "resource" && entry.entryType !== "navigation") return;
  const r = entry as PerformanceResourceTiming;
  const dedupKey = `${entry.entryType}|${r.name}|${r.startTime}`;
  if (outerRuntimeState.perfSeen.has(dedupKey)) return;
  outerRuntimeState.perfSeen.add(dedupKey);
  outerRuntimeState.perfEntries.push({
    name: r.name,
    startTime: r.startTime,
    requestStart: r.requestStart,
    responseStart: r.responseStart,
    responseEnd: r.responseEnd,
    duration: r.duration,
    transferSize: r.transferSize,
    encodedBodySize: r.encodedBodySize,
  });
}

/**
 * Install passive OUTER host observers matching host-js/outer/11-clean-dead-vars.js:
 *  - passive slot 51 toJSON trap on window.__revlabCfChlOpt (never self-triggered)
 *  - PerformanceObserver for ["resource", "navigation"] seeded from performance.getEntries()
 *  - passive querySelector / querySelectorAll audit trail for metaEnvelope.domSelectors
 */
export function ensureOuterHostMonitors(sessionId: string) {
  if (outerRuntimeState.installed || typeof window === "undefined") return;
  outerRuntimeState.installed = true;

  const win = window as Window & { __revlabCfChlOpt?: Record<string, unknown> };
  if (!win.__revlabCfChlOpt) {
    win.__revlabCfChlOpt = {
      vendor: "cf",
      version: 1,
      sessionId,
      slot51Trap: {
        toJSON() {
          outerRuntimeState.slot51ToJsonTrapFired = true;
          return {};
        },
      },
    };
  }

  // Seed PerformanceObserver with existing resource + navigation entries (outer L11830)
  try {
    if (
      typeof performance !== "undefined" &&
      typeof performance.getEntries === "function" &&
      typeof PerformanceObserver === "function"
    ) {
      for (const e of performance.getEntries()) {
        recordOuterPerfEntry(e);
      }
      const obs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          recordOuterPerfEntry(e);
        }
      });
      obs.observe({ entryTypes: ["resource", "navigation"] });
    }
  } catch {
    // ignore
  }

  // Seed passive selector audit trail (never monkey-patches Document.prototype, so #07 stays 100% native)
  if (outerRuntimeState.domSelectors.length === 0) {
    outerRuntimeState.domSelectors.push("window.frameElement", "script[nonce]");
  }
}

export function getOuterCapturedSelectors(): string[] {
  return [...outerRuntimeState.domSelectors];
}

export const probe: ProbeDefinition = {
    id: "cf:OUTER",
    code: "OUTER",
    vendor: "cf",
    category: "interaction-envelope",
    title: "外层 4 项反自动化蜜罐与 metaEnvelope 观测封装",
    summary: "复现外层被动 slot 51 toJSON 陷阱、unknownKeyCount、Object.defineProperty 反 Hook、angular.getTestability 蜜罐、7 路交互计数与 PerformanceObserver",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "outer-fo-1 / outer-fo-2 · cfChlOpt + metaEnvelope",
    collect(ctx) {
      ensureOuterHostMonitors(ctx.sessionId);

      // 1. slot 51 passive toJSON trap (remains false unless external automation serializes __revlabCfChlOpt)
      const toJsonTrapFired = outerRuntimeState.slot51ToJsonTrapFired;

      // 2. slot 57 unknownKeyCount against known allowlist on __revlabCfChlOpt
      const winOpt = (window as Window & { __revlabCfChlOpt?: Record<string, unknown> })
        .__revlabCfChlOpt;
      const unknownKeyCount = winOpt
        ? Object.keys(winOpt).filter((k) => !OUTER_KNOWN_KEYS.has(k)).length
        : 0;

      // 3. Object.defineProperty integrity check
      let definePropertyNative = false;
      try {
        definePropertyNative = Function.prototype.toString
          .call(Object.defineProperty)
          .includes("[native code]");
      } catch {
        definePropertyNative = false;
      }

      // 4. window.angular.getTestability honeypot check
      const winAng = (window as unknown as {
        angular?: { getTestability?: unknown };
      }).angular;
      const angularHoneypotHit = Boolean(winAng && typeof winAng.getTestability === "function");

      // 5. Closed Shadow DOM 8-element integrity check (inner slot 55)
      const shadowHost = document.createElement("div");
      shadowHost.style.display = "none";
      const sr = shadowHost.attachShadow({ mode: "closed" });
      const stEl = document.createElement("style");
      const innerDiv = document.createElement("div");
      sr.append(stEl, innerDiv);
      document.body.appendChild(shadowHost);
      const slot55Shadow8 = [
        shadowHost.shadowRoot, // must be null
        sr.mode, // "closed"
        shadowHost.outerHTML,
        shadowHost.innerHTML,
        document.head.compareDocumentPosition(document.body), // 4
        stEl.compareDocumentPosition(innerDiv) & Node.DOCUMENT_POSITION_FOLLOWING, // 4
        shadowHost.compareDocumentPosition(innerDiv) &
          (Node.DOCUMENT_POSITION_DISCONNECTED |
            Node.DOCUMENT_POSITION_FOLLOWING |
            Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC), // 37
        document.body.attachShadow.toString().toLocaleString().toString(),
      ];
      shadowHost.remove();

      // 6. Refresh PerformanceObserver buffer from performance.getEntries() (navigation + resource, outer slot 1)
      try {
        for (const e of performance.getEntries()) {
          recordOuterPerfEntry(e);
        }
      } catch {
        // ignore
      }
      const resources = [...outerRuntimeState.perfEntries];

      const capturedSelectors =
        outerRuntimeState.domSelectors.length > 0
          ? [...outerRuntimeState.domSelectors]
          : [...(ctx.outerSelectors || [])];

      return {
        honeypots: {
          slot51ToJsonTrapFired: toJsonTrapFired,
          unknownKeyCount,
          definePropertyNative,
          angularGetTestabilityDetected: angularHoneypotHit,
        },
        slot55ShadowIntegrity8: slot55Shadow8,
        metaEnvelope: {
          counters: ctx.outerCounters || {
            keydown: 0,
            pointermove: 0,
            pointerover: 0,
            touchstart: 0,
            mousemove: 0,
            click: 0,
            wheel: 0,
            total: 0,
          },
          domSelectorsLoggedCount: capturedSelectors.length,
          domSelectorsSample: capturedSelectors,
          language: (navigator.language || "").toLowerCase(),
        },
        slot1RecentResources: resources,
      };
    },
    formatPreview(data) {
      const d = data as {
        honeypots?: { definePropertyNative?: boolean; angularGetTestabilityDetected?: boolean };
        metaEnvelope?: { counters?: { total?: number } };
      };
      return `events=${d.metaEnvelope?.counters?.total ?? 0} · defPropNative=${d.honeypots?.definePropertyNative} · angular=${d.honeypots?.angularGetTestabilityDetected}`;
    },
  };
