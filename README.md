# RevLab Demos — 逆向分析教学靶场

面向逆向分析与反爬教学的模块化靶场平台，基于 **Cloudflare Workers Static Assets + Vite + React + Tailwind CSS v4** 构建，科技浅色风格，GitHub Actions 自动校验 + 本地 `npm run deploy`（Wrangler OAuth 手动授权）一键发布上线。

## 线上地址

| 用途 | 地址 | 说明 |
| --- | --- | --- |
| **主靶场（有 5s 盾）** | `https://revlab2026.shop/` | 开启 Cloudflare Under Attack Mode，自动展示当前靶场 |
| **靶场大厅** | `https://revlab2026.shop/labs` | 所有已上线与预留靶场入口 |
| **CF 43 项采集复现实验室** | `https://revlab2026.shop/labs/cf-telemetry` | 43 项单探针模块化原样复现（含隔离 Turnstile 沙盒、Wire 打包与 `#40` 交互点击演示） |
| **受保护接口** | `https://revlab2026.shop/api/data` | 受 5s 盾保护，浏览器自动带 `cf_clearance`，`curl` 直连返回 `403` |
| **边缘观测接口** | `https://revlab2026.shop/api/cf-5s/inspect` | 返回服务端可见的全部 Cookies、请求头、完整 `request.cf` 及 4 项一致性 `verdict` 评判 |
| **无盾对照地址** | `https://revlab-5s-demo.vmbmvbv.workers.dev/api/data` | 不经过自定义域名 WAF，便于讲课时对比 `curl` vs 浏览器指纹与 `WARN / PASS` 评判 |

## 评判机制（Verdict）

不虚构伪分数，接口与页面直接给出 **4 项实测核验 + 3 档明确结论**：
- **PASS（4/4 通过）**：已携带 `cf_clearance` 且经由 `revlab2026.shop` 放行 + TLS 握手符合现代浏览器 + 具备 `sec-fetch-*` 与 `accept-language` + UA 与 Client Hints 一致。
- **WARN（特征异常）**：逐项标红具体缺失或矛盾点（如走无盾域名、ClientHello 偏短、只伪造 UA 未补 `sec-ch-ua`）。
- **BLOCK（边缘拦截）**：由 Cloudflare 5s 盾在边缘直接返回 `HTTP 403`，请求不会到达 Worker。

## 目录结构

```text
revlab-demos/
├── wrangler.jsonc              # Cloudflare Worker 配置（绑定 revlab2026.shop 与 /api/*）
├── worker/
│   ├── index.ts                # Worker 统一入口：分发 /api/* 并回退到前端 SPA 资源
│   └── routes/
│       ├── cf-5s.ts            # LAB-01 后端接口（/api/cf-5s/inspect、/api/data）
│       └── cf-telemetry.ts     # LAB-02 后端配合端点（/api/cf-telemetry/*：CORS/PAT/DI/CA/WebSocket）
├── src/
│   ├── components/ui/          # 可复用现代组件（Card/Badge/Button/CopyButton/CodeBlock/KeyValueTable）
│   ├── telemetry/              # 零框架依赖浏览器采集框架
│   │   ├── core/               # 三轨调度器（runner.ts）、共享 eval-Worker 与基础工具
│   │   └── cf/                 # CF 模块：probes/（43 份一探针一文件）、sandbox.ts、wire/ 线包适配器
│   ├── labs/
│   │   ├── registry.ts         # 靶场注册表（新增靶场核心入口）
│   │   ├── cf-5s/              # LAB-01 前端页面
│   │   └── cf-telemetry/       # LAB-02 前端页面（按 9 大类分组 + #40 Closed Shadow DOM 演示）
│   ├── App.tsx                 # 顶部导航与路由外壳
│   └── index.css               # 科技浅色主题 Token 与防溢出布局规则
├── scripts/
│   └── verify.mjs              # 自动化校验脚本（配置、产物、注册表、Worker API 单测）
└── .github/workflows/ci.yml    # GitHub Actions 自动校验
```

## 3 步新增一个靶场

1. **新建前端页面**：在 `src/labs/<lab-id>/` 下新建组件（直接复用 `src/components/ui/primitives.tsx`）。
2. **（可选）新建后端接口**：在 `worker/routes/<lab-id>.ts` 编写处理函数，并在 `worker/index.ts` 挂载 `/api/<lab-id>` 前缀。
3. **注册并发布**：在 `src/labs/registry.ts` 的 `LABS` 数组新增一项（将 `status` 设为 `"live"`），跑一次 `npm run check` 通过后 `git push` 即可自动上线。

## 本地开发、校验与发布

```bash
npm install        # 安装依赖
npm run dev        # 本地前端预览（http://localhost:5173）
npm run check      # 一键全量校验：TS 类型检查 + Vite 打包 + 配置/注册表/Worker/43 探针自动化测试
npm run deploy     # 校验通过后执行 wrangler deploy 发布到 revlab2026.shop
```

### 发布与授权说明
- **CI 校验**：每次推送到 GitHub `main` 分支时，GitHub Actions（`.github/workflows/ci.yml`）会自动运行 `npm run check`。
- **线上部署（本地手动 OAuth 授权）**：项目不在 GitHub Secrets 存放长效 Cloudflare API Token，统一通过本地执行 `npm run deploy` 发布。
  - 若本机尚未登录或 OAuth 凭证已过期，`wrangler` 会自动打开浏览器进入 Cloudflare 授权页，在浏览器中点击 **Allow** 即可继续完成部署（凭证会缓存于 `~/Library/Preferences/.wrangler/config/default.toml`）。
  - 可随时用 `npx wrangler whoami` 检查当前登录状态。

### `npm run check` 会检查什么

1. **TypeScript 严格类型校验**（`tsc --noEmit`）
2. **Vite 生产构建**（确认 `dist/index.html` 与 JS/CSS 产物完整）
3. **`wrangler.jsonc` 关键配置防误改**（确认 `revlab2026.shop` 绑定与 `run_worker_first: ["/api/*"]` 存在）
4. **靶场注册表校验**（`id`、`path` 唯一性）
5. **Worker 与 43 项 CF 探针实测**（验证 `/api/health`、`/api/cf-5s/inspect`、`/api/data`、43 项探针注册与 Wire Tag/槽位一致性，以及 WASM SIMD128 基准二进制合法性）

## Cloudflare 5s 盾调整位置

登录 Cloudflare 控制台 → 选择域名 **`revlab2026.shop`**：
- **总开关**：Overview 右侧 **Under Attack Mode**（开启 = 全站 5s 盾）。
- **分路径规则**：Security → Security rules（Free 套餐免费 5 条，可按路径配 JS Challenge / Managed Challenge / Interactive Challenge / Block）。
- **票据有效期**：Security → Settings → **Challenge Passage**（默认 30 分钟，讲课演示可调至 5 分钟，或直接清浏览器 Cookie 随时重新触发）。
