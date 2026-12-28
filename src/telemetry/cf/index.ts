import type { ProbeDefinition, VendorTelemetryModule } from "../core/types";
import { CF_CATEGORIES } from "./categories";
import { CF_RAW_PROBES } from "./probes";
import { attachCfWireAdapters } from "./wire";

export * from "./wire";

export const CF_ALL_PROBES: ProbeDefinition[] = attachCfWireAdapters(CF_RAW_PROBES);

export const CF_TELEMETRY_MODULE: VendorTelemetryModule = {
  vendor: "cf",
  label: "Cloudflare 5s / Turnstile",
  badge: "CF",
  description:
    "基于 Stage 04 全量 5 包逆向闭环结果的模块化原样复现：涵盖 inner-fo-2 全部 39 探针 + 动态网络 2 探针 (M#05 / M#22) + inner-fo-3 交互证明 (#40) + 外层外壳蜜罐 (OUTER)，共 43 项采集器。",
  categories: CF_CATEGORIES,
  probes: CF_ALL_PROBES,
};
