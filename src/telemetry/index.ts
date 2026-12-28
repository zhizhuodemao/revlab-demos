import type { VendorTag, VendorTelemetryModule } from "./core/types";
import { CF_TELEMETRY_MODULE } from "./cf";

export * from "./core/types";
export * from "./core/runner";
export {
  CF_TELEMETRY_MODULE,
  CF_INNER_FO2_ORDER,
  CF_WIRE_ADAPTERS,
  buildCfWireBundle,
  type CfWireAdapter,
  type CfWireBundle,
  type CfWireProbeEntry,
} from "./cf";

/**
 * Multi-vendor telemetry registry.
 * Currently contains the standalone `cf` module; future vendors (e.g. akamai, px, datadome)
 * simply implement `VendorTelemetryModule` and register here with zero UI coupling.
 */
export const TELEMETRY_VENDORS: VendorTelemetryModule[] = [CF_TELEMETRY_MODULE];

export function getVendorModule(vendor: VendorTag): VendorTelemetryModule {
  return TELEMETRY_VENDORS.find((v) => v.vendor === vendor) ?? CF_TELEMETRY_MODULE;
}
