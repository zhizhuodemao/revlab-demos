# RevLab Demos

逆向分析教学靶场（托管于 Cloudflare Workers Static Assets，绑定 `https://revlab2026.shop`）。

## 目录结构

- `worker/index.ts`：Cloudflare Worker 统一 API 路由与静态资源托管
- `worker/routes/cf-5s.ts`：靶场 1（Cloudflare 5s 盾）接口：`/api/cf-5s/inspect`、`/api/data`
- `src/components/ui/`：复用现代暗色 UI 组件（Card、Badge、Button、CopyButton、CodeBlock、KeyValueTable）
- `src/labs/registry.ts`：靶场注册表（新增靶场只需在 `src/labs/` 加目录并注册一项）
- `src/labs/cf-5s/Cf5sLab.tsx`：靶场 1 前端观测台

## 本地开发与自动同步

```bash
npm install
npm run dev      # 本地预览前端
npm run build    # TypeScript 校验 + Vite 打包
git push         # 推送至 GitHub 后由 Cloudflare 自动构建部署
```
