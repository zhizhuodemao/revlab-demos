import {
  CF_TURNSTILE_STYLE_0_CSS,
  CF_TURNSTILE_STYLE_0_ID,
  CF_TURNSTILE_STYLE_1_CSS,
} from "./turnstile-styles";

export interface CfInnerSandbox {
  iframe: HTMLIFrameElement;
  win: Window & typeof globalThis;
  doc: Document;
}

let cachedSandbox: CfInnerSandbox | null = null;

/**
 * Shared clean Turnstile-shaped inner iframe mirroring CF's real two-layer
 * architecture (outer host page + isolated inner Turnstile iframe).
 *
 * Isolates inner probes (#01, #21, #22, #23, #35, #36, #38, #40[16]) from
 * host React/Tailwind DOM, CSS custom properties, and Vite globals while
 * keeping outer probes (#09, OUTER) on the real host document.
 */
export function getCfInnerSandbox(): CfInnerSandbox {
  if (
    cachedSandbox &&
    cachedSandbox.iframe.isConnected &&
    cachedSandbox.iframe.contentWindow === cachedSandbox.win &&
    cachedSandbox.iframe.contentDocument === cachedSandbox.doc
  ) {
    return cachedSandbox;
  }
  disposeCfInnerSandbox();

  const iframe = document.createElement("iframe");
  iframe.setAttribute("data-revlab-cf-sandbox", "inner");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.cssText =
    "position:fixed;left:0;top:0;width:800px;height:900px;border:0;visibility:hidden;pointer-events:none;z-index:-1;";
  document.body.appendChild(iframe);

  const win = iframe.contentWindow as Window & typeof globalThis;
  const doc = iframe.contentDocument!;
  doc.open();
  doc.write(
    '<!DOCTYPE HTML><html lang="en-US" dir="ltr"><head>' +
      `<style id="${CF_TURNSTILE_STYLE_0_ID}">${CF_TURNSTILE_STYLE_0_CSS}</style>` +
      `<style>${CF_TURNSTILE_STYLE_1_CSS}</style>` +
      "</head><body></body></html>"
  );
  doc.close();

  cachedSandbox = { iframe, win, doc };
  return cachedSandbox;
}

export function disposeCfInnerSandbox(): void {
  if (cachedSandbox) {
    try {
      cachedSandbox.iframe.remove();
    } catch {
      // ignore
    }
    cachedSandbox = null;
  }
}
