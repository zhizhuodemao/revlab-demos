import React, { useRef, useState } from "react";
import { Check, Copy, AlertCircle } from "lucide-react";
import { cn } from "../../lib/cn";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "min-w-0-safe rounded-xl border border-slate-800/90 bg-slate-900/75 shadow-sm",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "min-w-0-safe flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3.5",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardContent({
  className,
  children,
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-w-0-safe p-5", className)}>{children}</div>;
}

type BadgeVariant = "default" | "success" | "warning" | "info" | "muted";

const badgeStyles: Record<BadgeVariant, string> = {
  default: "bg-slate-800 text-slate-200 border-slate-700",
  success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  info: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  muted: "bg-slate-800/60 text-slate-400 border-slate-700/60",
};

export function Badge({
  variant = "default",
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        badgeStyles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
}) {
  const styles = {
    primary:
      "bg-sky-500 text-slate-950 hover:bg-sky-400 border border-sky-400/50 font-semibold",
    secondary:
      "bg-slate-800 text-slate-100 hover:bg-slate-700 border border-slate-700 font-medium",
    ghost:
      "bg-transparent text-slate-300 hover:bg-slate-800/80 hover:text-white border border-transparent",
  };
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs transition-colors disabled:opacity-50",
        styles[variant],
        className
      )}
      {...props}
    />
  );
}

export function CopyButton({
  text,
  label = "复制",
  ariaLabel = "复制内容",
  className,
}: {
  text: string;
  label?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<number | null>(null);

  const handleCopy = async () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    timerRef.current = window.setTimeout(() => setStatus("idle"), 1800);
  };

  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={ariaLabel}
        className="inline-flex min-h-7 min-w-7 cursor-pointer items-center gap-1.5 rounded-md border border-slate-700/80 bg-slate-800/90 px-2.5 py-1 text-xs text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-700"
      >
        {status === "copied" ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        ) : status === "failed" ? (
          <AlertCircle className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
        ) : (
          <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        )}
        <span>{status === "copied" ? "已复制" : status === "failed" ? "复制失败" : label}</span>
      </button>
      <span className="sr-only" role="status">
        {status === "copied" ? "Copied" : status === "failed" ? "Copy failed" : ""}
      </span>
    </span>
  );
}

export function CodeBlock({
  code,
  maxHeight = "26rem",
  copyLabel = "复制 JSON",
}: {
  code: string;
  maxHeight?: string;
  copyLabel?: string;
}) {
  return (
    <div className="min-w-0-safe relative overflow-hidden rounded-lg border border-slate-800 bg-[#070b12]">
      <div className="flex items-center justify-end border-b border-slate-800/80 bg-slate-900/60 px-3 py-1.5">
        <CopyButton text={code} label={copyLabel} ariaLabel={copyLabel} />
      </div>
      <pre
        tabIndex={0}
        style={{ maxBlockSize: maxHeight }}
        className="scroll-region m-0 p-4 font-mono text-xs leading-relaxed text-slate-200"
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function KeyValueTable({
  entries,
  emptyText = "暂无数据",
}: {
  entries: Array<[string, string]>;
  emptyText?: string;
}) {
  if (entries.length === 0) {
    return <p className="py-4 text-center text-xs text-slate-500">{emptyText}</p>;
  }
  return (
    <div className="min-w-0-safe divide-y divide-slate-800/80 overflow-hidden rounded-lg border border-slate-800/90 bg-[#070b12]">
      {entries.map(([k, v]) => (
        <div
          key={k}
          className="min-w-0-safe grid grid-cols-1 gap-1.5 px-3.5 py-2.5 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-start sm:gap-3"
        >
          <span className="min-w-0-safe break-anywhere font-mono text-xs font-medium text-sky-300">
            {k}
          </span>
          <span className="min-w-0-safe break-anywhere font-mono text-xs text-slate-200">
            {v}
          </span>
          <div className="justify-self-start sm:justify-self-end">
            <CopyButton text={v} label="复制" ariaLabel={`复制 ${k}`} />
          </div>
        </div>
      ))}
    </div>
  );
}
