# RevLab Demos — 逆向分析教学靶场

面向逆向分析与反爬教学的模块化靶场平台，基于 **Cloudflare Workers Static Assets + Vite + React + Tailwind CSS v4** 构建，科技浅色风格，本地推送至 GitHub `main` 分支后自动构建上线。

## 线上地址

| 用途 | 地址 | 说明 |
| --- | --- | --- |
| **主靶场（有 5s 盾）** | `https://revlab2026.shop/` | 开启 Cloudflare Under Attack Mode，自动展示当前靶场 |
| **靶场大厅** | `https://revlab2026.shop/labs` | 所有已上线与预留靶场入口 |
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
│       └── cf-5s.ts            # LAB-01 后端接口（/api/cf-5s/inspect、/api/data）
├── src/
│   ├── components/ui/          # 可复用现代组件（Card/Badge/Button/CopyButton/CodeBlock/KeyValueTable）
│   ├── labs/
│   │   ├── registry.ts         # 靶场注册表（新增靶场核心入口）
│   │   └── cf-5s/Cf5sLab.tsx   # LAB-01 前端页面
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

## 本地开发与校验

```bash
npm install        # 安装依赖
npm run dev        # 本地前端预览（http://localhost:5173）
npm run check      # 一键全量校验：TS 类型检查 + Vite 打包 + 配置/注册表/Worker API 自动化测试
```

### `npm run check` 会检查什么

1. **TypeScript 严格类型校验**（`tsc --noEmit`）
2. **Vite 生产构建**（确认 `dist/index.html` 与 JS/CSS 产物完整）
3. **`wrangler.jsonc` 关键配置防误改**（确认 `revlab2026.shop` 绑定与 `run_worker_first: ["/api/*"]` 存在）
4. **靶场注册表校验**（`id`、`path` 唯一性）
5. **Worker 接口实测**（模拟请求验证 `/api/health`、带超长 300 字符 `cf_clearance` Cookie 的 `/api/cf-5s/inspect`、`/api/data` 与静态资源回退）

每次推送到 GitHub `main` 分支时，**GitHub Actions** 会自动跑一遍 `npm run check`，同时 **Cloudflare Workers Builds** 会自动构建并部署到 `https://revlab2026.shop/`（约 30 秒生效）。

## Cloudflare 5s 盾调整位置

登录 Cloudflare 控制台 → 选择域名 **`revlab2026.shop`**：
- **总开关**：Overview 右侧 **Under Attack Mode**（开启 = 全站 5s 盾）。
- **分路径规则**：Security → Security rules（Free 套餐免费 5 条，可按路径配 JS Challenge / Managed Challenge / Interactive Challenge / Block）。
- **票据有效期**：Security → Settings → **Challenge Passage**（默认 30 分钟，讲课演示可调至 5 分钟，或直接清浏览器 Cookie 随时重新触发）。
