import type { ProbeDefinition } from "../../core/types";
import { getCfInnerSandbox } from "../sandbox";

export const probe: ProbeDefinition = {
    id: "cf:#23",
    code: "#23",
    vendor: "cf",
    category: "dom-layout",
    title: "10 组离屏 DOMRect 亚像素盒模型几何指纹",
    summary: "在 800×900 干净隔离文档内原样构造 fn_124567 10 个含小数边框/2D-3D transform/table/select/details/progress/button 元素并采 8 键 DOMRect",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=250 · 1 字段（10 × 8 浮点）",
    collect() {
      // Exact fn_124567@126302-127225 HTML/CSS rendered inside shared 800x900 clean Turnstile sandbox iframe
      const idoc = getCfInnerSandbox().doc;
      const ids = Array.from({ length: 10 }, (_, idx) => `_cf23_${idx}`);
      const container = idoc.createElement("div");
      try {
        container.style.cssText =
          "position:fixed;left:0;top:0;width:800px;height:900px;visibility:hidden;overflow:hidden";
        container.innerHTML =
          `<style>#${ids[6]},#${ids[7]},#${ids[8]},#${ids[9]}{position:absolute}` +
          `#${ids[7]},#${ids[8]},#${ids[9]}{margin-left:15.9099rem}` +
          `#${ids[0]}{border:2.715px solid green;padding:3.98px;margin-left:12.12px}` +
          `#${ids[1]}{border:2px solid purple;font-size:30px;margin-top:200px;-webkit-transform:skewY(23.1753218deg);-moz-transform:skewY(23.1753218deg);-ms-transform:skewY(23.1753218deg);-o-transform:skewY(23.1753218deg);transform:skewY(23.1753218deg)}` +
          `#${ids[2]}{border:2.89px solid orange;font-size:45px;transform:scale(100000000000000000000009999999999999.99,1.89);margin-top:50px}` +
          `#${ids[3]}{border:2px solid silver;transform:matrix(1.11,2.0001,-1.0001,1.009,150,94.4);-webkit-transform:matrix(.95559,2.13329,-.9842,.98423,150,95);-moz-transform:matrix(.66371,1.94587,-.6987,.98423,150,103.238);-ms-transform:matrix(.5478,1.94587,-.7383,.98423,150,100.569);-o-transform:matrix(.4623,1.83523,-.6734,.81231,150,99.324);position:absolute;margin-top:11.1331px;margin-left:12.1212px;padding:4.4545px;left:239.4141px;top:178.505px}` +
          `#${ids[4]}{border:2pt solid red;margin-left:42.395pt}caption{border:2px solid #8b0000;font-size:20.99px;margin-left:20.8px}` +
          `#${ids[5]}{border:2px solid #00008b;-webkit-transform:perspective(12890px) translateZ(101.5px);-moz-transform:perspective(12890px) translateZ(101.5px);-ms-transform:perspective(12890px) translateZ(101.5px);-o-transform:perspective(12890px) translateZ(101.5px);transform:perspective(12890px) translateZ(101.5px);padding:12px}` +
          `#${ids[6]}{margin-top:-350.552px;margin-left:.9099rem;border:2px solid #deb887}` +
          `#${ids[7]}{margin-top:-150.552px;border:2px solid #f4a460}` +
          `#${ids[8]}{margin-top:-110.552px;border:2px solid orchid}` +
          `#${ids[9]}{margin-top:-315.552px;border:2px solid #40e0d0}</style>` +
          `<div id=${ids[0]}>Ssss tttt</div>` +
          `<div id=${ids[1]}>TTTT tttt</div>` +
          `<div id=${ids[2]}>WW&nbsp&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; ssss tttt</div>` +
          `<div id=${ids[3]}>vvvv sssss ttttt tttt</div>` +
          `<table id=${ids[4]}><caption>ttttt cccc tttt<th>tttt hhhh<td>tttt bbbb</table>` +
          `<div id=${ids[5]}>ttttt pppp tttt tttt</div>` +
          `<div id=${ids[6]}><select><option>sss ooo</select></div>` +
          `<div id=${ids[7]}><details><summary>dddd ssss</summary></details></div>` +
          `<div id=${ids[8]}><progress value=49 max=100></progress></div>` +
          `<div id=${ids[9]}><button type=button></button></div>`;
        idoc.body.appendChild(container);

        const rects = Array.from({ length: 10 }, (_, i) => {
          const el = container.querySelector(`#${ids[i]}`);
          if (!el) return { missingIndex: i + 1 };
          const r = el.getBoundingClientRect();
          return {
            index: i,
            bottom: r.bottom,
            height: r.height,
            left: r.left,
            right: r.right,
            top: r.top,
            width: r.width,
            x: r.x,
            y: r.y,
          };
        });
        return { boxCount: rects.length, rects };
      } finally {
        container.remove();
      }
    },
    formatPreview(data) {
      const d = data as { rects?: Array<{ width?: number; height?: number }> };
      const r0 = d.rects?.[0];
      return `10 boxes · [0]=${r0?.width?.toFixed(3)}×${r0?.height?.toFixed(3)}`;
    },
  };
