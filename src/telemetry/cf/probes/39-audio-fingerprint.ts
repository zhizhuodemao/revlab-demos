import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage, sha256Hex } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#39",
    code: "#39",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "OfflineAudioContext 双遍音频指纹与常量扰动检测",
    summary: "用相同三角波(9998.123456 Hz) + 压缩器渲染两遍并对比 SHA-256，再用 1,000 点全 0.5 常量缓冲检测音频防指纹噪声注入",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=156 · 5 字段",
    timeoutMs: 4000,
    async collect() {
      const OfflineCtx =
        window.OfflineAudioContext ||
        (window as Window & { webkitOfflineAudioContext?: typeof OfflineAudioContext })
          .webkitOfflineAudioContext;
      if (!OfflineCtx || typeof AudioContext === "undefined") {
        return { error: "audio_api_missing" };
      }

      const renderPass = async (): Promise<string> => {
        const ctx = new OfflineCtx(1, 1000, 44100);
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = 9998.123456;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -52;
        comp.knee.value = 40;
        comp.ratio.value = 12;
        comp.attack.value = 0.0001;
        comp.release.value = 0.25;

        osc.connect(comp);
        comp.connect(ctx.destination);
        osc.start(0);

        const rendered = await ctx.startRendering();
        const ch0 = rendered.getChannelData(0);
        return sha256Hex(Array.from(ch0).join("|"));
      };

      const renderConst05 = async (): Promise<{
        hasMultiValues: boolean;
        deviatesFromHalf: boolean;
        uniqueCount: number;
      }> => {
        const ctx = new OfflineCtx(1, 1000, 44100);
        const buf = ctx.createBuffer(1, 1000, 44100);
        buf.getChannelData(0).fill(0.5);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        const rendered = await ctx.startRendering();
        const set = new Set(rendered.getChannelData(0));
        return {
          hasMultiValues: set.size !== 1,
          deviatesFromHalf: set.size === 1 ? !set.has(0.5) : true,
          uniqueCount: set.size,
        };
      };

      try {
        const [pass1Hash, pass2Hash, constCheck] = await Promise.all([
          renderPass(),
          renderPass(),
          renderConst05(),
        ]);
        return {
          error: null,
          pass1Sha256: pass1Hash,
          pass2Sha256: pass2Hash,
          passesIdentical: pass1Hash === pass2Hash,
          constBufferMultiValueNoise: constCheck.hasMultiValues,
          constBufferDeviatesFrom05: constCheck.deviatesFromHalf,
          constBufferUniqueValues: constCheck.uniqueCount,
        };
      } catch (err) {
        return { error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { pass1Sha256?: string; passesIdentical?: boolean; constBufferMultiValueNoise?: boolean };
      if (!d.pass1Sha256) return "unavailable";
      return `${d.pass1Sha256.slice(0, 14)}… · deterministic=${d.passesIdentical} · noise=${d.constBufferMultiValueNoise}`;
    },
  };
