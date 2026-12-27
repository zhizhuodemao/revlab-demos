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

  return {
    ok: true,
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
