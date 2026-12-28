import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

const AUDIO_MIMES_8 = [
  'audio/mp4; codecs="mp4a.40.2"',
  'audio/mp4; codecs="ac-3"',
  'audio/mp4; codecs="ec-3"',
  'audio/mp4; codecs="opus"',
  'audio/webm; codecs="opus"',
  'audio/webm; codecs="vorbis"',
  'audio/ogg; codecs="vorbis"',
  'audio/ogg; codecs="flac"',
] as const;

const VIDEO_MIMES_10 = [
  'video/mp4; codecs="avc1.42E01E"',
  'video/mp4; codecs="avc1.4D401E"',
  'video/mp4; codecs="avc1.64001E"',
  'video/mp4; codecs="hev1.1.6.L93.B0"',
  'video/mp4; codecs="av01.0.01M.08"',
  'video/mp4; codecs="vp09.00.10.08"',
  'video/webm; codecs="vp8"',
  'video/webm; codecs="vp09.00.10.08"',
  'video/webm; codecs="av01.0.01M.08"',
  'video/ogg; codecs="theora"',
] as const;

export const probe: ProbeDefinition = {
    id: "cf:#25",
    code: "#25",
    vendor: "cf",
    category: "graphics-media",
    title: "WebRTC 编解码、ICE/SDP 收集与媒体解码能力",
    summary: "采集 RTCRtpReceiver 音视频编解码表、本地 RTCPeerConnection ICE 候选与 SDP、8 音频/10 视频 MediaSource 与 decodingInfo 位掩码",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=8 · 17 字段",
    timeoutMs: 4000,
    async collect() {
      const audioCodecs =
        typeof RTCRtpReceiver !== "undefined" &&
        typeof RTCRtpReceiver.getCapabilities === "function"
          ? (RTCRtpReceiver.getCapabilities("audio")?.codecs || []).map(
              (c) => `${c.mimeType}/${c.clockRate}${c.sdpFmtpLine ? `;${c.sdpFmtpLine}` : ""}`
            )
          : [];
      const videoCodecs =
        typeof RTCRtpReceiver !== "undefined" &&
        typeof RTCRtpReceiver.getCapabilities === "function"
          ? (RTCRtpReceiver.getCapabilities("video")?.codecs || []).map(
              (c) => `${c.mimeType}${c.sdpFmtpLine ? `;${c.sdpFmtpLine}` : ""}`
            )
          : [];

      // MediaSource.isTypeSupported
      const mseAudio = AUDIO_MIMES_8.map((m) =>
        typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(m) ? 1 : 0
      );
      const mseVideo = VIDEO_MIMES_10.map((m) =>
        typeof MediaSource !== "undefined" && MediaSource.isTypeSupported(m) ? 1 : 0
      );

      // navigator.mediaCapabilities.decodingInfo bitmask (exact fn_543915 + fn_501271)
      const queryMask = async (type: "audio" | "video", contentType: string): Promise<number> => {
        if (!navigator.mediaCapabilities?.decodingInfo) return 0;
        try {
          const cfg: MediaDecodingConfiguration =
            type === "audio"
              ? { type: "file", audio: { contentType, channels: "2", bitrate: 128000, samplerate: 48000 } }
              : {
                  type: "file",
                  video: {
                    contentType,
                    width: 1920,
                    height: 1080,
                    bitrate: 2646242,
                    framerate: "25" as unknown as number,
                  },
                };
          const info = await navigator.mediaCapabilities.decodingInfo(cfg);
          return (info.supported ? 1 : 0) | (info.smooth ? 2 : 0) | (info.powerEfficient ? 4 : 0);
        } catch {
          return 0;
        }
      };
      const [mcAudio, mcVideo] = await Promise.all([
        Promise.all(AUDIO_MIMES_8.map((m) => queryMask("audio", m))),
        Promise.all(VIDEO_MIMES_10.map((m) => queryMask("video", m))),
      ]);

      // Exact fn_794039 RTCPeerConnection ICE/SDP gathering (STUN servers + poolSize=1 + offerToReceive*)
      let rtcStatus = "unavailable";
      let iceCandidates: Array<{ candidate: string; elapsedMs: number }> = [];
      let sdpLength = 0;
      let sdpPreview = "";
      let sdpFull = "";
      let iceGatheringState = "unknown";
      let firstCandidateMs: number | null = null;
      let totalIceMs = 0;
      let rtcError: string | null = null;

      if (typeof RTCPeerConnection !== "undefined") {
        rtcStatus = "enabled";
        const pc = new RTCPeerConnection({
          iceCandidatePoolSize: 1,
          iceServers: [
            { urls: "stun:stun.cloudflare.com:3478" },
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun1.l.google.com:19302" },
          ],
        });
        const t0 = Date.now();
        try {
          pc.createDataChannel("");
          await new Promise<void>((resolve) => {
            let done = false;
            const finish = () => {
              if (done) return;
              done = true;
              window.clearTimeout(timer);
              resolve();
            };
            const timer = window.setTimeout(finish, 500);
            pc.addEventListener("icegatheringstatechange", () => {
              if (pc.iceGatheringState === "complete") finish();
            });
            pc.addEventListener("icecandidate", (ev) => {
              if (ev.candidate && ev.candidate.candidate) {
                const dt = Date.now() - t0;
                if (firstCandidateMs === null) firstCandidateMs = dt;
                iceCandidates.push({ candidate: ev.candidate.candidate, elapsedMs: dt });
              } else if (!ev.candidate) {
                finish();
              }
            });
            pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true })
              .then((offer) => pc.setLocalDescription(offer))
              .catch((err) => {
                rtcError = safeErrorMessage(err);
                finish();
              });
          });
          totalIceMs = Date.now() - t0;
          iceGatheringState = pc.iceGatheringState;
          const sdp = pc.localDescription?.sdp || "";
          sdpLength = sdp.length;
          sdpPreview = sdp.slice(0, 320);
          sdpFull = sdp;
        } catch (err) {
          rtcError = safeErrorMessage(err);
        } finally {
          try {
            pc.close();
          } catch {
            // ignore
          }
        }
      }

      // Exact fn_648523 + fn_57507 canvas.captureStream(0) float-precision constraint test ([16])
      let captureStreamConstraintOk: boolean | null = null;
      try {
        const c = document.createElement("canvas");
        const csFn = (c as HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream }).captureStream;
        if (typeof csFn === "function") {
          c.width = 16;
          c.height = 16;
          c.getContext("2d");
          const stream = csFn.call(c, 0);
          const track = stream.getVideoTracks()[0];
          if (
            track &&
            typeof track.applyConstraints === "function" &&
            typeof track.getConstraints === "function"
          ) {
            try {
              const exactRatio =
                "1.00000000000000011102230246251565404236316680908203125" +
                "0".repeat(796) +
                "1";
              await track.applyConstraints({
                mandatory: { maxAspectRatio: exactRatio },
              } as unknown as MediaTrackConstraints);
              const ar = track.getConstraints().aspectRatio;
              const maxVal =
                ar && typeof ar === "object"
                  ? (ar as { max?: number }).max
                  : (ar as number | undefined);
              if (maxVal === 1 || maxVal === 1.0000000000000002) {
                captureStreamConstraintOk = maxVal > 1;
              }
            } finally {
              track.stop();
            }
          }
        }
      } catch {
        captureStreamConstraintOk = null;
      }

      return {
        rtcStatus,
        rtcError,
        audioCodecCount: audioCodecs.length,
        videoCodecCount: videoCodecs.length,
        audioCodecs,
        videoCodecs,
        iceCandidateCount: iceCandidates.length,
        firstCandidateMs,
        totalIceMs,
        iceGatheringState,
        iceCandidates,
        sdpLength,
        sdpPreview,
        sdp: sdpFull,
        mediaVectors4: {
          mseAudio8: mseAudio,
          mseVideo10: mseVideo,
          decodingInfoAudio8: mcAudio,
          decodingInfoVideo10: mcVideo,
        },
        captureStreamConstraintOk,
      };
    },
    formatPreview(data) {
      const d = data as {
        audioCodecCount?: number;
        videoCodecCount?: number;
        iceCandidateCount?: number;
        iceGatheringState?: string;
      };
      return `codecs=${d.audioCodecCount}a/${d.videoCodecCount}v · ICE=${d.iceCandidateCount} (${d.iceGatheringState})`;
    },
  };
