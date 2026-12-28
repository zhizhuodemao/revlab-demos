/**
 * Cloudflare Worker backend endpoints for LAB-02 (CF Telemetry Reproduction).
 * Strictly self-contained educational endpoints hosted on revlab-demos:
 *   - GET /api/cf-telemetry/cors-token   (#04 Worker CORS 204 + exposed token header)
 *   - GET /api/cf-telemetry/pat          (#05 Private Access Token 401 challenge + receipt header)
 *   - GET /api/cf-telemetry/di           (#28 Valid 47x97 PNG + Server-Timing + Timing-Allow-Origin)
 *   - GET /api/cf-telemetry/ca-probe     (M#05 Dual-endpoint ca2/ca1 concurrent connectivity)
 *   - GET /api/cf-telemetry/ws           (M#22 Native WebSocketPair echo server for serial RTT)
 */

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < bytes.length; i++) {
    s1 = (s1 + bytes[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  return ((s2 << 16) | s1) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  dv.setUint32(8 + data.length, crc, false);
  return out;
}

/** Generate a valid, standards-compliant grayscale PNG of exact width x height (default 47x97). */
export function buildSolidPng(width: number, height: number): Uint8Array {
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = new Uint8Array(13);
  const ihdrDv = new DataView(ihdr.buffer);
  ihdrDv.setUint32(0, width, false);
  ihdrDv.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // non-interlaced

  // Raw scanlines: each row starts with filter byte 0 + width grayscale pixels
  const rowLen = 1 + width;
  const raw = new Uint8Array(rowLen * height);
  for (let y = 0; y < height; y++) {
    const base = y * rowLen;
    raw[base] = 0; // filter none
    for (let x = 0; x < width; x++) {
      raw[base + 1 + x] = (x * 5 + y * 2) & 0xff;
    }
  }

  // Wrap raw bytes in a single valid uncompressed zlib stored block (max 65535 B)
  const zlib = new Uint8Array(2 + 5 + raw.length + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  zlib[2] = 0x01; // BFINAL=1, BTYPE=00
  zlib[3] = raw.length & 0xff;
  zlib[4] = (raw.length >>> 8) & 0xff;
  const nlen = (~raw.length) & 0xffff;
  zlib[5] = nlen & 0xff;
  zlib[6] = (nlen >>> 8) & 0xff;
  zlib.set(raw, 7);
  new DataView(zlib.buffer).setUint32(7 + raw.length, adler32(raw), false);

  const chunks = [
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib),
    pngChunk("IEND", new Uint8Array(0)),
  ];
  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const png = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    png.set(c, offset);
    offset += c.length;
  }
  return png;
}

const CACHED_DI_PNG_47x97 = buildSolidPng(47, 97);

function makeReceiptToken(tag: string, sid: string): string {
  const raw = JSON.stringify({
    v: 1,
    vendor: "cf",
    tag,
    sid,
    ts: Date.now(),
    nonce: crypto.randomUUID(),
  });
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function corsHeaders(extra?: Record<string, string>): Headers {
  const h = new Headers({
    "cache-control": "no-store",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, OPTIONS",
    ...(extra || {}),
  });
  return h;
}

export function handleCfTelemetryApi(request: Request): Response {
  const url = new URL(request.url);
  const sid = url.searchParams.get("sid") || "anonymous";

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders({
        "access-control-expose-headers": "x-revlab-token, x-revlab-request-receipt",
      }),
    });
  }

  // #04: Worker CORS 204 token receipt
  if (url.pathname === "/api/cf-telemetry/cors-token") {
    const token = makeReceiptToken("probe-04-cors", sid);
    return new Response(null, {
      status: 204,
      headers: corsHeaders({
        "x-revlab-token": token,
        "access-control-expose-headers": "x-revlab-token",
      }),
    });
  }

  // #05: Private Access Token 401 challenge + receipt header
  if (url.pathname === "/api/cf-telemetry/pat") {
    const receipt = makeReceiptToken("probe-05-pat", sid);
    return new Response(
      JSON.stringify({
        ok: false,
        challenge: "PrivateToken",
        note: "Simulated PAT 401 challenge response with receipt header",
      }),
      {
        status: 401,
        headers: corsHeaders({
          "content-type": "application/json; charset=utf-8",
          "www-authenticate":
            'PrivateToken challenge="cmV2bGFiLWRlbW8tY2hhbGxlbmdl", token-key="cmV2bGFiLWRlbW8tdG9rZW4ta2V5"',
          "x-revlab-request-receipt": receipt,
          "access-control-expose-headers": "x-revlab-request-receipt, www-authenticate",
        }),
      }
    );
  }

  // #28: Dynamic 47x97 PNG + Server-Timing + Timing-Allow-Origin
  if (url.pathname === "/api/cf-telemetry/di") {
    const receipt = makeReceiptToken("probe-28-di", sid);
    return new Response(CACHED_DI_PNG_47x97.buffer as ArrayBuffer, {
      status: 200,
      headers: corsHeaders({
        "content-type": "image/png",
        "timing-allow-origin": "*",
        "server-timing": `revlab_di;dur=1;desc="${receipt}"`,
      }),
    });
  }

  // M#05: Dual-endpoint ca2/ca1 probe
  if (url.pathname === "/api/cf-telemetry/ca-probe") {
    const ep = url.searchParams.get("ep") || "ca2";
    return Response.json(
      { ok: true, vendor: "cf", probe: "M#05", endpoint: ep, sid, ts: Date.now() },
      { headers: corsHeaders() }
    );
  }

  // M#22: Native Cloudflare Workers WebSocketPair echo server
  if (url.pathname === "/api/cf-telemetry/ws") {
    const upgradeHeader = request.headers.get("upgrade") || "";
    if (upgradeHeader.toLowerCase() !== "websocket") {
      return new Response("Expected Upgrade: websocket", {
        status: 426,
        headers: { "cache-control": "no-store", upgrade: "websocket" },
      });
    }
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.accept();
    server.addEventListener("message", (event) => {
      try {
        server.send(typeof event.data === "string" ? event.data : String(event.data));
      } catch {
        // client closed
      }
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  return Response.json(
    { ok: false, error: "Unknown cf-telemetry endpoint", pathname: url.pathname },
    { status: 404, headers: { "cache-control": "no-store" } }
  );
}
