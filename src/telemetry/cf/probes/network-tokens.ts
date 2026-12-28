import type { ProbeDefinition } from "../../core/types";
import { runInWorker, safeErrorMessage } from "../../core/utils";

const WORKER_CORS_TOKEN_SCRIPT = `
self.onmessage = async function (ev) {
  var url = ev.data.url;
  try {
    if (typeof fetch !== "function") {
      self.postMessage({ status: "fetch_unavailable", httpStatus: null, token: null });
      return;
    }
    var r = await fetch(url, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      cache: "no-store"
    });
    if (r.status !== 204) {
      self.postMessage({ status: "http_error:" + r.status, httpStatus: r.status, token: null });
      return;
    }
    var token = r.headers.get("x-revlab-token");
    if (!token) {
      self.postMessage({ status: "no_token", httpStatus: r.status, token: null });
      return;
    }
    self.postMessage({ status: "ok", httpStatus: r.status, token: token });
  } catch (err) {
    self.postMessage({ status: "fetch_threw", httpStatus: null, token: null, error: String(err) });
  }
};
`;

const WORKER_PAT_SCRIPT = `
self.onmessage = async function (ev) {
  var url = ev.data.url;
  var t0 = Date.now();
  try {
    var r = await fetch(url, { cache: "no-cache", redirect: "follow" });
    var elapsedMs = Date.now() - t0;
    var receipt = r.headers.get("x-revlab-request-receipt");
    var wwwAuth = r.headers.get("www-authenticate");
    var body = await r.text();
    self.postMessage({
      error: null,
      httpStatus: r.status,
      ok: r.ok,
      statusCode: r.ok ? body.slice(0, 2048) : "non_ok_" + r.status,
      elapsedMs: elapsedMs,
      wwwAuthenticate: wwwAuth,
      receipt: receipt
    });
  } catch (err) {
    self.postMessage({
      error: String(err),
      httpStatus: null,
      ok: false,
      statusCode: "fetch_rejected",
      elapsedMs: Date.now() - t0,
      wwwAuthenticate: null,
      receipt: null
    });
  }
};
`;

const WORKER_DUAL_CA_SCRIPT = `
self.onmessage = function (ev) {
  var urls = ev.data.urls;
  var timeoutMs = ev.data.timeoutMs || 2000;
  var results = [
    [null, "PENDING"],
    [null, "PENDING"]
  ];
  var doneCount = 0;
  var finished = false;
  var finish = function () {
    if (finished) return;
    finished = true;
    for (var i = 0; i < 2; i++) {
      if (results[i][1] === "PENDING") results[i] = [null, "TIMEOUT"];
    }
    self.postMessage({ results: results });
  };
  var timer = setTimeout(finish, timeoutMs);
  var order = Math.random() < 0.5 ? [0, 1] : [1, 0];
  order.forEach(function (idx) {
    var t0 = Date.now();
    try {
      fetch(urls[idx], {
        method: "GET",
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer"
      }).then(
        function (r) {
          if (finished) return;
          results[idx] = r.ok ? [Date.now() - t0, "OK"] : [null, "FETCH_ERROR"];
          doneCount++;
          if (doneCount === 2) { clearTimeout(timer); finish(); }
        },
        function () {
          if (finished) return;
          results[idx] = [null, "FETCH_ERROR"];
          doneCount++;
          if (doneCount === 2) { clearTimeout(timer); finish(); }
        }
      );
    } catch (_) {
      results[idx] = [null, "SYNC_ERROR"];
      doneCount++;
      if (doneCount === 2) { clearTimeout(timer); finish(); }
    }
  });
};
`;

