import { useCallback, useEffect, useMemo, useState } from "react";
import {
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Terminal,
  Cookie,
  Globe,
  Cpu,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CodeBlock,
  CopyButton,
  KeyValueTable,
} from "../../components/ui/primitives";

interface VerdictCheck {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

interface EdgeVerdict {
  level: "PASS" | "WARN";
  passed: number;
  total: number;
  summary: string;
  checks: VerdictCheck[];
}

interface EdgeSnapshot {
  ok: boolean;
  verdict?: EdgeVerdict;
  request: {
    method: string;
    url: string;
    host: string;
    pathname: string;
    search: string;
    timestamp: string;
  };
  shield: {
    cf_clearance_present: boolean;
    cf_clearance_length: number;
    cf_clearance: string | null;
    cookie_names: string[];
    cookies: Record<string, string>;
  };
  headers: Record<string, string>;
  cf: Record<string, unknown>;
}

type TabId = "shield" | "headers" | "cf" | "api";

function str(val: unknown, fallback = "-"): string {
  if (val === null || val === undefined || val === "") return fallback;
  return String(val);
}

export function Cf5sLab() {
  const [snapshot, setSnapshot] = useState<EdgeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("shield");
  const [headerQuery, setHeaderQuery] = useState("");
  const [docCookieOutput, setDocCookieOutput] = useState<string | null>(null);
  const [apiResp, setApiResp] = useState<string | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await fetch("/api/cf-5s/inspect", { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as EdgeSnapshot;
      setSnapshot(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const handleFetchProtectedApi = async () => {
    setApiLoading(true);
    try {
      const r = await fetch("/api/data", { cache: "no-store" });
      const text = await r.text();
      setApiResp(`HTTP ${r.status} ${r.statusText}\n${text}`);
    } catch (e) {
      setApiResp(`Request failed: ${String(e)}`);
    } finally {
      setApiLoading(false);
    }
  };

  const handleCheckDocCookie = () => {
    setDocCookieOutput(
      `document.cookie = ${JSON.stringify(document.cookie)}\n` +
        `说明：cf_clearance 带有 HttpOnly 标志，前端 JS 无法读取；浏览器发起同源请求时由内核自动携带给服务端。`
    );
  };

  const cf = snapshot?.cf ?? {};
  const headers = snapshot?.headers ?? {};
  const cookies = snapshot?.shield.cookies ?? {};
  const verdict = snapshot?.verdict;

  const filteredHeaders = useMemo(() => {
    const q = headerQuery.trim().toLowerCase();
    return Object.entries(headers).filter(([k, v]) => {
      if (!q) return true;
      return k.toLowerCase().includes(q) || v.toLowerCase().includes(q);
    });
  }, [headers, headerQuery]);

  const fingerprintEntries = useMemo<Array<[string, string]>>(() => {
    if (!snapshot) return [];
    const keys = [
      "httpProtocol",
      "requestPriority",
      "requestHeaderNames",
      "tlsVersion",
      "tlsCipher",
      "tlsClientKeyExchangeGroup",
      "tlsClientHelloLength",
      "tlsClientCiphersSha1",
      "tlsClientExtensionsSha1",
      "tlsClientRandom",
      "clientTcpRtt",
      "clientQuicRtt",
      "colo",
      "asn",
      "asOrganization",
      "country",
      "region",
      "city",
      "timezone",
    ];
    return keys
      .filter((k) => cf[k] !== undefined)
      .map((k) => [
        k,
        typeof cf[k] === "object" ? JSON.stringify(cf[k]) : String(cf[k]),
      ]);
  }, [snapshot, cf]);

  const curlCmd = `curl -i https://${snapshot?.request.host || "revlab2026.shop"}/api/data`;

  return (
    <div className="min-w-0-safe flex flex-col gap-5">
      {/* Hero Summary */}
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="min-w-0-safe flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0-safe flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">LAB-01</Badge>
                {verdict ? (
                  verdict.level === "PASS" ? (
                    <Badge variant="success">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      PASS ({verdict.passed}/{verdict.total})
                    </Badge>
                  ) : (
                    <Badge variant="warning">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                      WARN ({verdict.passed}/{verdict.total})
                    </Badge>
                  )
                ) : null}
              </div>
              <h1 className="m-0 text-xl font-semibold tracking-tight text-slate-900">
                Cloudflare 5s 盾与边缘指纹观测台
              </h1>
              <p className="m-0 text-xs text-slate-500">
                实时展示 Cloudflare Worker 收到的完整 Cookies、全部请求头与{" "}
                <code className="rounded bg-sky-50 px-1 py-0.5 font-mono text-sky-700">
                  request.cf
                </code>{" "}
                边缘指纹，并给出 4 项实测一致性评判结论。
              </p>
            </div>
            <Button variant="secondary" onClick={loadSnapshot} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
              重新采集
            </Button>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              采集失败：{error}（如果在本地 Vite 开发模式，需通过 Worker 运行或部署到 Cloudflare 后查看真实边缘字段）
            </div>
          )}

          {/* Verdict Panel */}
          {verdict && (
            <div
              className={`min-w-0-safe rounded-xl border p-4 ${
                verdict.level === "PASS"
                  ? "border-emerald-200 bg-emerald-50/55"
                  : "border-amber-200 bg-amber-50/60"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0-safe flex items-center gap-2">
                  {verdict.level === "PASS" ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  )}
                  <span
                    className={`text-sm font-semibold ${
                      verdict.level === "PASS" ? "text-emerald-900" : "text-amber-900"
                    }`}
                  >
                    评判结论：{verdict.level}（{verdict.passed}/{verdict.total} 通过）
                  </span>
                </div>
                <span className="text-[11px] text-slate-500">
                  注：被 5s 盾拦截的请求会在边缘直接返回 HTTP 403（BLOCK）
                </span>
              </div>
              <p className="mb-3 mt-1 text-xs text-slate-600">{verdict.summary}</p>
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {verdict.checks.map((c) => (
                  <div
                    key={c.id}
                    className="min-w-0-safe flex items-start gap-2.5 rounded-lg border border-slate-200/80 bg-white/95 px-3 py-2.5"
                  >
                    {c.pass ? (
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <XCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-rose-500"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0-safe flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-slate-900">{c.label}</span>
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            c.pass ? "text-emerald-700" : "text-rose-600"
                          }`}
                        >
                          {c.pass ? "PASS" : "WARN"}
                        </span>
                      </div>
                      <p className="mt-0.5 mb-0 break-anywhere text-[11px] leading-relaxed text-slate-500">
                        {c.detail}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stat Grid */}
          <div className="stat-grid">
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                cf_clearance
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-emerald-700">
                {snapshot?.shield.cf_clearance_present
                  ? `Present (${snapshot.shield.cf_clearance_length} chars)`
                  : "None"}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Protocol &amp; TLS
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-slate-900">
                {str(cf.httpProtocol)} · {str(cf.tlsVersion)}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                ClientHello / KEX
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-sky-700">
                {cf.tlsClientHelloLength ? `${cf.tlsClientHelloLength} B` : "-"} ·{" "}
                {str(cf.tlsClientKeyExchangeGroup)}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Edge Colo / RTT
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-slate-900">
                {str(cf.colo)} · {cf.clientTcpRtt !== undefined ? `${cf.clientTcpRtt} ms` : "-"}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                ASN / Network
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-slate-900">
                {cf.asn ? `AS${cf.asn}` : "-"} {cf.asOrganization ? `(${cf.asOrganization})` : ""}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Location / IP
              </span>
              <span className="mt-1 block break-anywhere font-mono text-xs font-semibold text-slate-900">
                {[cf.country, cf.city].filter(Boolean).join(" / ") || "-"} ·{" "}
                {headers["cf-connecting-ip"] || "-"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Inspector Card with Modern Accessible Tabs */}
      <Card>
        <div className="px-5 pt-2">
          <div className="tab-list" role="tablist" aria-label="边缘信息分类">
            <button
              type="button"
              role="tab"
              id="tab-shield"
              aria-selected={activeTab === "shield"}
              className="tab-btn inline-flex items-center gap-1.5"
              onClick={() => setActiveTab("shield")}
            >
              <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
              盾票据 &amp; Cookies ({Object.keys(cookies).length})
            </button>
            <button
              type="button"
              role="tab"
              id="tab-headers"
              aria-selected={activeTab === "headers"}
              className="tab-btn inline-flex items-center gap-1.5"
              onClick={() => setActiveTab("headers")}
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              请求头 ({Object.keys(headers).length})
            </button>
            <button
              type="button"
              role="tab"
              id="tab-cf"
              aria-selected={activeTab === "cf"}
              className="tab-btn inline-flex items-center gap-1.5"
              onClick={() => setActiveTab("cf")}
            >
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              完整 request.cf ({Object.keys(cf).length})
            </button>
            <button
              type="button"
              role="tab"
              id="tab-api"
              aria-selected={activeTab === "api"}
              className="tab-btn inline-flex items-center gap-1.5"
              onClick={() => setActiveTab("api")}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              接口联调 (/api/data)
            </button>
          </div>
        </div>

        <CardContent>
          {activeTab === "shield" && (
            <div role="tabpanel" aria-labelledby="tab-shield" className="min-w-0-safe flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-xs text-slate-500">
                  所有服务端收到的 Cookie（自动折行，不会撑破布局）：
                </p>
                <Button variant="secondary" onClick={handleCheckDocCookie}>
                  检查前端 document.cookie（验证 HttpOnly）
                </Button>
              </div>
              {docCookieOutput && <CodeBlock code={docCookieOutput} maxHeight="10rem" copyLabel="复制结果" />}
              <KeyValueTable
                entries={Object.entries(cookies)}
                emptyText="当前请求未携带任何 Cookie"
              />
            </div>
          )}

          {activeTab === "headers" && (
            <div role="tabpanel" aria-labelledby="tab-headers" className="min-w-0-safe flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="search"
                  value={headerQuery}
                  onChange={(e) => setHeaderQuery(e.target.value)}
                  placeholder="筛选请求头（如 cf-、sec-ch、user-agent）..."
                  className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />
                <CopyButton
                  text={JSON.stringify(headers, null, 2)}
                  label="复制全部 Headers JSON"
                  ariaLabel="复制全部请求头"
                />
              </div>
              <KeyValueTable
                entries={filteredHeaders}
                emptyText="没有匹配的请求头"
              />
            </div>
          )}

          {activeTab === "cf" && (
            <div role="tabpanel" aria-labelledby="tab-cf" className="min-w-0-safe flex flex-col gap-5">
              <div>
                <h3 className="mb-2.5 mt-0 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  核心指纹速览（TLS / HTTP2 / 网络）
                </h3>
                <KeyValueTable entries={fingerprintEntries} emptyText="等待采集..." />
              </div>
              <div>
                <h3 className="mb-2.5 mt-0 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  原始 request.cf 完整 JSON
                </h3>
                <CodeBlock code={JSON.stringify(cf, null, 2)} maxHeight="28rem" copyLabel="复制 request.cf" />
              </div>
            </div>
          )}

          {activeTab === "api" && (
            <div role="tabpanel" aria-labelledby="tab-api" className="min-w-0-safe flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                <code className="min-w-0-safe break-anywhere font-mono text-xs text-slate-700">
                  {curlCmd}
                </code>
                <CopyButton text={curlCmd} label="复制 curl" ariaLabel="复制 curl 测试命令" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleFetchProtectedApi} disabled={apiLoading}>
                  {apiLoading ? "请求中..." : "浏览器 Fetch /api/data"}
                </Button>
                <span className="text-xs text-slate-500">
                  浏览器请求自动复用 cf_clearance；终端直接 curl 会收到 403 5s 盾拦截。
                </span>
              </div>
              {apiResp && <CodeBlock code={apiResp} maxHeight="26rem" copyLabel="复制响应" />}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
