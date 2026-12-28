import { useEffect, useState } from "react";
import { ArrowRight, Fingerprint, FlaskConical, LayoutGrid, Shield } from "lucide-react";
import { LABS, type LabDefinition } from "./labs/registry";
import { Badge, Button, Card, CardContent } from "./components/ui/primitives";

function normalizePath(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "");
  return clean === "" ? "/" : clean;
}

export function App() {
  const [path, setPath] = useState<string>(() => normalizePath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setPath(normalizePath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: string) => {
    const next = normalizePath(to);
    if (next === path) return;
    window.history.pushState({}, "", next);
    setPath(next);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const isLobby = path === "/labs";
  const activeLab: LabDefinition =
    LABS.find((l) => l.path === path && l.status === "live") ?? LABS[0];
  const ActiveComponent = activeLab.component;

  return (
    <div className="min-w-0-safe flex min-h-dvh flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="flex cursor-pointer items-center gap-2.5 border-0 bg-transparent p-0 text-left"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-xs">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-slate-900">RevLab 靶场</span>
              <span className="block font-mono text-[11px] text-slate-500">revlab2026.shop</span>
            </span>
          </button>

          <nav aria-label="靶场导航" className="flex flex-wrap items-center gap-1.5">
            <Button
              variant={!isLobby && activeLab.id === "cf-5s" ? "primary" : "ghost"}
              onClick={() => navigate("/labs/cf-5s")}
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              01 · 5s 盾
            </Button>
            <Button
              variant={!isLobby && activeLab.id === "cf-telemetry" ? "primary" : "ghost"}
              onClick={() => navigate("/labs/cf-telemetry")}
            >
              <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
              02 · CF 采集
            </Button>
            <Button
              variant={isLobby ? "primary" : "ghost"}
              onClick={() => navigate("/labs")}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              全部靶场 ({LABS.length})
            </Button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">
        {isLobby ? (
          <div className="flex flex-col gap-5">
            <div>
              <h1 className="m-0 text-xl font-semibold text-slate-900">逆向分析教学靶场大厅</h1>
              <p className="mt-1 text-xs text-slate-500">
                模块化可扩展架构：本地修改代码后{" "}
                <code className="rounded bg-sky-50 px-1 py-0.5 font-mono text-sky-700">
                  git push
                </code>{" "}
                自动同步上线到 Cloudflare Workers。
              </p>
            </div>
            <div className="lab-grid">
              {LABS.map((lab) => (
                <Card key={lab.id} className="flex flex-col">
                  <CardContent className="flex flex-1 flex-col gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant={lab.status === "live" ? "success" : "muted"}>
                        {lab.code} · {lab.status === "live" ? "已上线" : "预留扩展"}
                      </Badge>
                      <span className="text-[11px] font-medium text-slate-400">
                        {lab.category}
                      </span>
                    </div>
                    <div>
                      <h2 className="m-0 text-base font-semibold text-slate-900">{lab.title}</h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                        {lab.subtitle}
                      </p>
                    </div>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                      {lab.tags.map((t) => (
                        <Badge key={t} variant="default">
                          {t}
                        </Badge>
                      ))}
                    </div>
                    <div className="pt-2">
                      {lab.status === "live" ? (
                        <Button className="w-full" onClick={() => navigate(lab.path)}>
                          进入靶场
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      ) : (
                        <Button className="w-full" variant="secondary" disabled>
                          待添加（在 src/labs/ 扩展）
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        ) : (
          ActiveComponent && <ActiveComponent />
        )}
      </main>
    </div>
  );
}
