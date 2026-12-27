export interface VerdictCheck {
  id: "cf_clearance" | "tls_profile" | "browser_headers" | "ua_consistency";
  label: string;
  pass: boolean;
  detail: string;
}

export interface EdgeVerdict {
  level: "PASS" | "WARN";
  passed: number;
  total: number;
  summary: string;
  checks: VerdictCheck[];
}

const SCRIPT_UA_RE =
  /curl|wget|python|requests|httpx|aiohttp|go-http-client|okhttp|java\/|node-fetch|undici|postman|insomnia|headlesschrome|phantomjs|selenium/i;

function serializeValue(val: unknown, depth = 0): unknown {
  if (val === null || val === undefined || typeof val !== "object") return val;
  if (depth > 4) return "[MaxDepth]";
  if (Array.isArray(val)) return val.map((v) => serializeValue(v, depth + 1));

  const out: Record<string, unknown> = {};
  const proto = Object.getPrototypeOf(val);
  const keys = new Set<string>([
    ...Object.keys(val as Record<string, unknown>),
    ...Object.getOwnPropertyNames(val),
    ...(proto && proto !== Object.prototype ? Object.getOwnPropertyNames(proto) : []),
  ]);

  for (const k of keys) {
    if (k === "constructor" || k.startsWith("__")) continue;
    try {
      const v = (val as Record<string, unknown>)[k];
      if (typeof v !== "function") {
        out[k] = serializeValue(v, depth + 1);
      }
    } catch (err) {
      out[k] = `[Unreadable: ${String(err)}]`;
    }
  }
  return out;
}

function parseCookies(cookieHeader: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      map[k] = v;
    }
  }
  return map;
}

