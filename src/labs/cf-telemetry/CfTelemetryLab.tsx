import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  RotateCcw,
  Download,
  Layers,
  Filter,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  TELEMETRY_VENDORS,
  buildCfWireBundle,
  getVendorModule,
  runProbe,
  runProbes,
  type FidelityLevel,
  type ProbeCategoryId,
  type ProbeDefinition,
  type ProbeExecutionContext,
  type ProbeRunResult,
  type VendorTag,
} from "../../telemetry";
import {
  ensureOuterHostMonitors,
  getOuterCapturedSelectors,
  type InteractiveClickRecord,
} from "../../telemetry/cf/probes";
import { Badge, Button, Card, CardContent } from "../../components/ui/primitives";
import { ProbeCard } from "./ProbeCard";
import { InteractiveCheckboxPanel } from "./InteractiveCheckboxPanel";

type CategoryFilter = "all" | ProbeCategoryId;
type FidelityFilter = "all" | FidelityLevel;

function createSessionId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
    b.toString(16).padStart(2, "0")
  ).join("");
}

export function CfTelemetryLab() {
  const [activeVendor, setActiveVendor] = useState<VendorTag>("cf");
  const vendorModule = useMemo(() => getVendorModule(activeVendor), [activeVendor]);

  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");
  const [fidelityFilter, setFidelityFilter] = useState<FidelityFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [sessionId] = useState<string>(() => createSessionId());
  const [results, setResults] = useState<Record<string, ProbeRunResult>>({});
  const [runningIds, setRunningIds] = useState<Set<string>>(() => new Set());
  const [batchRunning, setBatchRunning] = useState(false);
  const [interactiveRecord, setInteractiveRecord] = useState<InteractiveClickRecord | null>(null);

  // Passive outer metaEnvelope 7-event counters (matching CF host L13489-L13499)
  const countersRef = useRef<Record<string, number>>({
    keydown: 0,
    pointermove: 0,
    pointerover: 0,
    touchstart: 0,
    mousemove: 0,
    click: 0,
    wheel: 0,
    total: 0,
  });

  useEffect(() => {
    const events = [
      "keydown",
      "pointermove",
      "pointerover",
      "touchstart",
      "mousemove",
      "click",
      "wheel",
    ] as const;
    const handlers = events.map((evName) => {
      const fn = () => {
        countersRef.current[evName] = (countersRef.current[evName] || 0) + 1;
        countersRef.current.total = (countersRef.current.total || 0) + 1;
      };
      document.addEventListener(evName, fn, { passive: true });
      return [evName, fn] as const;
    });
    return () => {
      for (const [evName, fn] of handlers) {
        document.removeEventListener(evName, fn);
      }
    };
  }, []);

  const categoryMap = useMemo(
    () => new Map(vendorModule.categories.map((c) => [c.id, c])),
    [vendorModule]
  );

  useEffect(() => {
    ensureOuterHostMonitors(sessionId);
  }, [sessionId]);

  const buildContext = useCallback(
    (overrideInteractive?: InteractiveClickRecord | null): ProbeExecutionContext => ({
      apiBase: "/api/cf-telemetry",
      sessionId,
      interactivePayload: overrideInteractive ?? interactiveRecord ?? undefined,
      outerCounters: { ...countersRef.current },
      outerSelectors: getOuterCapturedSelectors(),
    }),
    [sessionId, interactiveRecord]
  );

  const handleRunSingle = useCallback(
    async (probe: ProbeDefinition) => {
      setRunningIds((prev) => new Set(prev).add(probe.id));
      try {
        const res = await runProbe(probe, buildContext());
        setResults((prev) => ({ ...prev, [probe.id]: res }));
      } finally {
        setRunningIds((prev) => {
          const next = new Set(prev);
          next.delete(probe.id);
          return next;
        });
      }
    },
    [buildContext]
  );

  const handleRunList = useCallback(
    async (probes: ProbeDefinition[]) => {
      if (batchRunning || probes.length === 0) return;
      setBatchRunning(true);
      try {
        await runProbes(
          probes,
          buildContext(),
          (p) => setRunningIds((prev) => new Set(prev).add(p.id)),
          (res) => {
            setResults((prev) => ({ ...prev, [res.probeId]: res }));
            setRunningIds((prev) => {
              const next = new Set(prev);
              next.delete(res.probeId);
              return next;
            });
          }
        );
      } finally {
        setBatchRunning(false);
        setRunningIds(new Set());
      }
    },
    [batchRunning, buildContext]
  );

  const handleInteractiveComplete = useCallback(
    async (record: InteractiveClickRecord) => {
      setInteractiveRecord(record);
      const probe40 = vendorModule.probes.find((p) => p.id === "cf:#40");
      if (!probe40) return;
      setRunningIds((prev) => new Set(prev).add(probe40.id));
      try {
        const res = await runProbe(probe40, buildContext(record));
        setResults((prev) => ({ ...prev, [probe40.id]: res }));
      } finally {
        setRunningIds((prev) => {
          const next = new Set(prev);
          next.delete(probe40.id);
          return next;
        });
      }
    },
    [vendorModule, buildContext]
  );

  const visibleProbes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vendorModule.probes.filter((p) => {
      if (activeCategory !== "all" && p.category !== activeCategory) return false;
      if (fidelityFilter !== "all" && p.fidelity !== fidelityFilter) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.vendor.toLowerCase().includes(q) ||
        p.sourceRef.toLowerCase().includes(q)
      );
    });
  }, [vendorModule, activeCategory, fidelityFilter, searchQuery]);

  const stats = useMemo(() => {
    const all = Object.values(results);
    const ok = all.filter((r) => r.status === "ok").length;
    const warn = all.filter((r) => r.status === "error" || r.status === "timeout").length;
    const totalMs = Math.round(all.reduce((s, r) => s + r.durationMs, 0));
    return { done: all.length, ok, warn, totalMs };
  }, [results]);

  const handleExportJson = () => {
    const payload = {
      vendor: vendorModule.vendor,
      sessionId,
      exportedAt: new Date().toISOString(),
      totalProbes: vendorModule.probes.length,
      collectedCount: Object.keys(results).length,
      results: vendorModule.probes.map((p) => ({
        id: p.id,
        code: p.code,
        vendor: p.vendor,
        category: p.category,
        title: p.title,
        fidelity: p.fidelity,
        result: results[p.id] ?? null,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `revlab-${vendorModule.vendor}-telemetry-${sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportWireJson = () => {
    const bundle = buildCfWireBundle(vendorModule.probes, results, sessionId);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `revlab-${vendorModule.vendor}-wire-${sessionId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Expose live Wire bundle getter for local same-browser parity verification
  useEffect(() => {
    const win = window as Window & {
      __revlabGetCfWireBundle?: () => ReturnType<typeof buildCfWireBundle>;
    };
    win.__revlabGetCfWireBundle = () =>
      buildCfWireBundle(vendorModule.probes, results, sessionId);
    return () => {
      delete win.__revlabGetCfWireBundle;
    };
  }, [vendorModule.probes, results, sessionId]);

  const activeCategoryMeta =
    activeCategory === "all" ? null : categoryMap.get(activeCategory) ?? null;

  return (
    <div className="min-w-0-safe flex flex-col gap-5">
      {/* Hero Summary Card */}
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="min-w-0-safe flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0-safe flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">LAB-02</Badge>
                {TELEMETRY_VENDORS.map((v) => (
                  <button
                    key={v.vendor}
                    type="button"
                    onClick={() => setActiveVendor(v.vendor)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold transition-colors ${
                      activeVendor === v.vendor
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                    }`}
                  >
                    TAG: {v.badge} ({v.probes.length})
                  </button>
                ))}
                <Badge variant="muted" className="font-mono text-[11px]">
                  session: {sessionId}
                </Badge>
              </div>
              <h1 className="m-0 text-xl font-semibold tracking-tight text-slate-900">
                浏览器指纹采集分类复现台 · {vendorModule.label}
              </h1>
              <p className="m-0 text-xs leading-relaxed text-slate-500">
                {vendorModule.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                onClick={() => handleRunList(vendorModule.probes)}
                disabled={batchRunning}
              >
                {batchRunning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {batchRunning
                  ? `采集中 (${stats.done}/${vendorModule.probes.length})`
                  : `一键全量采集 (${vendorModule.probes.length} 项)`}
              </Button>
              <Button
                variant="secondary"
                disabled={batchRunning || stats.done === 0}
                onClick={() => {
                  setResults({});
                  setInteractiveRecord(null);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                清空
              </Button>
              <Button
                variant="secondary"
                disabled={stats.done === 0}
                onClick={handleExportJson}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                导出 JSON
              </Button>
              <Button
                variant="secondary"
                disabled={stats.done === 0}
                onClick={handleExportWireJson}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                导出 CF Wire JSON
              </Button>
            </div>
          </div>

          {/* Stats bar */}
          <div className="stat-grid">
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                模块标签 / 总采集项
              </span>
              <span className="mt-1 block font-mono text-xs font-semibold text-slate-900">
                {vendorModule.badge} · {vendorModule.probes.length} 项 ({vendorModule.categories.length} 大类)
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                已采集 / 成功
              </span>
              <span className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {stats.ok} / {vendorModule.probes.length}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                异常 / 超时
              </span>
              <span
                className={`mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                  stats.warn > 0 ? "text-amber-700" : "text-slate-600"
                }`}
              >
                {stats.warn > 0 && <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />}
                {stats.warn}
              </span>
            </div>
            <div className="min-w-0-safe rounded-lg border border-slate-200/90 bg-slate-50/75 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider text-slate-500">
                累计采集耗时
              </span>
              <span className="mt-1 block font-mono text-xs font-semibold text-sky-700">
                {stats.totalMs} ms
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* #40 Closed Shadow DOM Interactive Widget */}
      <InteractiveCheckboxPanel
        sessionId={sessionId}
        onComplete={handleInteractiveComplete}
        lastRecord={interactiveRecord}
      />

      {/* Category Tabs & Modular Probe List */}
      <Card>
        <div className="px-5 pt-2">
          <div className="tab-list" role="tablist" aria-label="CF 采集探针分类">
            <button
              type="button"
              role="tab"
              id="cat-tab-all"
              aria-selected={activeCategory === "all"}
              className="tab-btn inline-flex items-center gap-1.5"
              onClick={(e) => {
                setActiveCategory("all");
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}
            >
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
              全部 ({vendorModule.probes.length})
            </button>
            {vendorModule.categories.map((cat) => {
              const count = vendorModule.probes.filter((p) => p.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  id={`cat-tab-${cat.id}`}
                  aria-selected={activeCategory === cat.id}
                  className="tab-btn inline-flex items-center gap-1.5"
                  onClick={(e) => {
                    setActiveCategory(cat.id);
                    e.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  }}
                >
                  {cat.shortLabel} ({count})
                </button>
              );
            })}
          </div>
        </div>

        <CardContent className="flex flex-col gap-4">
          {/* Category context + filter controls */}
          <div
            role="tabpanel"
            aria-labelledby={`cat-tab-${activeCategory}`}
            className="min-w-0-safe flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0-safe flex flex-1 flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="按编号或关键词筛选（如 #11、#21、M#22、WebGPU、OPFS）..."
                  className="w-full max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />
                <div className="inline-flex items-center gap-1 text-xs text-slate-500">
                  <Filter className="h-3.5 w-3.5" aria-hidden="true" />
                  {(
                    [
                      ["all", "全部层级"],
                      ["exact", "1:1 原样"],
                      ["worker-equiv", "Worker 等效"],
                      ["protocol-sim", "协议模拟"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setFidelityFilter(val)}
                      className={`cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                        fidelityFilter === val
                          ? "border-sky-300 bg-sky-50 text-sky-700"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                variant="secondary"
                disabled={batchRunning || visibleProbes.length === 0}
                onClick={() => handleRunList(visibleProbes)}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                运行当前列表 ({visibleProbes.length})
              </Button>
            </div>

            {activeCategoryMeta && (
              <div className="rounded-lg border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-xs text-slate-600">
                <strong className="font-semibold text-slate-900">
                  {activeCategoryMeta.label}：
                </strong>
                {activeCategoryMeta.description}
              </div>
            )}

            {/* Non-exclusive details accordion list */}
            <section
              aria-label="采集项明细列表"
              className="min-w-0-safe flex flex-col gap-2.5"
            >
              {visibleProbes.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  没有匹配的采集项，请调整筛选条件。
                </p>
              ) : (
                visibleProbes.map((probe) => (
                  <ProbeCard
                    key={probe.id}
                    probe={probe}
                    categoryMeta={categoryMap.get(probe.category)}
                    result={results[probe.id]}
                    running={runningIds.has(probe.id)}
                    onRun={handleRunSingle}
                  />
                ))
              )}
            </section>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
