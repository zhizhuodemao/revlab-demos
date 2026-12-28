import { useState } from "react";
import { Play, Loader2, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import type {
  CategoryMeta,
  FidelityLevel,
  ProbeDefinition,
  ProbeRunResult,
} from "../../telemetry";
import { Badge, Button, CodeBlock } from "../../components/ui/primitives";

const FIDELITY_META: Record<
  FidelityLevel,
  { label: string; variant: "success" | "info" | "warning" }
> = {
  exact: { label: "1:1 原样", variant: "success" },
  "worker-equiv": { label: "Worker 等效", variant: "info" },
  "protocol-sim": { label: "协议模拟", variant: "warning" },
};

interface ProbeCardProps {
  probe: ProbeDefinition;
  categoryMeta?: CategoryMeta;
  result?: ProbeRunResult;
  running: boolean;
  onRun: (probe: ProbeDefinition) => void;
}

export function ProbeCard({
  probe,
  categoryMeta,
  result,
  running,
  onRun,
}: ProbeCardProps) {
  const [viewMode, setViewMode] = useState<"semantic" | "wire">("semantic");
  const fidelity = FIDELITY_META[probe.fidelity];
  const status = running ? "running" : result?.status ?? "idle";
  const hasWire = Boolean(result?.wireData);

  return (
    <details className="probe-details min-w-0-safe overflow-hidden rounded-xl border border-slate-200/90 bg-white/95 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
      <summary className="probe-summary flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-left select-none hover:bg-slate-50/70">
        <div className="min-w-0-safe flex flex-1 flex-wrap items-center gap-2">
          <span className="probe-chevron text-slate-400" aria-hidden="true" />
          <Badge variant="info" className="font-mono font-bold uppercase">
            {probe.vendor}
          </Badge>
          <span className="rounded-md border border-slate-200 bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
            {probe.code}
          </span>
          <span className="min-w-0-safe break-anywhere text-xs font-semibold text-slate-900 sm:text-sm">
            {probe.title}
          </span>
          {categoryMeta && (
            <Badge variant="muted" className="text-[11px]">
              {categoryMeta.shortLabel}
            </Badge>
          )}
          <Badge variant={fidelity.variant} className="text-[11px]">
            {fidelity.label}
          </Badge>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
            {probe.mode}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === "running" && (
            <Badge variant="info" className="text-[11px]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              采集中
            </Badge>
          )}
          {status === "ok" && result && (
            <Badge variant="success" className="font-mono text-[11px]">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {result.durationMs} ms
            </Badge>
          )}
          {(status === "error" || status === "timeout") && result && (
            <Badge variant="warning" className="font-mono text-[11px]">
              {status === "timeout" ? (
                <Clock className="h-3 w-3" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              )}
              {status === "timeout" ? "TIMEOUT" : "ERROR"}
            </Badge>
          )}

          <Button
            variant="secondary"
            disabled={running}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onRun(probe);
            }}
            aria-label={`运行探针 ${probe.vendor}:${probe.code}`}
          >
            <Play className="h-3 w-3" aria-hidden="true" />
            运行
          </Button>
        </div>
      </summary>

      <div className="probe-body border-t border-slate-200/80 bg-slate-50/45 px-4 py-3.5">
        <div className="min-w-0-safe flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <p className="m-0 leading-relaxed">{probe.summary}</p>
            <span className="shrink-0 font-mono text-[11px] text-slate-400">
              {probe.sourceRef}
            </span>
          </div>

          {probe.fidelityNote && (
            <div className="rounded-lg border border-sky-200/80 bg-sky-50/60 px-3 py-2 text-[11px] leading-relaxed text-sky-900">
              <strong className="font-semibold">复现说明：</strong>
              {probe.fidelityNote}
            </div>
          )}

          {result ? (
            <div className="min-w-0-safe flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs">
                <span className="min-w-0-safe break-anywhere font-mono text-slate-700">
                  <strong className="text-slate-900">摘要：</strong>
                  {result.preview}
                </span>
                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  {result.probeId} · {result.durationMs} ms
                </span>
              </div>
              {result.error ? (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 font-mono text-xs text-rose-700">
                  {result.error}
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {hasWire && (
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setViewMode("semantic")}
                          className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors ${
                            viewMode === "semantic"
                              ? "bg-slate-900 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          可读视图
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("wire")}
                          className={`cursor-pointer rounded-md px-2.5 py-1 font-mono font-medium transition-colors ${
                            viewMode === "wire"
                              ? "bg-sky-600 text-white"
                              : "text-slate-600 hover:text-slate-900"
                          }`}
                        >
                          CF Wire (tag={result.wireTag ?? probe.wireTag})
                        </button>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400">
                        {viewMode === "wire"
                          ? "与抓包 req-10/11/12 同构数字槽位"
                          : "教学可读语义视图"}
                      </span>
                    </div>
                  )}
                  <CodeBlock
                    code={JSON.stringify(
                      viewMode === "wire" && hasWire ? result.wireData : result.data,
                      null,
                      2
                    )}
                    maxHeight="22rem"
                    copyLabel={`复制 ${probe.code} ${viewMode === "wire" ? "Wire" : "JSON"}`}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="m-0 rounded-lg border border-dashed border-slate-200 bg-white/80 py-3 text-center text-xs text-slate-400">
              尚未运行 — 点击右侧「运行」按钮或顶部「一键全量采集」查看实时结果
            </p>
          )}
        </div>
      </div>
    </details>
  );
}
