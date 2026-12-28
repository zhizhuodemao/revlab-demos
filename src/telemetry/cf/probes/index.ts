import type { ProbeDefinition } from "../../core/types";
import { probe as p0 } from "./01-global-buckets";
import { probe as p1 } from "./02-worker-navigator";
import { probe as p2 } from "./03-engine-enum";
import { probe as p3 } from "./04-cors-token";
import { probe as p4 } from "./05-pat-challenge";
import { probe as p5 } from "./06-antitamper-debugger";
import { probe as p6 } from "./07-native-api-matrix";
import { probe as p7 } from "./08-summarizer-ai";
import { probe as p8 } from "./09-outer-dom-skeleton";
import { probe as p9 } from "./10-noop-placeholder";
import { probe as p10 } from "./11-canvas-webgl-webgpu";
import { probe as p11 } from "./12-math-precision";
import { probe as p12 } from "./13-network-connection";
import { probe as p13 } from "./14-noop-placeholder";
import { probe as p14 } from "./15-heap-trustedtypes";
import { probe as p15 } from "./16-wasm-simd-bench";
import { probe as p16 } from "./17-uach-userdata";
import { probe as p17 } from "./18-window-dom-events";
import { probe as p18 } from "./19-svg-metrics";
import { probe as p19 } from "./20-keyboard-layout";
import { probe as p20 } from "./21-fonts-style-colors";
import { probe as p21 } from "./22-stylesheets-hash";
import { probe as p22 } from "./23-domrect-geometry";
import { probe as p23 } from "./24-storage-opfs";
import { probe as p24 } from "./25-webrtc-codecs";
import { probe as p25 } from "./26-performance-entries";
import { probe as p26 } from "./27-timezone-date";
import { probe as p27 } from "./28-dynamic-image";
import { probe as p28 } from "./29-permissions-battery";
import { probe as p29 } from "./30-error-stack-session";
import { probe as p30 } from "./31-intl-locale-range";
import { probe as p31 } from "./32-worker-clock-res";
import { probe as p32 } from "./33-dom-lca-w3c";
import { probe as p33 } from "./34-noop-placeholder";
import { probe as p34 } from "./35-behavior-matrix-140";
import { probe as p35 } from "./36-computed-style-vars";
import { probe as p36 } from "./37-color-emoji";
import { probe as p37 } from "./38-root-attrs-plugins";
import { probe as p38 } from "./39-audio-fingerprint";
import { probe as p39 } from "./40-interactive-proof";
import { probe as p40 } from "./m05-ca-probe";
import { probe as p41 } from "./m22-websocket-rtt";
import { probe as p42 } from "./outer-envelope";

export const CF_RAW_PROBES: ProbeDefinition[] = [
  p0, // #01
  p1, // #02
  p2, // #03
  p3, // #04
  p4, // #05
  p5, // #06
  p6, // #07
  p7, // #08
  p8, // #09
  p9, // #10
  p10, // #11
  p11, // #12
  p12, // #13
  p13, // #14
  p14, // #15
  p15, // #16
  p16, // #17
  p17, // #18
  p18, // #19
  p19, // #20
  p20, // #21
  p21, // #22
  p22, // #23
  p23, // #24
  p24, // #25
  p25, // #26
  p26, // #27
  p27, // #28
  p28, // #29
  p29, // #30
  p30, // #31
  p31, // #32
  p32, // #33
  p33, // #34
  p34, // #35
  p35, // #36
  p36, // #37
  p37, // #38
  p38, // #39
  p39, // #40
  p40, // M#05
  p41, // M#22
  p42, // OUTER
];

export { buildEducationalBenchWasm } from "./16-wasm-simd-bench";
export { CF_64_CANDIDATE_FONTS } from "./21-fonts-style-colors";
export {
  capture69KeyClickSnapshot,
  runMultiWorkerPow,
  runWidgetIntegrityAudit,
  type InteractiveClickRecord,
} from "./40-interactive-proof";
export {
  ensureOuterHostMonitors,
  getOuterCapturedSelectors,
} from "./outer-envelope";
