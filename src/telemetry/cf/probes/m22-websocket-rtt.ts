import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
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
          if (!ws || settled) return;
          if (sent >= maxSends) {
            finish(received >= targetSamples ? "COMPLETE" : "INCOMPLETE");
            return;
          }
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
            // Exact M#22: preserve raw 5us float precision (no 3-decimal rounding)
            rtts.push(performance.now() - echoed);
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
  };
