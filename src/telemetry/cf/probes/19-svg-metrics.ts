import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage, sha256Hex } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#19",
    code: "#19",
    vendor: "cf",
    category: "style-audio-fonts",
    title: "离屏 SVG Emoji 与文本几何 4 项 SHA-256 指纹",
    summary: "在离屏 iframe 渲染 4 条 Emoji + 15 条 serif SVG <text>，计算 getExtentOfChar/getComputedTextLength/getBBox 与卸载后文本长度的 4 项 SHA-256",
    mode: "async-serial",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=229 · 6 字段",
    timeoutMs: 4000,
    async collect() {
      if (typeof String.fromCodePoint !== "function") {
        return { capabilityError: "missing_fromCodePoint" };
      }
      const wrapper = document.createElement("div");
      wrapper.style.cssText =
        "position:absolute;left:-10000px;top:0;width:100vw;height:100vh;visibility:hidden;pointer-events:none;";
      const iframe = document.createElement("iframe");
      iframe.style.cssText = "width:100%;height:100%;border:0;";
      wrapper.appendChild(iframe);
      document.body.appendChild(wrapper);

      try {
        const idoc = iframe.contentDocument!;
        idoc.open();
        idoc.write("<!doctype html><html><body></body></html>");
        idoc.close();

        const svgNS = "http://www.w3.org/2000/svg";
        const svg = idoc.createElementNS(svgNS, "svg");
        const g = idoc.createElementNS(svgNS, "g");
        svg.appendChild(g);

        const emojis = ["😀", "👩‍❤️‍💋‍👨", "👨‍👩‍👧‍👦", "👨‍👩‍👦"];
        const textNodes: SVGTextElement[] = [];

        for (const em of emojis) {
          const t = idoc.createElementNS(svgNS, "text");
          t.setAttribute("x", "32");
          t.setAttribute("y", "32");
          // Note: CSSOM ignores "!important" in style property assignment, matching real Chrome behavior
          t.style.fontSize = "150px !important";
          t.style.transform = "scale(1.000998)";
          t.textContent = em;
          g.appendChild(t);
          textNodes.push(t);
        }

        const svgHexStrings15 = [
          "dc7c811b9561739d9b75bb3e9e1715970a868834e62251b0b9ca02e74d0f42c9",
          "cab2644828bcc1f220612fde559864da2c5bf0c6eebdcadbb4a4c88c9fcf3927",
          "37290d74ac4d186e3a8e5785d259d2ec04fac91ae28092e7620ec8bc99e830aa",
          "6201111b83a0cb5b0922cb37cc442b9a40e24e3b1ce100a4bb204f4c63fd2ac0",
          "e4d14bef7aa0668546bc69bf39adce5193e7e0006b24bfc81feed38693f38ae7",
          "10b8ecc0d7ffa69355fc2ad96eae450ee66556bf2f10dba7dc85a2fbcddcdea1",
          "bb8c8605c55dcc2d650e87ecb9fb01b1c2a95e0fd8e03e2c87c2cf5ebeaf3b0b",
          "935f68319d4f227e02bfd54a0ddf85b8a242e42a4277aa5ef5eaab691710924e",
          "bb0347a468d97e98a9c00e37cebec1ab930f6f1221cae0f1fbb92b07e1900ba2",
          "aa9e9b5c907d50feb410f2a84e81ab72c5ae6724d57ccc53650f9361d33dc734",
          "1eb79602411ef02cf6fe117897015fff89f80face4eccd50425c45149b148408",
          "9c19636ddea25f0a13357d01c0aef27a4eb4c7f8cbaf2be35f272273572ce2e5",
          "00e13ed7af55b27622f1d6eab5bec0147e68efe28dc2b12461117afa1a5ed40e",
          "10c22bcf4c768b515be4e94bcafc71bf3e8fb5f70b2584bcc8c7533217f2e7f9",
          "79adb2a2fce5c6ba215fe5f27f532d4e7edbac4b6a5e09e1ef3a08084a904621",
        ];

        for (const str of svgHexStrings15) {
          const t = idoc.createElementNS(svgNS, "text");
          t.setAttribute("x", "32");
          t.setAttribute("y", "32");
          t.style.font = "italic 150px serif";
          t.style.transform = "scale(1.000998)";
          t.textContent = str;
          g.appendChild(t);
          textNodes.push(t);
        }

        idoc.body.appendChild(svg);

        // 1. First emoji getExtentOfChar(0) sum
        const ext = textNodes[0].getExtentOfChar(0);
        const extentSum =
          (Number.isNaN(ext.x) ? 0 : ext.x) +
          (Number.isNaN(ext.y) ? 0 : ext.y) +
          (Number.isNaN(ext.width) ? 0 : ext.width) +
          (Number.isNaN(ext.height) ? 0 : ext.height);

        // 2. Unique getComputedTextLength() sum * 1e-5
        const uniqueLengths = new Set<number>();
        for (const tn of textNodes) uniqueLengths.add(tn.getComputedTextLength());
        let lenSum = 0;
        for (const v of uniqueLengths) lenSum += v;
        const scaledLengthSum = lenSum * 0.00001;

        // 3. <g> getBBox() abs sum
        const bbox = g.getBBox();
        const bboxAbsSum =
          Math.abs(bbox.x) +
          Math.abs(bbox.y) +
          Math.abs(bbox.width) +
          Math.abs(bbox.height);

        // Unmount before 4th measurement (returns 0 -> SHA-256("0"))
        wrapper.remove();
        const detachedLen = textNodes[0].getComputedTextLength();

        const [hExtent, hLengths, hBbox, hDetached] = await Promise.all([
          sha256Hex(String(extentSum)),
          sha256Hex(String(scaledLengthSum)),
          sha256Hex(String(bboxAbsSum)),
          sha256Hex(String(detachedLen)),
        ]);

        return {
          rawMetrics: {
            extentSum,
            scaledLengthSum,
            bboxAbsSum,
            detachedLen,
          },
          hashes: {
            extentSha256: hExtent,
            textLengthsSha256: hLengths,
            bboxSha256: hBbox,
            detachedSha256: hDetached,
          },
          error: null,
        };
      } catch (err) {
        wrapper.remove();
        return { error: safeErrorMessage(err) };
      }
    },
    formatPreview(data) {
      const d = data as { hashes?: { extentSha256?: string; detachedSha256?: string } };
      return d.hashes
        ? `ext=${d.hashes.extentSha256?.slice(0, 12)}… · detached=${d.hashes.detachedSha256?.slice(0, 10)}…`
        : "error";
    },
  };
