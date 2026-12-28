import type { CategoryMeta } from "../core/types";

export const CF_CATEGORIES: CategoryMeta[] = [
  {
    id: "device-locale",
    label: "设备 · 存储 · 时区 · 本地化",
    shortLabel: "设备与本地化",
    description: "Worker 跨线程硬件一致性、NetworkInfo、UA-CH、物理键盘、OPFS 无痕检测、历史 IANA 时区与 Intl/HTML5 表单文案（7 项）",
  },
  {
    id: "browser-timing",
    label: "引擎 · AI · WASM · 时钟与自动化",
    shortLabel: "时钟与自动化",
    description: "RangeError 引擎长度、Chrome 内置 AI、WASM 微基准、Worker 时钟步进、Performance 条目、权限/电池、Emoji 色度与扩展痕迹（12 项）",
  },
  {
    id: "network-tokens",
    label: "服务端回执 · PAT · CA · WebSocket",
    shortLabel: "网络与回执",
    description: "跨子域 CORS 回执、PAT 401 质询、动态图解码 + Server-Timing、双端点并发探测与同源 WebSocket 串行 RTT（5 项）",
  },
  {
    id: "engine-antitamper",
    label: "浮点精度 · 错误栈 · 反调试矩阵",
    shortLabel: "引擎与反调试",
    description: "90 项双端 console/getter 反调试矩阵、184 项 IEEE-754 数学+Polyfill 精度及 NaN 位模式、V8 错误栈格式（3 项）",
  },
  {
    id: "style-audio-fonts",
    label: "样式哈希 · 音频 · SVG · 64 系统字体",
    shortLabel: "字体与音频",
    description: "空白 iframe 样式摘要、OfflineAudioContext 双遍与常量扰动、离屏 SVG 几何哈希、64 字体/14 系统色/TextMetrics（4 项）",
  },
  {
    id: "dom-layout",
    label: "全局原型 · DOM 骨架 · 样式表 · 盒模型",
    shortLabel: "DOM 与布局",
    description: "隔离 iframe 5 作用域属性分桶、DOM 压缩骨架与 WebMCP、styleSheets 摘要、10 组亚像素 DOMRect 与 LCA/DOM 规范（5 项）",
  },
  {
    id: "graphics-media",
    label: "Canvas · WebGL 1/2 · WebGPU · WebRTC",
    shortLabel: "图形与媒体",
    description: "Canvas 2D / OffscreenCanvas、WebGL 1&2 限值与 53 内部像素格式、WebGPU 38 限值、WebRTC ICE/SDP 与编解码能力（2 项）",
  },
  {
    id: "runtime-matrices",
    label: "堆内存策略 · 186 API 矩阵 · 140 行为矩阵",
    shortLabel: "运行时矩阵",
    description: "performance.memory 29 进制采样与 TrustedTypes、130 方法+56 Getter 描述符及微秒耗时、140 项 JS/HTML 行为与 WebAuthn（3 项）",
  },
  {
    id: "interaction-envelope",
    label: "交互点击证明 (#40) · 外层外壳蜜罐",
    shortLabel: "交互与外壳",
    description: "Closed Shadow DOM 透明复选框 69 键快照、多 Worker 100ms SHA-256 PoW、4 位 Widget 审计与外层 4 项蜜罐/事件计数（2 项）",
  },
];
