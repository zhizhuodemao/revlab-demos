import type { ProbeDefinition } from "../../core/types";

export const probe: ProbeDefinition = {
    id: "cf:#18",
    code: "#18",
    vendor: "cf",
    category: "browser-timing",
    title: "window.name 可写性、文档集合计数与事件属性类型",
    summary: "测试 window.name 改写回读、links/images/forms/cookie 长度，以及 6 个 document.on* 事件句柄 typeof（真实浏览器为 object）",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=180 · 5 字段",
    collect() {
      try {
        const origName = window.name;
        window.name = "";
        const readBackName = window.name;
        window.name = origName;

        const counts = [
          document.links ? document.links.length : false,
          document.images ? document.images.length : false,
          document.forms ? document.forms.length : false,
          document.cookie !== undefined ? document.cookie.length : false,
        ];
        const eventHandlerTypes = {
          onchange: typeof document.onchange,
          onclick: typeof document.onclick,
          onmouseover: typeof document.onmouseover,
          onmouseout: typeof document.onmouseout,
          onkeydown: typeof document.onkeydown,
          onload: typeof document.onload,
        };
        const hasTitle = document.title !== undefined && document.title.length > 0;
        return {
          windowNameReadBack: readBackName,
          collectionLengths: counts,
          eventHandlerTypes,
          hasNonEmptyTitle: hasTitle,
          error: null,
        };
      } catch (err) {
        return { error: String(err) };
      }
    },
    formatPreview(data) {
      const d = data as { collectionLengths?: unknown[]; hasNonEmptyTitle?: boolean };
      return `counts=${JSON.stringify(d.collectionLengths)} · title=${d.hasNonEmptyTitle}`;
    },
  };
