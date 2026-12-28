import type { ProbeDefinition, VendorTelemetryModule } from "../core/types";
import { CF_CATEGORIES } from "./categories";
import { CF_DEVICE_LOCALE_PROBES } from "./probes/device-locale";
import { CF_BROWSER_TIMING_PROBES } from "./probes/browser-timing";
import { CF_NETWORK_TOKEN_PROBES } from "./probes/network-tokens";
import { CF_ENGINE_ANTITAMPER_PROBES } from "./probes/engine-antitamper";
import { CF_STYLE_AUDIO_FONT_PROBES } from "./probes/style-audio-fonts";
import { CF_DOM_LAYOUT_PROBES } from "./probes/dom-layout";
import { CF_GRAPHICS_MEDIA_PROBES } from "./probes/graphics-media";
import { CF_RUNTIME_MATRIX_PROBES } from "./probes/runtime-matrices";
import { CF_INTERACTION_ENVELOPE_PROBES } from "./probes/interaction-envelope";

export const CF_ALL_PROBES: ProbeDefinition[] = [
  ...CF_DEVICE_LOCALE_PROBES,
  ...CF_BROWSER_TIMING_PROBES,
  ...CF_NETWORK_TOKEN_PROBES,
  ...CF_ENGINE_ANTITAMPER_PROBES,
  ...CF_STYLE_AUDIO_FONT_PROBES,
  ...CF_DOM_LAYOUT_PROBES,
  ...CF_GRAPHICS_MEDIA_PROBES,
  ...CF_RUNTIME_MATRIX_PROBES,
  ...CF_INTERACTION_ENVELOPE_PROBES,
];

export const CF_TELEMETRY_MODULE: VendorTelemetryModule = {
  vendor: "cf",
  label: "Cloudflare 5s / Turnstile",
  badge: "CF",
  description:
    "基于 Stage 04 全量 5 包逆向闭环结果的模块化原样复现：涵盖 inner-fo-2 全部 39 探针 + 动态网络 2 探针 (M#05 / M#22) + inner-fo-3 交互证明 (#40) + 外层外壳蜜罐 (OUTER)，共 43 项采集器。",
  categories: CF_CATEGORIES,
  probes: CF_ALL_PROBES,
};
