import type { CfWireAdapter } from "./types";

type Rec = Record<string, unknown>;

function asRec(v: unknown): Rec {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {};
}

function asArr<T = unknown>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function numKeys(count: number): string[] {
  return Array.from({ length: count }, (_, i) => String(i));
}

function withTag(tag: number, slots: Record<string, unknown>): Record<string, unknown> {
  return { ...slots, __tag: tag };
}

/**
 * Canonical CF inner-fo-2 probe ordering matching captured req-10-22694.json (#01..#39).
 */
export const CF_INNER_FO2_ORDER: readonly string[] = Array.from(
  { length: 39 },
  (_, i) => `cf:#${String(i + 1).padStart(2, "0")}`
);

/**
 * Per-probe wire-format adapters translating each semantic collector output into
 * the exact CF Wire `{ "0": ..., "1": ..., "__tag": <tag> }` slot layout observed in:
 * - inner-fo-2: req-10-22694.json (39 probes, index 0..38)
 * - inner-fo-3: req-11-22696.json (#40, index 39, tag=138)
 * - dynamic network: req-11-17-probes.json (M#05 tag=188, M#22 tag=218)
 * - outer-fo-2: req-12-22697.json (OUTER metaEnvelope + cfChlOpt)
 *
 * Note on nested string-keyed maps (e.g. #01[2], #02[1], #40[12]):
 * Cloudflare randomizes nested object property hashes (`_<24hex>`) per build, so
 * nested dicts preserve canonical semantic keys while outer/positional wire slots
 * match the exact numeric indices and primitive types of the capture.
 */