export const CF_NETWORK_TOKEN_PROBES: ProbeDefinition[] = [
  {
    id: "cf:#04",
    code: "#04",
    vendor: "cf",
    category: "network-tokens",
    title: "Worker CORS fetch 204 响应头回执",
    summary: "在 Web Worker 内以 mode:cors / credentials:omit 请求服务端 204 端点，验证 CORS 暴露头解析与真实网络栈",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "指向本站 Worker /api/cf-telemetry/cors-token（返回 204 + Access-Control-Expose-Headers: x-revlab-token），完全复现客户端采集链路",
    sourceRef: "inner-fo-2 · tag=50 · 2 字段",
    timeoutMs: 3000,
    async collect(ctx) {
      const url = new URL(
        `${ctx.apiBase}/cors-token?sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      return runInWorker(WORKER_CORS_TOKEN_SCRIPT, { url }, 2500);
    },
    formatPreview(data) {
      const d = data as { status?: string; httpStatus?: number | null; token?: string | null };
      return `${d.status} (HTTP ${d.httpStatus ?? "-"}, ${d.token ? `${d.token.length} B` : "0 B"})`;
    },
  },
  {
    id: "cf:#05",
    code: "#05",
    vendor: "cf",
    category: "network-tokens",
    title: "Private Access Token (/pat) 401 质询回执",
    summary: "在 Worker 内请求 PAT 挑战端点，服务端返回 401 + WWW-Authenticate: PrivateToken + 回执响应头，采集客户端耗时与回执",
    mode: "async-pool",
    fidelity: "protocol-sim",
    fidelityNote: "站点无法接入 Apple/Google 私密签发器，Worker 模拟返回相同 HTTP 401 + WWW-Authenticate: PrivateToken + 回执头，100% 复现 Chrome 降级路径",
    sourceRef: "inner-fo-2 · tag=27 · 6 字段",
    timeoutMs: 3000,
    async collect(ctx) {
      const ts = String(Date.now());
      const hex64 = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
        b.toString(16).padStart(2, "0")
      ).join("");
      const url = new URL(
        `${ctx.apiBase}/pat?sid=${encodeURIComponent(ctx.sessionId)}&ts=${ts}&tok=${hex64}`,
        window.location.origin
      ).href;
      const res = await runInWorker<Record<string, unknown>>(
        WORKER_PAT_SCRIPT,
        { url },
        2500
      );
      return {
        ...res,
        isSecureContext: window.isSecureContext,
        challengeHex64: hex64,
        challengeTimestamp: ts,
      };
    },
    formatPreview(data) {
      const d = data as { httpStatus?: number; elapsedMs?: number; receipt?: string | null };
      return `HTTP ${d.httpStatus ?? "-"} · ${d.elapsedMs ?? "-"}ms · receipt=${d.receipt ? `${d.receipt.length}B` : "null"}`;
    },
  },
  {
    id: "cf:#28",
    code: "#28",
    vendor: "cf",
    category: "network-tokens",
    title: "动态图像解码 (47×97 PNG) + Server-Timing 回执",
    summary: "注入 <link rel='preload'> 与隐藏 <img> 解码服务端动态 47×97 PNG，通过 PerformanceResourceTiming.serverTiming 读取回执",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "本站 Worker /api/cf-telemetry/di 动态返回合法 47×97 PNG + Server-Timing + Timing-Allow-Origin: *",
    sourceRef: "inner-fo-2 · tag=226 · 4 字段",
    timeoutMs: 6000,
    async collect(ctx) {
      const ts = String(Date.now());
      const url = new URL(
        `${ctx.apiBase}/di?sid=${encodeURIComponent(ctx.sessionId)}&ts=${ts}`,
        window.location.origin
      ).href;

      const link = document.createElement("link");
      link.rel = "preload";
      link.as = "image";
      link.href = url;
      document.head.appendChild(link);

      const img = document.createElement("img");
      img.style.display = "none";
      img.alt = "";

      try {
        const dims = await new Promise<{ width: number; height: number; status: string }>(
          (resolve) => {
            const timer = window.setTimeout(() => {
              resolve({ width: -1, height: -1, status: "timeout" });
            }, 5000);
            img.onload = () => {
              window.clearTimeout(timer);
              resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height, status: "ok" });
            };
            img.onerror = () => {
              window.clearTimeout(timer);
              resolve({ width: -1, height: -1, status: "img_error" });
            };
            img.src = url;
            document.body.appendChild(img);
          }
        );

        const entries = performance.getEntriesByName(
          url,
          "resource"
        ) as PerformanceResourceTiming[];
        const serverTimings: Array<{ name: string; duration: number; description: string }> = [];
        for (const entry of entries) {
          const st = entry.serverTiming || [];
          for (const item of st) {
            if (item.name === "revlab_di" && item.description.length <= 8192) {
              serverTimings.push({
                name: item.name,
                duration: item.duration,
                description: item.description,
              });
            }
          }
        }

        return {
          status: dims.status,
          decodedWidth: String(dims.width),
          decodedHeight: String(dims.height),
          serverTimestamp: ts,
          serverTimingReceipts: serverTimings,
        };
      } finally {
        img.remove();
        link.remove();
      }
    },
    formatPreview(data) {
      const d = data as { decodedWidth?: string; decodedHeight?: string; serverTimingReceipts?: unknown[] };
      return `${d.decodedWidth}×${d.decodedHeight} px · serverTiming=${d.serverTimingReceipts?.length ?? 0}`;
    },
  },
  {
    id: "cf:M#05",
    code: "M#05",
    vendor: "cf",
    category: "network-tokens",
    title: "双端点并发 Worker fetch 连通性探测（ca2 / ca1）",
    summary: "随机顺序并发发起 2 路 Worker CORS fetch（2,000 ms 预算 + 5 态状态机：PENDING/OK/TIMEOUT/FETCH_ERROR/SYNC_ERROR）",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "单域名无法绑定两套不同根 CA 证书，此处通过本站 Worker /api/cf-telemetry/ca-probe?ep=ca2|ca1 复现随机序并发 fetch 与 5 态超时机",
    sourceRef: "inner-fo-2 (click-mcp) · tag=188 · 2×2 矩阵",
    timeoutMs: 3000,
    async collect(ctx) {
      const u0 = new URL(
        `${ctx.apiBase}/ca-probe?ep=ca2&sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      const u1 = new URL(
        `${ctx.apiBase}/ca-probe?ep=ca1&sid=${encodeURIComponent(ctx.sessionId)}`,
        window.location.origin
      ).href;
      const res = await runInWorker<{ results: Array<[number | null, string]> }>(
        WORKER_DUAL_CA_SCRIPT,
        { urls: [u0, u1], timeoutMs: 2000 },
        2800
      );
      return {
        ca2: { elapsedMs: res.results[0][0], status: res.results[0][1] },
        ca1: { elapsedMs: res.results[1][0], status: res.results[1][1] },
        rawPairs: res.results,
      };
    },
    formatPreview(data) {
      const d = data as { ca2?: { status?: string; elapsedMs?: number | null }; ca1?: { status?: string; elapsedMs?: number | null } };
      return `ca2=${d.ca2?.status}(${d.ca2?.elapsedMs ?? "-"}ms) · ca1=${d.ca1?.status}(${d.ca1?.elapsedMs ?? "-"}ms)`;
    },
  },
  {
    id: "cf:M#22",
    code: "M#22",
    vendor: "cf",
    category: "network-tokens",
    title: "同源 WebSocket /ws 握手与 11 轮串行 RTT 测速",
    summary: "连接同源 WebSocket 回显端点，测量握手耗时与 11 次串行 ping-pong RTT（保留 5 µs 精度，2,000 ms 硬超时）",
    mode: "async-pool",
    fidelity: "worker-equiv",
    fidelityNote: "接入本站 Cloudflare Worker 原生 WebSocketPair 回显服务 /api/cf-telemetry/ws，真实测量握手 + 11 次串行 RTT",
    sourceRef: "inner-fo-2 (click-mcp) · tag=218 · 8 字段",
    timeoutMs: 3000,
    async collect(ctx) {
      if (typeof WebSocket === "undefined") {
        return {
          status: "UNSUPPORTED",
          sentCount: "0",
          receivedCount: "0",
          handshakeMs: "unreached",
          rttsMs: [],
          totalWallMs: "0",
          errorClass: null,
          closeErrorClass: null,
        };
      }
      const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${wsProto}//${window.location.host}${ctx.apiBase}/ws?sid=${encodeURIComponent(ctx.sessionId)}`;
      const targetSamples = 11;
      const maxSends = 12;
      const wallStart = Date.now();
      const perfStart = performance.now();

      return new Promise((resolve) => {
        let ws: WebSocket | null = null;
        let settled = false;
        let sent = 0;
        let received = 0;
        let handshakeMs: string = "unreached";
        const rtts: number[] = [];
        let errorClass: string | null = null;
        let closeErrorClass: string | null = null;

        const classifyErr = (err: unknown): string => {
          if (err instanceof TypeError) return "TypeError";
          if (typeof DOMException !== "undefined" && err instanceof DOMException) return "DOMException";
          if (err instanceof Error) return "Error";
          return "Other";
        };

        const finish = (status: string) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          if (ws && ws.readyState <= 1) {
            try {
              ws.close();
            } catch (err) {
              closeErrorClass = classifyErr(err);
            }
          }
          resolve({
            status,
            sentCount: String(sent),
            receivedCount: String(received),
            handshakeMs,
            rttsMs: rtts,
            totalWallMs: String(Date.now() - wallStart),
            errorClass,
            closeErrorClass,
          });
        };

        const timer = window.setTimeout(() => {
          finish(received >= targetSamples ? "COMPLETE" : "TIMEOUT");
        }, 2000);

        try {
          ws = new WebSocket(wsUrl);
        } catch (err) {
          errorClass = classifyErr(err);
          finish("INIT_ERROR");
          return;
        }

        const sendPing = () => {
          if (!ws || settled || sent >= maxSends) return;
          try {
            sent++;
            ws.send(String(performance.now()));
          } catch (err) {
            errorClass = classifyErr(err);
            finish("SEND_ERROR");
          }
        };

        ws.onopen = () => {
          handshakeMs = String(Math.round(performance.now() - perfStart));
          sendPing();
        };

        ws.onmessage = (ev) => {
          if (settled) return;
          const echoed = Number(ev.data);
          if (Number.isFinite(echoed)) {
            rtts.push(Math.round((performance.now() - echoed) * 1000) / 1000);
          }
          received++;
          if (received >= targetSamples) {
            finish("COMPLETE");
          } else {
            sendPing();
          }
        };

        ws.onerror = () => {
          if (!settled) {
            finish(handshakeMs === "unreached" ? "CONNECT_ERROR" : "RUNTIME_ERROR");
          }
        };

        ws.onclose = () => {
          if (!settled) {
            finish(received >= targetSamples ? "COMPLETE" : "EARLY_CLOSE");
          }
        };
      });
    },
    formatPreview(data) {
      const d = data as { status?: string; handshakeMs?: string; receivedCount?: string; rttsMs?: number[] };
      const avg =
        d.rttsMs && d.rttsMs.length
          ? `${(d.rttsMs.reduce((a, b) => a + b, 0) / d.rttsMs.length).toFixed(2)}ms`
          : "-";
      return `${d.status} · hs=${d.handshakeMs}ms · ${d.receivedCount}/11 · avgRTT=${avg}`;
    },
  },
];
