import { useEffect, useRef, useState } from "react";
import { CheckCircle2, MousePointerClick, ShieldAlert, Loader2 } from "lucide-react";
import {
  capture69KeyClickSnapshot,
  runMultiWorkerPow,
  runWidgetIntegrityAudit,
  type InteractiveClickRecord,
} from "../../telemetry/cf/probes/interaction-envelope";
import { Badge, Button, Card, CardContent } from "../../components/ui/primitives";

interface InteractiveCheckboxPanelProps {
  sessionId: string;
  onComplete: (record: InteractiveClickRecord) => void;
  lastRecord: InteractiveClickRecord | null;
}

export function InteractiveCheckboxPanel({
  sessionId,
  onComplete,
  lastRecord,
}: InteractiveCheckboxPanelProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const triggerProgrammaticRef = useRef<(() => void) | null>(null);
  const [phase, setPhase] = useState<"ready" | "pow" | "done">("ready");
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    // Mount a real Closed Shadow DOM reproducing Turnstile #40 widget architecture:
    // document.body/host.shadowRoot === null, 130x24 opacity:0 checkbox hit layer,
    // delayed .click() override hook, 69-key PointerEvent capture + 100ms PoW.
    const container = document.createElement("div");
    container.style.cssText = "width:300px;height:65px;position:relative;";
    host.innerHTML = "";
    host.appendChild(container);

    const renderedAt = Date.now();
    const shadow = container.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .box {
        box-sizing: border-box;
        width: 300px;
        height: 65px;
        border: 1px solid #cbd5e1;
        border-radius: 10px;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 14px;
        font-family: -apple-system, BlinkMacSystemFont, sans-serif;
        position: relative;
        box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
      }
      .left {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .visual-check {
        width: 22px;
        height: 22px;
        border-radius: 5px;
        border: 2px solid #94a3b8;
        background: #f8fafc;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 13px;
        color: #059669;
        transition: border-color 0.15s ease, background-color 0.15s ease;
      }
      .visual-check.checked {
        border-color: #059669;
        background: #ecfdf5;
      }
      .label {
        font-size: 13px;
        font-weight: 500;
        color: #0f172a;
      }
      .brand {
        font-size: 10px;
        font-family: ui-monospace, SFMono-Regular, monospace;
        color: #64748b;
        text-align: right;
      }
      /* Exact 130x24 opacity:0 transparent checkbox hit layer matching #40[12] */
      input[type="checkbox"] {
        position: absolute;
        left: 9px;
        top: 20.5px;
        width: 130px;
        height: 24px;
        margin: 0;
        padding: 0;
        display: block;
        opacity: 0;
        pointer-events: auto;
        cursor: pointer;
      }
    `;

    const box = document.createElement("div");
    box.className = "box";
    box.innerHTML = `
      <div class="left">
        <span class="visual-check" aria-hidden="true"></span>
        <span class="label">确认您是真人（#40 演示）</span>
      </div>
      <div class="brand">Closed Shadow<br/>130×24 · α=0</div>
    `;

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-label", "确认您是真人（#40 Closed Shadow DOM 演示复选框）");
    box.appendChild(checkbox);
    shadow.append(style, box);

    const visualCheck = box.querySelector(".visual-check") as HTMLSpanElement;

    // Install fn_2353 delayed .click() anti-automation trap
    let programmaticFlag = false;
    const origClick = HTMLElement.prototype.click;
    Object.defineProperty(checkbox, "click", {
      configurable: true,
      value() {
        programmaticFlag = true;
        // Shortened demo delay (150~450ms) simulating CF's 0~2000ms delayed forward
        const delay = 150 + Math.floor(Math.random() * 300);
        window.setTimeout(() => {
          origClick.call(checkbox);
        }, delay);
      },
    });
    triggerProgrammaticRef.current = () => {
      checkbox.click();
    };

    const hookedAt = Date.now();

    checkbox.addEventListener("click", async (ev) => {
      const clickSnapshot69 = capture69KeyClickSnapshot(ev, checkbox);
      const clickStack = new Error().stack || "";

      // #40[14] console.debug(err) stack getter probe
      let consoleDebugStackTriggered = false;
      const errProbe = new Error();
      Object.defineProperty(errProbe, "stack", {
        get() {
          consoleDebugStackTriggered = true;
          return "";
        },
        configurable: false,
        enumerable: false,
      });
      console.debug(errProbe);

      const isProgrammatic = programmaticFlag;
      programmaticFlag = false;

      visualCheck.classList.add("checked");
      visualCheck.textContent = "✓";
      setPhase("pow");

      // Match CF 250ms post-click delay before PoW + Widget audit
      await new Promise((r) => window.setTimeout(r, 250));
      const powStartedAt = Date.now();
      const widgetAudit = runWidgetIntegrityAudit();
      const pow = await runMultiWorkerPow(sessionId, 100);
      const finishedAt = Date.now();

      setPhase("done");
      onCompleteRef.current({
        renderedAt,
        hookedAt,
        powStartedAt,
        finishedAt,
        programmaticClickDetected: isProgrammatic,
        consoleDebugStackTriggered,
        clickSnapshot69,
        clickStack,
        widgetAudit,
        pow,
      });
    });

    return () => {
      triggerProgrammaticRef.current = null;
      host.innerHTML = "";
    };
  }, [sessionId]);

  return (
    <Card className="border-sky-200/90 bg-gradient-to-br from-white to-sky-50/40">
      <CardContent className="flex flex-col gap-3.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0-safe flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info" className="font-mono font-bold">
                CF
              </Badge>
              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                #40
              </span>
              <span className="text-sm font-semibold text-slate-900">
                Closed Shadow DOM 交互点击演示区（130×24 透明复选框）
              </span>
            </div>
            <p className="m-0 text-xs leading-relaxed text-slate-500">
              原样挂载 <code className="rounded bg-sky-100/70 px-1 font-mono text-sky-800">attachShadow({`{ mode: "closed" }`})</code> +{" "}
              <code className="rounded bg-sky-100/70 px-1 font-mono text-sky-800">opacity: 0</code> 命中层与{" "}
              <code className="rounded bg-sky-100/70 px-1 font-mono text-sky-800">.click()</code> 延时钩子。人工点击可采齐全部 69 键 PointerEvent 快照并跑 100 ms 多线程 SHA-256 PoW。
            </p>
          </div>
          <Button
            variant="secondary"
            disabled={phase === "pow"}
            onClick={() => triggerProgrammaticRef.current?.()}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            模拟脚本 .click()（触发反自动化钩子）
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div ref={hostRef} className="shrink-0" />
          <div className="min-w-0-safe flex flex-1 flex-col gap-1.5 text-xs">
            {phase === "pow" && (
              <div className="inline-flex items-center gap-1.5 font-medium text-sky-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                正在执行 100 ms 多 Worker SHA-256 PoW 与 Widget 审计...
              </div>
            )}
            {lastRecord ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    lastRecord.clickSnapshot69.isTrusted === "true" &&
                    !lastRecord.programmaticClickDetected
                      ? "success"
                      : "warning"
                  }
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  isTrusted={lastRecord.clickSnapshot69.isTrusted} · .clickHook=
                  {String(lastRecord.programmaticClickDetected)}
                </Badge>
                <Badge variant="default" className="font-mono">
                  {Object.keys(lastRecord.clickSnapshot69).length} 键 · pointerType=
                  {lastRecord.clickSnapshot69.pointerType || '""'}
                </Badge>
                <Badge variant="info" className="font-mono">
                  PoW {lastRecord.pow.totalIterations} H / {lastRecord.pow.workerPoolSize}W (
                  {lastRecord.pow.bestLeadingZeroBits} zero-bits · {lastRecord.pow.elapsedMs} ms)
                </Badge>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-slate-500">
                <MousePointerClick className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                点击左侧复选框触发真实采集，结果将同步写入下方「交互与外壳」→ #40 卡片。
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