export const CF_WIRE_ADAPTERS: Record<string, CfWireAdapter> = {
  // #01 tag=30: { 0: error, 1: buckets, 2: envSnapshot6, __tag: 30 }
  "cf:#01": {
    tag: 30,
    packetRole: "inner-fo-2",
    wireIndex: 0,
    expectedSlots: numKeys(3),
    format(raw) {
      const d = asRec(raw);
      const env = asRec(d.envSnapshot6);
      const buckets = asRec(d.buckets ?? d.topBuckets);
      return withTag(30, {
        "0": d.error ?? null,
        "1": buckets,
        "2": {
          touchCapable: env.touchCapable ?? false,
          iframeIsSecureContext: env.iframeIsSecureContext ?? false,
          notificationPermission: env.notificationPermission ?? null,
          decodedSizeDiff: env.decodedSizeDiff ?? null,
          decodedBodySize: env.decodedBodySize ?? null,
          encodedBodySize: env.encodedBodySize ?? null,
        },
      });
    },
  },

  // #02 tag=184: { 0: status(0), 1: workerNavigator(5 keys), __tag: 184 }
  "cf:#02": {
    tag: 184,
    packetRole: "inner-fo-2",
    wireIndex: 1,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      const wn = asRec(d.workerNavigator);
      return withTag(184, {
        "0": typeof d.status === "number" ? d.status : 0,
        "1": {
          platform: wn.platform ?? null,
          languages: wn.languages ?? null,
          hardwareConcurrency: wn.hardwareConcurrency ?? null,
          deviceMemory: wn.deviceMemory ?? null,
          userAgent: wn.userAgent ?? null,
        },
      });
    },
  },

  // #03 tag=57: { 0: messageLength(21), __tag: 57 }
  "cf:#03": {
    tag: 57,
    packetRole: "inner-fo-2",
    wireIndex: 2,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      return withTag(57, {
        "0": typeof d.messageLength === "number" ? d.messageLength : null,
      });
    },
  },

  // #04 tag=50: { 0: status("ok"), 1: token, __tag: 50 }
  "cf:#04": {
    tag: 50,
    packetRole: "inner-fo-2",
    wireIndex: 3,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      return withTag(50, {
        "0": d.status ?? null,
        "1": d.token ?? null,
      });
    },
  },

  // #05 tag=27: { 0: error, 1: statusCode, 2: challengeHex64, 3: challengeTimestamp, 4: elapsedMs, 5: receipt, __tag: 27 }
  "cf:#05": {
    tag: 27,
    packetRole: "inner-fo-2",
    wireIndex: 4,
    expectedSlots: numKeys(6),
    format(raw) {
      const d = asRec(raw);
      return withTag(27, {
        "0": d.error ?? null,
        "1": d.statusCode ?? null,
        "2": d.challengeHex64 ?? null,
        "3": d.challengeTimestamp !== undefined ? String(d.challengeTimestamp) : null,
        "4": typeof d.elapsedMs === "number" ? d.elapsedMs : null,
        "5": d.receipt ?? null,
      });
    },
  },

  // #06 tag=228: 11 slots (0..10) + __tag: 228
  "cf:#06": {
    tag: 228,
    packetRole: "inner-fo-2",
    wireIndex: 5,
    expectedSlots: numKeys(11),
    format(raw) {
      const d = asRec(raw);
      const errMatrix = asArr<Rec>(d.errorVariantMatrix);
      const domMatrix = asArr<Rec>(d.domCollectionMatrix);
      const prepMatrix = asArr<Rec>(d.prepareStackTraceMatrix);
      const errFlags = errMatrix.map((x) => (x.triggered ? "triggered" : "clean"));
      const domFlags = domMatrix.map((x) => (x.triggered ? "triggered" : "clean"));
      const prepFlags = prepMatrix.map((x) => (x.triggered ? "triggered" : "clean"));
      return withTag(228, {
        "0": d.errorStackDebugTriggered ? 1 : 0,
        "1": asArr(d.trace ?? d.traceSample),
        "2": d.domShadowCheck ?? "clean",
        "3": null,
        "4": d.mainRegexTriggered ? "triggered" : "clean",
        "5": d.iframeRegexTriggered ? "triggered" : "clean",
        "6": d.anchorIdTriggered ? "triggered" : "clean",
        "7": errFlags,
        "8": domFlags,
        "9": prepFlags,
        "10": d.worker4PointTimingMs ?? null,
      });
    },
  },

  // #07 tag=170: { 0: missingIndices, 1: truthyAnomalyIds, 2: falsyAnomalyIds, 3: methodDescriptors130, 4: timingsUs186, __tag: 170 }
  "cf:#07": {
    tag: 170,
    packetRole: "inner-fo-2",
    wireIndex: 6,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      const missing = asArr<Rec>(d.missingTargets).map((m) => m.index ?? m);
      return withTag(170, {
        "0": missing,
        "1": asArr(d.truthyAnomalyIds),
        "2": asArr(d.falsyAnomalyIds),
        "3": asArr(d.methodDescriptors130),
        "4": asArr(d.timingsUs ?? d.timingsUsSampleFirst30),
      });
    },
  },

  // #08 tag=139: { 0: availability, 1: error, __tag: 139 }
  "cf:#08": {
    tag: 139,
    packetRole: "inner-fo-2",
    wireIndex: 7,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      return withTag(139, {
        "0": d.availability ?? null,
        "1": d.error ?? null,
      });
    },
  },

  // #09 tag=121: 25 slots (0..24) + __tag: 121
  "cf:#09": {
    tag: 121,
    packetRole: "inner-fo-2",
    wireIndex: 8,
    expectedSlots: numKeys(25),
    format(raw) {
      const d = asRec(raw);
      return withTag(121, {
        "0": null,
        "1": d.mountXPath ?? null,
        "2": d.mountRectTopRight ?? null,
        "3": d.domSkeleton ?? null,
        "4": d.scriptCount ?? 0,
        "5": d.styleSheetCount ?? 0,
        "6": d.metaCount ?? 0,
        "7": d.totalElementCount ?? 0,
        "8": d.locationHref ?? "",
        "9": Boolean(d.bodyShadowRootNull),
        "10": Boolean(d.inIframe),
        "11": d.closestForm ?? "nf",
        "12": d.titleHash ?? "0|0",
        "13": d.referrer ?? "",
        "14": false,
        "15": "wrapper",
        "16": "wrapper",
        "17": "managed",
        "18": "always",
        "19": true,
        "20": d.visibilityState ?? "visible",
        "21": [],
        "22": null,
        "23": null,
        "24": asArr(d.webMcp10),
      });
    },
  },

  // #10 tag=141: zero-payload canary { __tag: 141 }
  "cf:#10": {
    tag: 141,
    packetRole: "inner-fo-2",
    wireIndex: 9,
    expectedSlots: [],
    format() {
      return { __tag: 141 };
    },
  },

  // #11 tag=122: 19 slots (0..18) + __tag: 122
  "cf:#11": {
    tag: 122,
    packetRole: "inner-fo-2",
    wireIndex: 10,
    expectedSlots: numKeys(19),
    format(raw) {
      const d = asRec(raw);
      const gl1 = asRec(d.webgl1);
      const gl2 = asRec(d.webgl2);
      const gpu = asRec(d.webgpu);
      return withTag(122, {
        "0": d.canvas2dHash32 ?? null,
        "1": d.canvas2dHash32 ?? null,
        "2": [
          [gl1.vendor ?? null, gl1.renderer ?? null],
          [gl1.unmaskedVendor ?? null, gl1.unmaskedRenderer ?? null],
        ],
        "3": d.webgpuWire3 ?? null,
        "4": d.webgl1ShaderHash32 ?? null,
        "5": d.webgpuRenderHash32 ?? null,
        "6": asArr(d.canvasStability),
        "7": d.canvasResample3 ?? null,
        "8": asArr(d.canvasMultiplyStability6),
        "9": d.webgl1Wire9 ?? null,
        "10": d.webgl2Wire10 ?? null,
        "11": [gl1.loseContextExt ?? 0, gl2.loseContextExt ?? 0],
        "12": d.webgl1Wire12 ?? null,
        "13": d.canvasSuite11 ?? null,
        "14": d.webgl2Wire14 ?? null,
        "15": d.webgl2Wire15 ?? null,
        "16": asArr(d.webgl1Highp4x1),
        "17": d.fallbackAdapterProbe ?? (gpu.available ? "webgpu_ok" : "webgpu_unavailable"),
        "18": [
          asRec(d.vertexAttribBoundary).maxVertexAttribs ?? 0,
          asRec(d.vertexAttribBoundary).initialError ?? 0,
          Boolean(asRec(d.vertexAttribBoundary).isContextLost),
          asRec(d.vertexAttribBoundary).inBound ?? null,
          asRec(d.vertexAttribBoundary).outOfBounds ?? null,
        ],
      });
    },
  },

  // #12 tag=179: { 0: math184, 1: error, 2: nanTopByte, 3: domMatrixBits, 4: canvasTransformBits, __tag: 179 }
  "cf:#12": {
    tag: 179,
    packetRole: "inner-fo-2",
    wireIndex: 11,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      return withTag(179, {
        "0": asArr(d.math184),
        "1": d.error ?? null,
        "2": typeof d.nanTopByte === "number" ? d.nanTopByte : null,
        "3": d.domMatrixRotate45_5_b_u32Pair ?? null,
        "4": d.canvasRotate2_5_b_u32Pair ?? null,
      });
    },
  },

  // #13 tag=145: { 0: downlink, 1: downlinkMax, 2: effectiveType, 3: rtt, 4: saveData, 5: type, __tag: 145 }
  "cf:#13": {
    tag: 145,
    packetRole: "inner-fo-2",
    wireIndex: 12,
    expectedSlots: numKeys(6),
    format(raw) {
      const d = asRec(raw);
      return withTag(145, {
        "0": d.downlink ?? null,
        "1": d.downlinkMax ?? null,
        "2": d.effectiveType ?? null,
        "3": d.rtt ?? null,
        "4": d.saveData ?? null,
        "5": d.type ?? null,
      });
    },
  },

  // #14 tag=15: zero-payload canary { __tag: 15 }
  "cf:#14": {
    tag: 15,
    packetRole: "inner-fo-2",
    wireIndex: 13,
    expectedSlots: [],
    format() {
      return { __tag: 15 };
    },
  },

  // #15 tag=163: { 0: hasPerformanceMemory, 1: memoryBase29Samples18, 2: srcdocCspEvalStatus, 3: hasTrustedTypes, 4: trustedTypesEnforcementMask, 5: crossOriginReplaceState, __tag: 163 }
  "cf:#15": {
    tag: 163,
    packetRole: "inner-fo-2",
    wireIndex: 14,
    expectedSlots: numKeys(6),
    format(raw) {
      const d = asRec(raw);
      return withTag(163, {
        "0": Boolean(d.hasPerformanceMemory),
        "1": asArr(d.memoryBase29Samples18),
        "2": d.srcdocCspEvalStatus ?? null,
        "3": Boolean(d.hasTrustedTypes),
        "4": typeof d.trustedTypesEnforcementMask === "number" ? d.trustedTypesEnforcementMask : 0,
        "5": d.crossOriginReplaceState ?? null,
      });
    },
  },

  // #16 tag=199: { 0: order, 1: iters, 2: roundMatrixMs, 3: instantiateMs, 4: totalRunMs, 5: documentVisible, 6: errorCode, 7: errorDetail, __tag: 199 }
  "cf:#16": {
    tag: 199,
    packetRole: "inner-fo-2",
    wireIndex: 15,
    expectedSlots: numKeys(8),
    format(raw) {
      const d = asRec(raw);
      return withTag(199, {
        "0": asArr(d.order),
        "1": asArr(d.iters),
        "2": asArr(d.roundMatrixMs),
        "3": d.instantiateMs ?? null,
        "4": d.totalRunMs ?? null,
        "5": Boolean(d.documentVisible),
        "6": d.errorCode ?? null,
        "7": d.errorDetail ?? null,
      });
    },
  },

  // #17 tag=201: { 0: { 0: arch, 1: bitness, 2: brands[{0,1}], 3: fullVersionList[{0,1}], 4: mobile, 5: model, 6: platform, 7: platformVersion }, 1: error, __tag: 201 }
  "cf:#17": {
    tag: 201,
    packetRole: "inner-fo-2",
    wireIndex: 16,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      const inner = d.data;
      if (!inner || typeof inner !== "object") {
        return withTag(201, { "0": inner ?? null, "1": d.error ?? null });
      }
      const u = asRec(inner);
      const mapBrands = (list: unknown) =>
        asArr<Rec>(list).map((b) => ({
          "0": b.brand ?? "",
          "1": b.version ?? "",
        }));
      return withTag(201, {
        "0": {
          "0": u.architecture ?? "",
          "1": u.bitness ?? "",
          "2": mapBrands(u.brands),
          "3": mapBrands(u.fullVersionList),
          "4": Boolean(u.mobile),
          "5": u.model ?? "",
          "6": u.platform ?? "",
          "7": u.platformVersion ?? "",
        },
        "1": d.error ?? null,
      });
    },
  },

  // #18 tag=180: { 0: windowNameReadBack, 1: collectionLengths[4], 2: eventHandlerTypes[6], 3: hasNonEmptyTitle, 4: error, __tag: 180 }
  "cf:#18": {
    tag: 180,
    packetRole: "inner-fo-2",
    wireIndex: 17,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      const ev = asRec(d.eventHandlerTypes);
      const evArr = [
        ev.onchange ?? "undefined",
        ev.onclick ?? "undefined",
        ev.onmouseover ?? "undefined",
        ev.onmouseout ?? "undefined",
        ev.onkeydown ?? "undefined",
        ev.onload ?? "undefined",
      ];
      return withTag(180, {
        "0": d.windowNameReadBack ?? "",
        "1": asArr(d.collectionLengths),
        "2": evArr,
        "3": Boolean(d.hasNonEmptyTitle),
        "4": d.error ?? null,
      });
    },
  },

  // #19 tag=229: { 0: capabilityError, 1: extentSha256, 2: textLengthsSha256, 3: bboxSha256, 4: detachedSha256, 5: error, __tag: 229 }
  "cf:#19": {
    tag: 229,
    packetRole: "inner-fo-2",
    wireIndex: 18,
    expectedSlots: numKeys(6),
    format(raw) {
      const d = asRec(raw);
      const h = asRec(d.hashes);
      return withTag(229, {
        "0": d.capabilityError ?? null,
        "1": h.extentSha256 ?? null,
        "2": h.textLengthsSha256 ?? null,
        "3": h.bboxSha256 ?? null,
        "4": h.detachedSha256 ?? null,
        "5": d.error ?? null,
      });
    },
  },

  // #20 tag=110: { 0: error, 1: errorCode, 2: layoutMap, 3: language, __tag: 110 }
  "cf:#20": {
    tag: 110,
    packetRole: "inner-fo-2",
    wireIndex: 19,
    expectedSlots: numKeys(4),
    format(raw) {
      const d = asRec(raw);
      return withTag(110, {
        "0": d.error ?? null,
        "1": d.errorCode ?? null,
        "2": asRec(d.layoutMap),
        "3": d.language ?? "",
      });
    },
  },

  // #21 tag=37: 16 slots (0..15) + __tag: 37
  "cf:#21": {
    tag: 37,
    packetRole: "inner-fo-2",
    wireIndex: 20,
    expectedSlots: numKeys(16),
    format(raw) {
      const d = asRec(raw);
      const dpi = asRec(d.dpi);
      const segoe = asRec(d.segoeVsMono72);
      const sysColors = asRec(d.systemColors);
      const fc = asRec(d.formControls);
      const tm3 = asArr<Rec>(d.textMetrics3);
      const flattenBox = (b: Rec) => [
        String(b.offsetWidth ?? 0),
        String(b.offsetHeight ?? 0),
        String(b.rectWidth ?? 0),
        String(b.rectHeight ?? 0),
      ];
      return withTag(37, {
        "0": d.fontChannel !== "fontface_load",
        "1": null,
        "2": asArr(d.matchedFonts),
        "3": typeof d.matchedFontCount === "number" ? d.matchedFontCount : 0,
        "4": [
          "dpi",
          String(dpi.devicePixelRatio ?? 1),
          ...asArr(dpi.checks).map((c) =>
            typeof c === "object" && c !== null ? String(asRec(c).matches) : String(c)
          ),
          String(Boolean(dpi.dprSelfMatch)),
        ],
        "5": [
          "font_matrix_64",
          ...asArr<Rec>(d.fontMatrix64).map((f) =>
            f.installed ? `hit:${String(f.font)}` : `miss:${String(f.font)}`
          ),
        ],
        "6": [
          "form_controls",
          ...flattenBox(asRec(fc.input)),
          ...flattenBox(asRec(fc.select)),
          ...flattenBox(asRec(fc.button)),
        ],
        "7": [
          "canvas_baseline",
          String(d.canvasBaselineMonospaceWidth ?? 0),
          ...asArr(d.canvasAllFontWidths64).map((w) => String(w)),
        ],
        "8": ["segoe_vs_mono72", String(segoe.segoeUI ?? 0), String(segoe.monospace ?? 0)],
        "9": ["system_colors", ...Object.values(sysColors).map((v) => String(v))],
        "10": [
          "text_metrics3",
          ...tm3.flatMap((m) => [
            String(m.width ?? 0),
            String(m.actualBoundingBoxAscent ?? 0),
            String(m.actualBoundingBoxDescent ?? 0),
            String(m.fontBoundingBoxAscent ?? 0),
            String(m.fontBoundingBoxDescent ?? 0),
          ]),
        ],
        "11": d.fontChannel ?? "unknown",
        "12": d.matchedFontsSha256 ?? null,
        "13": null,
        "14": asArr(d.rafWidthDiffs),
        "15": typeof d.rafJitterCount === "number" ? d.rafJitterCount : 0,
      });
    },
  },

  // #22 tag=135: { 0: styleSheetsSha256_32, 1: error, 2: matchedSheetRuleText, __tag: 135 }
  "cf:#22": {
    tag: 135,
    packetRole: "inner-fo-2",
    wireIndex: 21,
    expectedSlots: numKeys(3),
    format(raw) {
      const d = asRec(raw);
      return withTag(135, {
        "0": d.styleSheetsSha256_32 ?? null,
        "1": d.error ?? null,
        "2": d.matchedSheetRuleText ?? null,
      });
    },
  },

  // #23 tag=250: { 0: rects[10] (8 floats each), __tag: 250 }
  "cf:#23": {
    tag: 250,
    packetRole: "inner-fo-2",
    wireIndex: 22,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      const rects = asArr<Rec>(d.rects).map((r) => ({
        bottom: r.bottom ?? 0,
        height: r.height ?? 0,
        left: r.left ?? 0,
        right: r.right ?? 0,
        top: r.top ?? 0,
        width: r.width ?? 0,
        x: r.x ?? 0,
        y: r.y ?? 0,
      }));
      return withTag(250, {
        "0": rects,
      });
    },
  },

  // #24 tag=105: { 0: estimateFinished, 1: quotaBytes, 2: opfsFinished, 3: opfsError, 4: opfsFlushMs, __tag: 105 }
  "cf:#24": {
    tag: 105,
    packetRole: "inner-fo-2",
    wireIndex: 23,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      return withTag(105, {
        "0": Boolean(d.estimateFinished),
        "1": typeof d.quotaBytes === "number" ? d.quotaBytes : null,
        "2": Boolean(d.opfsFinished),
        "3": d.opfsError ?? null,
        "4": typeof d.opfsFlushMs === "number" ? d.opfsFlushMs : null,
      });
    },
  },

  // #25 tag=8: 17 slots (0..16) + __tag: 8
  "cf:#25": {
    tag: 8,
    packetRole: "inner-fo-2",
    wireIndex: 24,
    expectedSlots: numKeys(17),
    format(raw) {
      const d = asRec(raw);
      const mv = asRec(d.mediaVectors4);
      const candidates = asArr<Rec>(d.iceCandidates).map((c) => ({
        candidate: c.candidate ?? String(c),
        elapsedMs: c.elapsedMs ?? null,
      }));
      return withTag(8, {
        "0": d.rtcStatus ?? null,
        "1": d.rtcError ?? null,
        "2": [asArr(d.audioCodecs), asArr(d.videoCodecs)],
        "3": null,
        "4": null,
        "5": null,
        "6": null,
        "7": Boolean(d.rtcStatus && d.rtcStatus !== "unsupported"),
        "8": candidates,
        "9": d.sdp ?? d.sdpPreview ?? null,
        "10": [
          asArr(mv.mseAudio8),
          asArr(mv.mseVideo10),
          asArr(mv.decodingInfoAudio8),
          asArr(mv.decodingInfoVideo10),
        ],
        "11": true,
        "12": typeof d.iceCandidateCount === "number" ? d.iceCandidateCount : candidates.length,
        "13": d.firstCandidateMs ?? null,
        "14": d.totalIceMs ?? null,
        "15": d.iceGatheringState ?? null,
        "16": d.captureStreamConstraintOk ?? null,
      });
    },
  },

  // #26 tag=224: { 0: normalizedEntries[], __tag: 224 }
  "cf:#26": {
    tag: 224,
    packetRole: "inner-fo-2",
    wireIndex: 25,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      return withTag(224, {
        "0": asArr(d.entries),
      });
    },
  },

  // #27 tag=142: 10 slots (0..9) + __tag: 142
  "cf:#27": {
    tag: 142,
    packetRole: "inner-fo-2",
    wireIndex: 26,
    expectedSlots: numKeys(10),
    format(raw) {
      const d = asRec(raw);
      return withTag(142, {
        "0": d.hist999 ?? null,
        "1": d.hist1060 ?? null,
        "2": d.hist1937 ?? null,
        "3": d.hist1945 ?? null,
        "4": d.hist1989 ?? null,
        "5": d.parsedTodayOffset ?? null,
        "6": d.getTimezoneOffset ?? null,
        "7": d.ianaTimeZone ?? null,
        "8": d.cppDocLastModified ?? null,
        "9": d.epochMs ?? null,
      });
    },
  },

  // #28 tag=226: { 0: decodedWidth(str), 1: decodedHeight(str), 2: serverTimestamp(str), 3: serverTimingReceipts[], __tag: 226 }
  "cf:#28": {
    tag: 226,
    packetRole: "inner-fo-2",
    wireIndex: 27,
    expectedSlots: numKeys(4),
    format(raw) {
      const d = asRec(raw);
      return withTag(226, {
        "0": d.decodedWidth !== undefined ? String(d.decodedWidth) : "0",
        "1": d.decodedHeight !== undefined ? String(d.decodedHeight) : "0",
        "2": d.serverTimestamp !== undefined ? String(d.serverTimestamp) : "",
        "3": asArr(d.serverTimingReceipts).map((x) =>
          typeof x === "string" ? x : String(asRec(x).description ?? "")
        ),
      });
    },
  },

  // #29 tag=221: 17 slots (0..16) + __tag: 221
  "cf:#29": {
    tag: 221,
    packetRole: "inner-fo-2",
    wireIndex: 28,
    expectedSlots: numKeys(17),
    format(raw) {
      const d = asRec(raw);
      const mq = asRec(d.mediaQueries);
      const bat = asRec(d.battery);
      return withTag(221, {
        "0": d.navigationType ?? null,
        "1": d.referrerOrUrl ?? "",
        "2": asArr(d.gamepads),
        "3": asArr(d.permissions),
        "4": Boolean(mq.prefersColorSchemeDark),
        "5": Boolean(mq.forcedColorsActive),
        "6": Boolean(mq.prefersContrastNonDefault),
        "7": Boolean(mq.prefersReducedMotion),
        "8": Boolean(mq.invertedColors),
        "9": Boolean(mq.prefersReducedData),
        "10": Boolean(mq.prefersReducedTransparency),
        "11": Boolean(d.batteryValid),
        "12": d.batteryError ?? null,
        "13": d.battery ? Boolean(bat.charging) : null,
        "14": d.battery ? (bat.chargingTime ?? null) : null,
        "15": d.battery ? (bat.dischargingTime ?? null) : null,
        "16": d.battery ? (bat.level ?? null) : null,
      });
    },
  },

  // #30 tag=152: { 0: stack, 1: sessionTokenEcho, __tag: 152 }
  "cf:#30": {
    tag: 152,
    packetRole: "inner-fo-2",
    wireIndex: 29,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      return withTag(152, {
        "0": d.stack ?? "",
        "1": d.sessionTokenEcho ?? "",
      });
    },
  },

  // #31 tag=16: 16 slots (0..15) + __tag: 16
  "cf:#31": {
    tag: 16,
    packetRole: "inner-fo-2",
    wireIndex: 30,
    expectedSlots: numKeys(16),
    format(raw) {
      const d = asRec(raw);
      const errs = asRec(d.errors);
      return withTag(16, {
        "0": d.navigatorLanguage ?? "",
        "1": d.documentLang ?? "",
        "2": d.dateTimeFormatLong ?? null,
        "3": d.displayNamesEoUa ?? null,
        "4": d.listFormatDisjunction ?? null,
        "5": d.numberFormatCompact ?? null,
        "6": asArr(d.intlResolvedLocales),
        "7": asArr(d.navigatorLanguages),
        "8": Boolean(d.intlMatchesNavigatorLanguage),
        "9": errs.intlLocales ?? null,
        "10": errs.dateTimeFormat ?? null,
        "11": errs.displayNames ?? null,
        "12": errs.listFormat ?? null,
        "13": errs.numberFormat ?? null,
        "14": asArr(d.dateValidationMessages),
        "15": asArr(d.timeValidationMessages),
      });
    },
  },

  // #32 tag=53: { 0: minStepMs(string), __tag: 53 }
  "cf:#32": {
    tag: 53,
    packetRole: "inner-fo-2",
    wireIndex: 31,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      return withTag(53, {
        "0": d.minStepMs !== undefined ? String(d.minStepMs) : "0",
      });
    },
  },

  // #33 tag=107: { 0: lcaConcat, 1: w3cChecks[8], __tag: 107 }
  "cf:#33": {
    tag: 107,
    packetRole: "inner-fo-2",
    wireIndex: 32,
    expectedSlots: numKeys(2),
    format(raw) {
      const d = asRec(raw);
      const checks = asArr<Rec>(d.w3cChecks).map((c) =>
        c.pass ? `pass:${c.name}` : `fail:${c.name}`
      );
      return withTag(107, {
        "0": d.lcaConcat ?? "",
        "1": checks,
      });
    },
  },

  // #34 tag=248: zero-payload canary { __tag: 248 }
  "cf:#34": {
    tag: 248,
    packetRole: "inner-fo-2",
    wireIndex: 33,
    expectedSlots: [],
    format() {
      return { __tag: 248 };
    },
  },

  // #35 tag=29: 7 slots (0..6) + __tag: 29
  "cf:#35": {
    tag: 29,
    packetRole: "inner-fo-2",
    wireIndex: 34,
    expectedSlots: numKeys(7),
    format(raw) {
      const d = asRec(raw);
      const jsHtml = asArr<Rec>(d.jsAndHtmlMatrix).map((c) => String(c.value ?? c.code ?? ""));
      const domEx = asArr<Rec>(d.domExceptionChecks).map((c) => String(c.code ?? ""));
      const wa = d.webAuthnCapabilities;
      const waVec =
        wa && typeof wa === "object"
          ? Object.values(asRec(wa)).map((v) => Boolean(v))
          : null;
      return withTag(29, {
        "0": d.isWindowsCrlf ? true : null,
        "1": "ok",
        "2": [...jsHtml, ...domEx],
        "3": null,
        "4": waVec,
        "5": d.selectionFocusCheck ?? null,
        "6": d.boldCommandState ?? null,
      });
    },
  },

  // #36 tag=185: { 0: blankIframeStyleSha256_32, 1: customCssVars, 2: error, __tag: 185 }
  "cf:#36": {
    tag: 185,
    packetRole: "inner-fo-2",
    wireIndex: 35,
    expectedSlots: numKeys(3),
    format(raw) {
      const d = asRec(raw);
      return withTag(185, {
        "0": d.blankIframeStyleSha256_32 ?? null,
        "1": asRec(d.customCssVars),
        "2": d.error ?? null,
      });
    },
  },

  // #37 tag=251: { 0: status, __tag: 251 }
  "cf:#37": {
    tag: 251,
    packetRole: "inner-fo-2",
    wireIndex: 36,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      return withTag(251, {
        "0": d.status ?? null,
      });
    },
  },

  // #38 tag=115: { 0: htmlAttributes, 1: customElementTags, 2: bodyAttributes, 3: uiPathExtensionDetected, 4: pluginsState, __tag: 115 }
  "cf:#38": {
    tag: 115,
    packetRole: "inner-fo-2",
    wireIndex: 37,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      return withTag(115, {
        "0": asArr(d.htmlAttributes),
        "1": asArr(d.customElementTags),
        "2": asArr(d.bodyAttributes),
        "3": Boolean(d.uiPathExtensionDetected),
        "4": d.hasPlugins ? `plugins:${d.pluginCount ?? 0}` : "no_plugins",
      });
    },
  },

  // #39 tag=156: { 0: error, 1: pass1Sha256, 2: pass2Sha256, 3: constBufferMultiValueNoise, 4: constBufferDeviatesFrom05, __tag: 156 }
  "cf:#39": {
    tag: 156,
    packetRole: "inner-fo-2",
    wireIndex: 38,
    expectedSlots: numKeys(5),
    format(raw) {
      const d = asRec(raw);
      return withTag(156, {
        "0": d.error ?? null,
        "1": d.pass1Sha256 ?? null,
        "2": d.pass2Sha256 ?? null,
        "3": Boolean(d.constBufferMultiValueNoise),
        "4": Boolean(d.constBufferDeviatesFrom05),
      });
    },
  },

  // #40 tag=138 (inner-fo-3 interactive): 17 slots (0..16) + __tag: 138
  "cf:#40": {
    tag: 138,
    packetRole: "inner-fo-3",
    wireIndex: 39,
    expectedSlots: numKeys(17),
    format(raw) {
      const d = asRec(raw);
      const pow = asRec(d.pow);
      const audit = asRec(d.widgetAudit);
      return withTag(138, {
        "0": pow.bestSolution ?? null,
        "1": pow.budgetMs ?? 100,
        "2": pow.mode ?? 0,
        "3": pow.salt ?? pow.bestHashPrefix16 ?? null,
        "4": pow.totalIterations ?? 0,
        "5": pow.workerPoolSize ?? 0,
        "6": pow.completedWorkers ?? 0,
        "7": pow.elapsedMs ?? 0,
        "8": d.renderedAt ?? null,
        "9": d.hookedAt ?? null,
        "10": d.powStartedAt ?? null,
        "11": d.finishedAt ?? null,
        "12": d.clickSnapshot69 ? asRec(d.clickSnapshot69) : null,
        "13": d.clickStack ?? null,
        "14": d.consoleDebugStackTriggered ? "triggered" : "clean",
        "15": Boolean(d.programmaticClickDetected),
        "16": [
          asArr(audit.bodyDivIds),
          asArr(audit.bodyDivStyles),
          asArr(audit.keyframes ?? audit.keyframesSample),
          typeof audit.auditBitmask4 === "number" ? audit.auditBitmask4 : 0,
        ],
      });
    },
  },

  // M#05 tag=188 (dynamic network): { 0: [[elapsedMs|null, status], [elapsedMs|null, status]], __tag: 188 }
  "cf:M#05": {
    tag: 188,
    packetRole: "dynamic-network",
    wireIndex: null,
    expectedSlots: numKeys(1),
    format(raw) {
      const d = asRec(raw);
      return withTag(188, {
        "0": asArr(d.rawPairs),
      });
    },
  },

  // M#22 tag=218 (dynamic network): 8 slots (0..7) + __tag: 218
  "cf:M#22": {
    tag: 218,
    packetRole: "dynamic-network",
    wireIndex: null,
    expectedSlots: numKeys(8),
    format(raw) {
      const d = asRec(raw);
      return withTag(218, {
        "0": d.status ?? "UNSUPPORTED",
        "1": String(d.sentCount ?? "0"),
        "2": String(d.receivedCount ?? "0"),
        "3": String(d.handshakeMs ?? "unreached"),
        "4": JSON.stringify(asArr(d.rttsMs)),
        "5": String(d.totalWallMs ?? "0"),
        "6": d.errorClass ?? null,
        "7": d.closeErrorClass ?? null,
      });
    },
  },

  // OUTER (outer-fo-2: { header8, part1(tag=207), main(tag=226), meta(tag=14) })
  "cf:OUTER": {
    tag: 14,
    packetRole: "outer-fo-2",
    wireIndex: null,
    expectedSlots: ["header8", "part1", "main", "meta"],
    format(raw) {
      const d = asRec(raw);
      const hp = asRec(d.honeypots);
      const meta = asRec(d.metaEnvelope);
      const c = asRec(meta.counters);
      return {
        header8: "0000000000000000",
        part1: withTag(207, {
          "0": d.turnstileToken ?? "",
          "1": "",
          "2": null,
        }),
        main: withTag(226, {
          "1": asArr(d.slot1RecentResources),
          "11": 1,
          "12": 0,
          "14": "managed",
          "41": false,
          "42": typeof window !== "undefined" ? window.self !== window.top : false,
          "44": "3",
          "49": 1,
          "51": { toJsonTrapFired: Boolean(hp.slot51ToJsonTrapFired) },
          "52": 0,
          "55": "",
          "57": hp.unknownKeyCount ?? 0,
        }),
        meta: withTag(14, {
          "0": {
            "0": c.keydown ?? 0,
            "1": c.pointermove ?? 0,
            "2": c.pointerover ?? 0,
            "3": c.touchstart ?? 0,
            "4": c.mousemove ?? 0,
            "5": c.click ?? 0,
            "6": c.wheel ?? 0,
            "7": c.total ?? 0,
          },
          "1": asArr(meta.domSelectorsSample),
          "2": !Boolean(hp.definePropertyNative),
          "3": Boolean(hp.angularGetTestabilityDetected) ? 1 : 0,
          "4": null,
          "5": meta.language ?? "",
          "6": [],
        }),
      };
    },
  },
};