function evaluateVerdict(params: {
  host: string;
  cfClearance: string;
  headers: Record<string, string>;
  cf: Record<string, unknown>;
}): EdgeVerdict {
  const { host, cfClearance, headers, cf } = params;
  const ua = headers["user-agent"] || "";
  const isWorkersDev = host.endsWith(".workers.dev");

  // 1. Cloudflare 5s Shield ticket
  const clearancePass = Boolean(cfClearance) && !isWorkersDev;
  const clearanceCheck: VerdictCheck = {
    id: "cf_clearance",
    label: "5s 盾票据 (cf_clearance)",
    pass: clearancePass,
    detail: clearancePass
      ? `已携带 cf_clearance（${cfClearance.length} chars），经由 ${host} 边缘放行`
      : isWorkersDev
        ? `当前访问的是无盾域名 ${host}（不经过 revlab2026.shop 5s 盾）`
        : "未检测到 cf_clearance Cookie",
  };

  // 2. TLS handshake profile
  const tlsVersion = String(cf.tlsVersion || "");
  const helloLen = Number(cf.tlsClientHelloLength || 0);
  const kex = String(cf.tlsClientKeyExchangeGroup || "");
  const tlsPass = (tlsVersion === "TLSv1.3" || tlsVersion === "TLSv1.2") && helloLen >= 450;
  const tlsCheck: VerdictCheck = {
    id: "tls_profile",
    label: "TLS 握手特征",
    pass: tlsPass,
    detail: tlsPass
      ? `${tlsVersion} · ClientHello ${helloLen} B · KEX ${kex || "-"}（符合现代浏览器特征）`
      : `${tlsVersion || "无 TLS"} · ClientHello ${helloLen || 0} B · KEX ${kex || "-"}（ClientHello 偏短或非浏览器 TLS 栈）`,
  };

  // 3. Browser standard headers
  const hasScriptUa = !ua || SCRIPT_UA_RE.test(ua);
  const hasSecFetch = Boolean(
    headers["sec-fetch-site"] || headers["sec-fetch-mode"] || headers["sec-fetch-dest"]
  );
  const hasAcceptLang = Boolean(headers["accept-language"]);
  const missingHeaders: string[] = [];
  if (!hasSecFetch) missingHeaders.push("sec-fetch-*");
  if (!hasAcceptLang) missingHeaders.push("accept-language");
  const browserHeadersPass = !hasScriptUa && missingHeaders.length === 0;
  const browserHeadersCheck: VerdictCheck = {
    id: "browser_headers",
    label: "浏览器标准头完整性",
    pass: browserHeadersPass,
    detail: browserHeadersPass
      ? `具备 sec-fetch-* 与 accept-language，UA 无脚本特征`
      : [
          hasScriptUa ? `检测到脚本/缺失 UA (${ua || "empty"})` : "",
          missingHeaders.length ? `缺少 ${missingHeaders.join(", ")}` : "",
        ]
          .filter(Boolean)
          .join("；"),
  };

  // 4. UA vs Client Hints consistency
  const claimsChromium = /(?:Chrome|Chromium|Edg)\/\d+/i.test(ua) && !hasScriptUa;
  const chUa = headers["sec-ch-ua"] || "";
  const chPlatform = (headers["sec-ch-ua-platform"] || "").replace(/"/g, "");
  let uaConsistencyPass = true;
  let uaDetail = "UA 与 Client Hints 一致";

  if (hasScriptUa) {
    uaConsistencyPass = false;
    uaDetail = `非浏览器 UA（${ua || "empty"}），无浏览器 Client Hints`;
  } else if (claimsChromium && (!chUa || !chPlatform)) {
    uaConsistencyPass = false;
    uaDetail = "UA 声明为 Chromium 内核，但缺少 sec-ch-ua / sec-ch-ua-platform（疑似伪造 UA）";
  } else if (chPlatform) {
    const p = chPlatform.toLowerCase();
    const mismatch =
      (p === "macos" && !/Macintosh|Mac OS X/i.test(ua)) ||
      (p === "windows" && !/Windows/i.test(ua)) ||
      (p === "android" && !/Android/i.test(ua)) ||
      (p === "linux" && (!/Linux/i.test(ua) || /Android/i.test(ua)));
    if (mismatch) {
      uaConsistencyPass = false;
      uaDetail = `平台矛盾：sec-ch-ua-platform="${chPlatform}" 与 UA 不匹配`;
    } else {
      uaDetail = `UA 与 sec-ch-ua-platform="${chPlatform}" 自洽`;
    }
  } else {
    uaDetail = "非 Chromium 浏览器 UA，不要求 sec-ch-ua 头";
  }

  const uaConsistencyCheck: VerdictCheck = {
    id: "ua_consistency",
    label: "UA 与 Client Hints 一致性",
    pass: uaConsistencyPass,
    detail: uaDetail,
  };

  const checks = [clearanceCheck, tlsCheck, browserHeadersCheck, uaConsistencyCheck];
  const passed = checks.filter((c) => c.pass).length;
  const total = checks.length;
  const level: "PASS" | "WARN" = passed === total ? "PASS" : "WARN";
  const failedLabels = checks.filter((c) => !c.pass).map((c) => c.label);

  return {
    level,
    passed,
    total,
    summary:
      level === "PASS"
        ? "已通过 Cloudflare 5s 盾，且 TLS / 请求头一致性校验全部通过"
        : `存在 ${total - passed} 项特征异常：${failedLabels.join("、")}`,
    checks,
  };
}

export function buildEdgeSnapshot(request: Request) {
  const url = new URL(request.url);
  const headers = Object.fromEntries(
    [...request.headers.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  );
  const cookies = parseCookies(request.headers.get("cookie") || "");
  const cfClearance = cookies["cf_clearance"] || "";
  const cf = serializeValue((request as Request & { cf?: unknown }).cf || {}) as Record<
    string,
    unknown
  >;
  const verdict = evaluateVerdict({
    host: url.host,
    cfClearance,
    headers,
    cf,
  });

  return {
    ok: true,
    verdict,
    request: {
      method: request.method,
      url: request.url,
      host: url.host,
      pathname: url.pathname,
      search: url.search,
      timestamp: new Date().toISOString(),
    },
    shield: {
      cf_clearance_present: Boolean(cfClearance),
      cf_clearance_length: cfClearance.length,
      cf_clearance: cfClearance || null,
      cookie_names: Object.keys(cookies),
      cookies,
    },
    headers,
    cf,
  };
}

export function handleCf5sApi(request: Request): Response {
  const url = new URL(request.url);
  const snapshot = buildEdgeSnapshot(request);

  if (url.pathname === "/api/data" || url.pathname === "/api/cf-5s/data") {
    return Response.json(
      {
        ...snapshot,
        message: "Protected API response behind Cloudflare 5s Shield",
        items: [
          { id: 1, name: "Reverse Course Demo A", category: "WAF / 5s Shield", price: 99 },
          { id: 2, name: "Reverse Course Demo B", category: "TLS / HTTP2 Fingerprint", price: 199 },
          { id: 3, name: "Reverse Course Demo C", category: "Cookie / HttpOnly Reuse", price: 299 },
        ],
      },
      { headers: { "cache-control": "no-store" } }
    );
  }

  return Response.json(snapshot, {
    headers: { "cache-control": "no-store" },
  });
}
