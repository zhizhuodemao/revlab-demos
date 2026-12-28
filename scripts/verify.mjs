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

test("Worker API routes and verdict mechanism work for PASS and WARN cases", async () => {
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

    // 2. PASS case: real browser-like request with 300-char cf_clearance + TLSv1.3 + Client Hints
    const longClearance = "C".repeat(300);
    const browserReq = new Request("https://revlab2026.shop/api/cf-5s/inspect", {
      headers: {
        cookie: `cf_clearance=${longClearance}; demo_flag=1`,
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
        "accept-language": "zh-CN,zh;q=0.9",
        "sec-fetch-site": "same-origin",
        "sec-ch-ua": '"Chromium";v="135"',
        "sec-ch-ua-platform": '"macOS"',
        "cf-connecting-ip": "1.2.3.4",
      },
    });
    Object.defineProperty(browserReq, "cf", {
      value: {
        colo: "LAX",
        asn: 13335,
        tlsVersion: "TLSv1.3",
        tlsClientHelloLength: "517",
        tlsClientKeyExchangeGroup: "X25519MLKEM768",
        httpProtocol: "HTTP/2",
      },
    });
    const passRes = await worker.fetch(browserReq, mockEnv);
    assert.equal(passRes.status, 200);
    const passJson = await passRes.json();
    assert.equal(passJson.verdict.level, "PASS");
    assert.equal(passJson.verdict.passed, 4);
    assert.equal(passJson.verdict.total, 4);
    assert.equal(passJson.shield.cf_clearance_length, 300);

    // 3. WARN case: spoofed Chrome UA without sec-ch-ua, short ClientHello, no cf_clearance
    const spoofReq = new Request("https://revlab-5s-demo.vmbmvbv.workers.dev/api/data", {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
      },
    });
    Object.defineProperty(spoofReq, "cf", {
      value: {
        tlsVersion: "TLSv1.3",
        tlsClientHelloLength: "335",
        tlsClientKeyExchangeGroup: "X25519",
      },
    });
    const warnRes = await worker.fetch(spoofReq, mockEnv);
    assert.equal(warnRes.status, 200);
    const warnJson = await warnRes.json();
    assert.equal(warnJson.verdict.level, "WARN");
    assert.equal(warnJson.verdict.passed, 0);
    assert.ok(Array.isArray(warnJson.items) && warnJson.items.length >= 3);

    // 4. Non-API path falls back to ASSETS
    const spaRes = await worker.fetch(new Request("https://revlab2026.shop/labs/cf-5s"), mockEnv);
    assert.equal(spaRes.status, 200);
    assert.equal(assetsCalled, true);

    // 5. /api/cf-telemetry/* endpoints (LAB-02)
    const corsRes = await worker.fetch(
      new Request("https://revlab2026.shop/api/cf-telemetry/cors-token?sid=test1"),
      mockEnv
    );
    assert.equal(corsRes.status, 204);
    assert.ok(corsRes.headers.get("x-revlab-token"));
    assert.match(corsRes.headers.get("access-control-expose-headers") || "", /x-revlab-token/);

    const patRes = await worker.fetch(
      new Request("https://revlab2026.shop/api/cf-telemetry/pat?sid=test1"),
      mockEnv
    );
    assert.equal(patRes.status, 401);
    assert.match(patRes.headers.get("www-authenticate") || "", /PrivateToken/);
    assert.ok(patRes.headers.get("x-revlab-request-receipt"));

    const diRes = await worker.fetch(
      new Request("https://revlab2026.shop/api/cf-telemetry/di?sid=test1"),
      mockEnv
    );
    assert.equal(diRes.status, 200);
    assert.equal(diRes.headers.get("content-type"), "image/png");
    assert.equal(diRes.headers.get("timing-allow-origin"), "*");
    assert.match(diRes.headers.get("server-timing") || "", /revlab_di;dur=1;desc="/);
    const pngBuf = new Uint8Array(await diRes.arrayBuffer());
    assert.deepEqual(Array.from(pngBuf.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    const dv = new DataView(pngBuf.buffer, pngBuf.byteOffset, pngBuf.byteLength);
    assert.equal(dv.getUint32(16, false), 47, "PNG width must be 47");
    assert.equal(dv.getUint32(20, false), 97, "PNG height must be 97");

    const caRes = await worker.fetch(
      new Request("https://revlab2026.shop/api/cf-telemetry/ca-probe?ep=ca2&sid=test1"),
      mockEnv
    );
    assert.equal(caRes.status, 200);
    const caJson = await caRes.json();
    assert.equal(caJson.ok, true);
    assert.equal(caJson.endpoint, "ca2");

    const wsRes = await worker.fetch(
      new Request("https://revlab2026.shop/api/cf-telemetry/ws"),
      mockEnv
    );
    assert.equal(wsRes.status, 426);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
});

test("CF telemetry registry has 43 uniquely labeled cf probes and valid WASM benchmark binary", async () => {
  const tmpTelemetry = path.join(os.tmpdir(), `revlab-telemetry-${Date.now()}.mjs`);
  await esbuild({
    entryPoints: [path.join(ROOT, "src/telemetry/cf/index.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    outfile: tmpTelemetry,
  });
  const tmpWasm = path.join(os.tmpdir(), `revlab-wasm-${Date.now()}.mjs`);
  await esbuild({
    entryPoints: [path.join(ROOT, "src/telemetry/cf/probes/16-wasm-simd-bench.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    outfile: tmpWasm,
  });

  try {
    const {
      CF_TELEMETRY_MODULE,
      CF_WIRE_ADAPTERS,
      buildCfWireBundle,
    } = await import(pathToFileURL(tmpTelemetry).href);
    assert.equal(CF_TELEMETRY_MODULE.vendor, "cf");
    assert.equal(CF_TELEMETRY_MODULE.categories.length, 9);
    assert.equal(CF_TELEMETRY_MODULE.probes.length, 43);

    const catIds = new Set(CF_TELEMETRY_MODULE.categories.map((c) => c.id));
    const ids = new Set();
    const codes = new Set();
    for (const p of CF_TELEMETRY_MODULE.probes) {
      assert.equal(p.vendor, "cf", `probe ${p.id} must be tagged cf`);
      assert.ok(catIds.has(p.category), `probe ${p.id} category ${p.category} must exist`);
      assert.ok(!ids.has(p.id), `duplicate probe id ${p.id}`);
      assert.ok(!codes.has(p.code), `duplicate probe code ${p.code}`);
      assert.equal(typeof p.wireTag, "number", `probe ${p.id} must declare wireTag`);
      assert.equal(typeof p.formatWire, "function", `probe ${p.id} must declare formatWire`);
      const wireOut = p.formatWire({});
      if (p.id === "cf:OUTER") {
        assert.deepEqual(
          Object.keys(wireOut),
          CF_WIRE_ADAPTERS[p.id].expectedSlots,
          `probe ${p.id} wire top-level frame keys must match captured outer-fo-2 schema`
        );
        assert.equal(wireOut.part1.__tag, 207);
        assert.equal(wireOut.main.__tag, 226);
        assert.equal(wireOut.meta.__tag, p.wireTag);
      } else {
        assert.equal(wireOut.__tag, p.wireTag, `probe ${p.id} formatWire must emit __tag=${p.wireTag}`);
        const expectedKeys = [...CF_WIRE_ADAPTERS[p.id].expectedSlots, "__tag"];
        assert.deepEqual(
          Object.keys(wireOut),
          expectedKeys,
          `probe ${p.id} wire slot keys must match captured CF schema`
        );
      }
      ids.add(p.id);
      codes.add(p.code);
    }

    // Verify exact inner-fo-2 tag ordering matches captured req-10-22694.json (#01..#39)
    const expectedInnerFo2Tags = [
      30, 184, 57, 50, 27, 228, 170, 139, 121, 141, 122, 179, 145, 15, 163, 199,
      201, 180, 229, 110, 37, 135, 250, 105, 8, 224, 142, 226, 221, 152, 16, 53,
      107, 248, 29, 185, 251, 115, 156,
    ];
    const emptyBundle = buildCfWireBundle(CF_TELEMETRY_MODULE.probes, {}, "verify-session");
    assert.equal(emptyBundle.innerFo2.probes.length, 39);
    assert.deepEqual(
      emptyBundle.innerFo2.probes.map((p) => p.tag),
      expectedInnerFo2Tags,
      "innerFo2 wire tag sequence must match captured req-10-22694.json 1:1"
    );
    assert.equal(emptyBundle.innerFo3Extra?.tag, 138);
    assert.deepEqual(
      emptyBundle.dynamicNetworkExtra.map((p) => p.tag),
      [188, 218]
    );
    assert.equal(emptyBundle.outerFo2?.tag, 14);

    const { buildEducationalBenchWasm } = await import(pathToFileURL(tmpWasm).href);
    const bytes = buildEducationalBenchWasm();
    assert.equal(WebAssembly.validate(bytes), true, "educational WASM binary must validate");
    const { instance } = await WebAssembly.instantiate(bytes);
    for (const k of ["k0", "k1", "k2", "k3"]) {
      assert.equal(typeof instance.exports[k], "function", `WASM must export ${k}`);
      assert.equal(typeof instance.exports[k](100), "number");
    }
  } finally {
    fs.rmSync(tmpTelemetry, { force: true });
    fs.rmSync(tmpWasm, { force: true });
  }
});
