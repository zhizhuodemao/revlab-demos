import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { build as esbuild } from "esbuild";

const ROOT = process.cwd();

test("wrangler.jsonc configuration is valid and keeps custom domain + API routing", () => {
  const raw = fs.readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  const cfg = JSON.parse(raw);
  assert.equal(cfg.name, "revlab-5s-demo");
  assert.equal(cfg.main, "worker/index.ts");
  assert.equal(cfg.assets?.directory, "./dist");
  assert.equal(cfg.assets?.binding, "ASSETS");
  assert.ok(
    Array.isArray(cfg.assets?.run_worker_first) && cfg.assets.run_worker_first.includes("/api/*"),
    "run_worker_first must include /api/*"
  );
  assert.ok(
    Array.isArray(cfg.routes) &&
      cfg.routes.some((r) => r.pattern === "revlab2026.shop" && r.custom_domain === true),
    "revlab2026.shop custom_domain route must be declared"
  );
});

test("dist/ production assets exist after build", () => {
  const indexHtml = path.join(ROOT, "dist/index.html");
  assert.ok(fs.existsSync(indexHtml), "dist/index.html must exist");
  const html = fs.readFileSync(indexHtml, "utf8");
  assert.match(html, /color-scheme" content="light"/);
  const assets = fs.readdirSync(path.join(ROOT, "dist/assets"));
  assert.ok(assets.some((f) => f.endsWith(".js")), "dist/assets must contain JS bundle");
  assert.ok(assets.some((f) => f.endsWith(".css")), "dist/assets must contain CSS bundle");
});

test("src/labs/registry.ts has unique ids and paths", () => {
  const src = fs.readFileSync(path.join(ROOT, "src/labs/registry.ts"), "utf8");
  const ids = [...src.matchAll(/\bid:\s*"([^"]+)"/g)].map((m) => m[1]);
  const paths = [...src.matchAll(/\bpath:\s*"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 1, "at least one lab must be registered");
  assert.equal(new Set(ids).size, ids.length, "lab ids must be unique");
  assert.equal(new Set(paths).size, paths.length, "lab paths must be unique");
});

test("Worker API routes handle /api/health, /api/cf-5s/inspect, /api/data and ASSETS fallback", async () => {
  const tmpFile = path.join(os.tmpdir(), `revlab-worker-${Date.now()}.mjs`);
  await esbuild({
    entryPoints: [path.join(ROOT, "worker/index.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    outfile: tmpFile,
  });

  try {
    const mod = await import(pathToFileURL(tmpFile).href);
    const worker = mod.default;
    let assetsCalled = false;
    const mockEnv = {
      ASSETS: {
        async fetch() {
          assetsCalled = true;
          return new Response("<html>spa</html>", { status: 200 });
        },
      },
    };

    // 1. /api/health
    const healthRes = await worker.fetch(new Request("https://revlab2026.shop/api/health"), mockEnv);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("cache-control"), "no-store");
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, "revlab-demos");

    // 2. /api/cf-5s/inspect with long 300-char cf_clearance cookie & mock request.cf
    const longClearance = "C".repeat(300);
    const inspectReq = new Request("https://revlab2026.shop/api/cf-5s/inspect", {
      headers: {
        cookie: `cf_clearance=${longClearance}; demo_flag=1`,
        "user-agent": "RevLabTest/1.0",
        "cf-connecting-ip": "1.2.3.4",
      },
    });
    Object.defineProperty(inspectReq, "cf", {
      value: {
        colo: "LAX",
        asn: 13335,
        tlsVersion: "TLSv1.3",
        tlsClientHelloLength: "512",
        httpProtocol: "HTTP/2",
      },
    });
    const inspectRes = await worker.fetch(inspectReq, mockEnv);
    assert.equal(inspectRes.status, 200);
    const inspectJson = await inspectRes.json();
    assert.equal(inspectJson.shield.cf_clearance_present, true);
    assert.equal(inspectJson.shield.cf_clearance_length, 300);
    assert.equal(inspectJson.shield.cookies.demo_flag, "1");
    assert.equal(inspectJson.headers["cf-connecting-ip"], "1.2.3.4");
    assert.equal(inspectJson.cf.colo, "LAX");
    assert.equal(inspectJson.cf.tlsClientHelloLength, "512");

    // 3. /api/data
    const dataRes = await worker.fetch(new Request("https://revlab2026.shop/api/data"), mockEnv);
    assert.equal(dataRes.status, 200);
    const dataJson = await dataRes.json();
    assert.equal(dataJson.ok, true);
    assert.ok(Array.isArray(dataJson.items) && dataJson.items.length >= 3);

    // 4. Non-API path falls back to ASSETS
    const spaRes = await worker.fetch(new Request("https://revlab2026.shop/labs/cf-5s"), mockEnv);
    assert.equal(spaRes.status, 200);
    assert.equal(assetsCalled, true);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});
