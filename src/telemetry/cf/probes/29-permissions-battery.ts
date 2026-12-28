import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#29",
    code: "#29",
    vendor: "cf",
    category: "browser-timing",
    title: "导航、Gamepad、MediaQuery、Permissions 与 Battery",
    summary: "17 项复合探针：含 4 项 PermissionStatus.name（Chrome 暴露 video_capture/audio_capture）、7 项无障碍媒体查询与电池电量",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=221 · 17 字段",
    timeoutMs: 3500,
    async collect() {
      const navEntry = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      const navType = navEntry?.type ?? "unavailable";

      let gamepads: unknown = "unavailable";
      if (typeof navigator.getGamepads === "function") {
        try {
          gamepads = Array.from(navigator.getGamepads()).map((g) =>
            g ? { id: g.id, connected: g.connected } : null
          );
        } catch (err) {
          gamepads = err instanceof DOMException && err.name === "SecurityError" ? "security_error" : String(err);
        }
      }

      // Exact fn_453198 + fn_483720: query all 4 permissions in parallel via Promise.all
      const permNames = ["geolocation", "notifications", "camera", "microphone"] as const;
      const permissions: Array<[string, string]> = await Promise.all(
        permNames.map(async (p): Promise<[string, string]> => {
          try {
            const st = await navigator.permissions.query({ name: p as PermissionName });
            return [st.name || p, st.state];
          } catch {
            return [p, "error"];
          }
        })
      );

      const mq = (q: string) => {
        try {
          return window.matchMedia(q).matches;
        } catch {
          return false;
        }
      };

      const mediaQueries = {
        prefersColorSchemeDark: mq("(prefers-color-scheme: dark)"),
        forcedColorsActive: mq("(forced-colors: active)"),
        prefersContrastNonDefault:
          mq("(prefers-contrast: more)") ||
          mq("(prefers-contrast: less)") ||
          mq("(prefers-contrast: custom)"),
        prefersReducedMotion: mq("(prefers-reduced-motion: reduce)"),
        invertedColors: mq("(inverted-colors: inverted)"),
        prefersReducedData: mq("(prefers-reduced-data: reduce)"),
        prefersReducedTransparency: mq("(prefers-reduced-transparency: reduce)"),
      };

      let batteryValid = false;
      let batteryError: string | null = null;
      let battery: Record<string, unknown> | null = null;
      const navBat = navigator as Navigator & {
        getBattery?: () => Promise<{
          charging: boolean;
          chargingTime: number;
          dischargingTime: number;
          level: number;
        }>;
      };
      if (typeof navBat.getBattery === "function") {
        try {
          const b = await navBat.getBattery();
          // Exact fn_197148 strict type & isFinite validation before setting batteryValid=true
          const charging = b.charging;
          const level = b.level;
          const chargingTime = b.chargingTime === Infinity ? -1 : b.chargingTime;
          const dischargingTime = b.dischargingTime === Infinity ? -1 : b.dischargingTime;
          const valid =
            typeof charging === "boolean" &&
            typeof level === "number" &&
            Number.isFinite(level) &&
            typeof chargingTime === "number" &&
            Number.isFinite(chargingTime) &&
            typeof dischargingTime === "number" &&
            Number.isFinite(dischargingTime);
          batteryValid = valid;
          if (valid) {
            battery = {
              charging,
              chargingTime,
              dischargingTime,
              level,
            };
          }
        } catch (err) {
          batteryError = safeErrorMessage(err);
        }
      }

      return {
        navigationType: navType,
        referrerOrUrl: document.referrer || window.location.href,
        gamepads,
        permissions,
        mediaQueries,
        batteryValid,
        batteryError,
        battery,
      };
    },
    formatPreview(data) {
      const d = data as { navigationType?: string; battery?: { level?: number; charging?: boolean } | null };
      const bat = d.battery ? `bat=${Math.round((d.battery.level ?? 0) * 100)}%` : "no-battery";
      return `nav=${d.navigationType} · ${bat}`;
    },
  };
