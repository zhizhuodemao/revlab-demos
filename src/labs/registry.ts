import type React from "react";
import { Cf5sLab } from "./cf-5s/Cf5sLab";
import { CfTelemetryLab } from "./cf-telemetry/CfTelemetryLab";

export interface LabDefinition {
  id: string;
  path: string;
  code: string;
  title: string;
  subtitle: string;
  category: string;
  status: "live" | "planned";
  tags: string[];
  component?: React.ComponentType;
}

/**
 * Central lab registry.
 * Adding a new teaching lab:
 * 1. Create `src/labs/<id>/<Name>Lab.tsx`
 * 2. Optional API route in `worker/routes/<id>.ts` and mount in `worker/index.ts`
 * 3. Add one entry below and `git push` — Cloudflare auto-deploys.
 */
export const LABS: LabDefinition[] = [
  {
    id: "cf-5s",
    path: "/labs/cf-5s",
    code: "LAB-01",
    title: "Cloudflare 5s 盾与边缘指纹",
    subtitle: "真实 Under Attack Mode 拦截、HttpOnly cf_clearance 验证、完整 request.headers 与 request.cf 指纹观测",
    category: "反爬与边缘风控",
    status: "live",
    tags: ["Under Attack Mode", "cf_clearance", "TLS / H2 指纹", "/api/data"],
    component: Cf5sLab,
  },
  {
    id: "cf-telemetry",
    path: "/labs/cf-telemetry",
    code: "LAB-02",
    title: "CF 浏览器指纹采集分类复现",
    subtitle: "模块化高内聚复现 CF 全量 43 项浏览器采集器（9 大类，独立 cf 标签）：含 186 API 矩阵、184 浮点精度、64 字体、WebGPU/WebRTC、WebSocket RTT 与 Closed Shadow DOM #40 点击证明",
    category: "浏览器指纹与采集",
    status: "live",
    tags: ["CF", "43 采集项", "9 分类模块", "Closed Shadow DOM", "WebSocket RTT"],
    component: CfTelemetryLab,
  },
  {
    id: "js-sign",
    path: "/labs/js-sign",
    code: "LAB-03",
    title: "前端签名与加密接口",
    subtitle: "预留扩展：动态参数签名、时间戳防重放、Webpack/AST 混淆与补环境教学",
    category: "JS 逆向",
    status: "planned",
    tags: ["签名算法", "AST 混淆", "补环境"],
  },
  {
    id: "wasm-crack",
    path: "/labs/wasm-crack",
    code: "LAB-04",
    title: "WebAssembly 逆向靶场",
    subtitle: "预留扩展：WASM 核心校验函数定位、内存读写追踪与算法还原",
    category: "WASM / Native",
    status: "planned",
    tags: ["WebAssembly", "WAT / 反编译"],
  },
];
