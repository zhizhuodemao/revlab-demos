import { handleCf5sApi } from "./routes/cf-5s";
import { handleCfTelemetryApi } from "./routes/cf-telemetry";

export interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // 1. Modular API routes (add future lab API handlers here)
    if (url.pathname === "/api/data" || url.pathname.startsWith("/api/cf-5s")) {
      return handleCf5sApi(request);
    }

    if (url.pathname.startsWith("/api/cf-telemetry")) {
      return handleCfTelemetryApi(request);
    }

    if (url.pathname === "/api/health") {
      return Response.json(
        { ok: true, service: "revlab-demos", timestamp: new Date().toISOString() },
        { headers: { "cache-control": "no-store" } }
      );
    }

    // 2. Fallback to static SPA assets
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
