import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";

export const probe: ProbeDefinition = {
    id: "cf:#33",
    code: "#33",
    vendor: "cf",
    category: "dom-layout",
    title: "动态 DOM/CSSOM LCA 求值与 8 项 W3C DOM 规范校验",
    summary: "原样执行 fn_774472 动态 DOM/sheet.insertRule/LCA 指令程序，并逐项运行 8 个 W3C DOM/CSSOM/MutationObserver/Shadow 规范测试",
    mode: "sync",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=107 · 2 字段（LCA + 8 项规范）",
    collect() {
      // Part 1: Exact fn_774472 embedded JSON program (4 nodes, 14 instructions incl. sheet.insertRule, 5 LCA pairs)
      const prog = {
        n: [
          { t: "div", e: "JUKr40", c: ["Pqgt70", "Pqgt71", "Pqgt72", "Pqgt73", "Pqgt74"] },
          { p: ".Pqgt72", t: "div", e: "JUKr41", c: ["Pqgt75", "Pqgt76"] },
          { p: ".Pqgt76", t: "div", e: "JUKr42", c: ["Pqgt77", "Pqgt78"] },
          { p: ".Pqgt78", t: "span", e: "JUKr43", c: ["Pqgt79", "Pqgt710"] },
        ],
        i: [
          { k: 0, v: ".Pqgt78 .Pqgt77{font-family:'IZdX72'}" },
          { k: 1, s: ".Pqgt71", v: "root" },
          { k: 0, v: ".Pqgt77{font-family:'IZdX73'}" },
          { k: 1, s: ".Pqgt75", v: "gnKKx20" },
          { k: 1, s: "#JUKr43", v: "gnKKx22" },
          { k: 2, s: ".Pqgt77" },
          { k: 1, s: ".Pqgt78", v: "gnKKx21" },
          { k: 0, v: ".Pqgt710{font-family:'IZdX75'}" },
          { k: 2, s: ".Pqgt75" },
          { k: 0, v: ".Pqgt76 .Pqgt75{font-family:'IZdX70'}" },
          { k: 0, v: ".Pqgt75{font-family:'IZdX71'}" },
          { k: 2, s: ".Pqgt72" },
          { k: 2, s: "#JUKr43" },
          { k: 0, v: ".Pqgt710 .Pqgt710{font-family:'IZdX74'}" },
        ],
        l: [
          { a: ".Pqgt77", b: ".Pqgt74" },
          { a: "#JUKr40", b: ".Pqgt710" },
          { a: "#JUKr42", b: "#JUKr42" },
          { a: ".Pqgt73", b: "#JUKr42" },
          { a: "#JUKr41", b: ".Pqgt73" },
        ],
      };

      const wrapper = document.createElement("div");
      wrapper.style.display = "none";
      const styleEl = document.createElement("style");
      wrapper.appendChild(styleEl);
      document.body.appendChild(wrapper);

      const findLCA = (a: Element | null, b: Element | null): Element | null => {
        if (!a || !b) return null;
        const anc = new Set<Node>();
        let cur: Node | null = a;
        while (cur) {
          anc.add(cur);
          cur = cur.parentNode;
        }
        cur = b;
        while (cur) {
          if (anc.has(cur)) return cur as Element;
          cur = cur.parentNode;
        }
        return null;
      };

      let lcaConcat = "";
      try {
        for (const spec of prog.n) {
          const el = document.createElement(spec.t);
          el.id = spec.e;
          el.className = spec.c.join(" ");
          el.appendChild(document.createTextNode("tzXzSj0"));
          const parent = spec.p ? wrapper.querySelector(spec.p) : wrapper;
          (parent || wrapper).appendChild(el);
        }

        const sheet = styleEl.sheet;
        for (const instr of prog.i) {
          if (instr.k === 0 && sheet && instr.v) {
            try {
              sheet.insertRule(instr.v, sheet.cssRules.length);
            } catch {
              // ignore
            }
          } else if (instr.k === 1 && instr.s && instr.v !== undefined) {
            const target = wrapper.querySelector(instr.s);
            if (target) target.setAttribute("title", instr.v);
          } else if (instr.k === 2 && instr.s) {
            const target = wrapper.querySelector(instr.s);
            if (target?.firstChild && target.firstChild.nodeType === Node.TEXT_NODE) {
              (target.firstChild as Text).appendData("&lt;&gt;");
            }
          }
        }

        lcaConcat = prog.l
          .map(({ a, b }) => {
            const ea = wrapper.querySelector(a);
            const eb = wrapper.querySelector(b);
            return findLCA(ea, eb)?.getAttribute("title") || "";
          })
          .join("");
      } finally {
        wrapper.remove();
      }

      // Part 2: Exact 8 W3C DOM/CSSOM compliance checks (fn_580629 .. fn_660650 verbatim)
      const runCheck = (name: string, fn: () => boolean) => {
        try {
          return { name, pass: Boolean(fn()) };
        } catch (err) {
          return { name, pass: false, error: safeErrorMessage(err) };
        }
      };

      const checks = [
        // [0] fn_580629: DocumentFragment + section/div/span class descendant query + insertBefore live reorder
        runCheck("descendant_selector", () => {
          const cls = "_0131de060a2cb6a9961a8b16";
          const frag = document.createDocumentFragment();
          const sec = document.createElement("section");
          const div = document.createElement("div");
          const sp1 = document.createElement("span");
          const sp2 = document.createElement("span");
          const sp3 = document.createElement("span");
          sp1.className = cls;
          sp2.className = cls;
          sp3.className = cls;
          frag.appendChild(sec);
          sec.appendChild(div);
          div.appendChild(sp1);
          div.appendChild(sp2);
          sp2.appendChild(sp3);
          const before = frag.querySelectorAll(`section .${cls}`);
          if (before.length !== 3 || before[0] !== sp1 || before[1] !== sp2 || before[2] !== sp3) {
            return false;
          }
          div.insertBefore(sp2, sp1);
          const after = frag.querySelectorAll(`section .${cls}`);
          return (
            after.length === 3 &&
            after[0] === sp2 &&
            after[1] === sp3 &&
            after[2] === sp1 &&
            div.children.length === 2 &&
            div.children[0] === sp2 &&
            div.children[1] === sp1
          );
        }),
        // [1] fn_4629: div/span multi-branch tree traversal, contains, reparenting via appendChild
        runCheck("div_span_traversal", () => {
          const root = document.createElement("div");
          const d1 = document.createElement("div");
          const d2 = document.createElement("div");
          const d3 = document.createElement("div");
          const s1 = document.createElement("span");
          const s2 = document.createElement("span");
          const s3 = document.createElement("span");
          root.appendChild(d1);
          root.appendChild(d2);
          d1.appendChild(d3);
          d3.appendChild(s1);
          d2.appendChild(s2);
          d2.appendChild(s3);
          if (!root.contains(s1) || s1.parentNode !== d3 || s3.previousSibling !== s2) {
            return false;
          }
          d2.appendChild(d3);
          return (
            d3.parentNode === d2 &&
            d3.previousSibling === s3 &&
            !d1.contains(s1) &&
            d2.contains(s1)
          );
        }),
        // [2] fn_723034: insertAdjacentHTML("beforeend", "<span>&lt;</span>") + appendData("&lt;")
        runCheck("insertAdjacentHTML_entities", () => {
          const d = document.createElement("div");
          d.insertAdjacentHTML("beforeend", "<span>&lt;</span>");
          const sp = d.firstChild;
          if (!sp || sp.childNodes.length !== 1) return false;
          const txt = sp.firstChild as Text | null;
          if (!txt || txt.nodeType !== Node.TEXT_NODE || txt.data !== "<") return false;
          txt.appendData("&lt;");
          return (txt.data as string) === "<&lt;" && sp.childNodes.length === 1 && sp.firstChild === txt;
        }),
        // [3] fn_138141: <style> sheet.insertRule custom property inheritance + override + deleteRule fallback
        runCheck("css_var_inheritance", () => {
          const box = document.createElement("div");
          box.hidden = true;
          const parentSpan = document.createElement("span");
          parentSpan.id = "_606d6b2d79b1a2c355cd464f";
          const childSpan = document.createElement("span");
          const st = document.createElement("style");
          parentSpan.appendChild(childSpan);
          box.appendChild(parentSpan);
          box.appendChild(st);
          document.body.appendChild(box);
          const prop = "--_8bc3c05119a3aac98d19fa59";
          try {
            const sh = st.sheet!;
            sh.insertRule(`#${parentSpan.id}{${prop}:1}`, 0);
            sh.insertRule(`#${parentSpan.id} span{${prop}:2}`, 1);
            const vParent = window.getComputedStyle(parentSpan).getPropertyValue(prop).trim();
            const vChildBefore = window.getComputedStyle(childSpan).getPropertyValue(prop).trim();
            sh.deleteRule(1);
            const vChildAfter = window.getComputedStyle(childSpan).getPropertyValue(prop).trim();
            return vParent === "1" && vChildBefore === "2" && vChildAfter === "1";
          } finally {
            box.remove();
          }
        }),
        // [4] fn_206850: document.createRange() live boundary updates across splitText(2) & normalize()
        runCheck("document_createRange", () => {
          const d = document.createElement("div");
          const t = document.createTextNode("abcdef");
          d.appendChild(t);
          const r = document.createRange();
          r.setStart(t, 3);
          r.setEnd(t, 5);
          const right = t.splitText(2);
          const afterSplitOk =
            t.nextSibling === right &&
            r.startContainer === right &&
            r.startOffset === 1 &&
            r.endContainer === right &&
            r.endOffset === 3 &&
            r.toString() === "de";
          d.normalize();
          const afterNormOk =
            d.firstChild === t &&
            t.nextSibling === null &&
            r.startContainer === t &&
            r.startOffset === 3 &&
            r.endContainer === t &&
            r.endOffset === 5 &&
            r.toString() === "de";
          return afterSplitOk && afterNormOk;
        }),
        // [5] fn_657111: table vs div insertAdjacentHTML("beforeend", "<tr><td>x</td></tr>")
        runCheck("table_implicit_tbody", () => {
          const tbl = document.createElement("table");
          const div = document.createElement("div");
          tbl.insertAdjacentHTML("beforeend", "<tr><td>x</td></tr>");
          div.insertAdjacentHTML("beforeend", "<tr><td>x</td></tr>");
          const tbody = tbl.firstChild as Element | null;
          const tr = tbody?.firstChild as Element | null;
          const td = tr?.firstChild as Element | null;
          const divText = div.firstChild as Text | null;
          return (
            tbody !== null &&
            tbody.localName === "tbody" &&
            tbody.nextSibling === null &&
            tr !== null &&
            tr.localName === "tr" &&
            td !== null &&
            td.localName === "td" &&
            td.textContent === "x" &&
            divText !== null &&
            divText.nodeType === Node.TEXT_NODE &&
            divText.data === "x" &&
            divText.nextSibling === null
          );
        }),
        // [6] fn_562209: real MutationObserver with subtree/attributes/characterData/childList + takeRecords()
        runCheck("mutation_observer_api", () => {
          const root = document.createElement("div");
          const d1 = document.createElement("div");
          const d2 = document.createElement("div");
          const sp = document.createElement("span");
          const txt = document.createTextNode("before");
          root.appendChild(d1);
          root.appendChild(d2);
          d2.appendChild(sp);
          sp.appendChild(txt);
          const attrName = "data-_f4bf8aa901a323607cd49801";
          sp.setAttribute(attrName, "1");
          const mo = new MutationObserver(() => {});
          try {
            mo.observe(root, {
              subtree: true,
              attributes: true,
              attributeOldValue: true,
              characterData: true,
              characterDataOldValue: true,
              childList: true,
            });
            sp.setAttribute(attrName, "2");
            txt.appendData("-observer");
            d1.appendChild(sp);
            const recs = mo.takeRecords();
            if (recs.length !== 4) return false;
            const [rAttr, rChar, rRem, rAdd] = recs;
            return (
              rAttr.type === "attributes" &&
              rAttr.target === sp &&
              rAttr.attributeName === attrName &&
              rAttr.oldValue === "1" &&
              rChar.type === "characterData" &&
              rChar.target === txt &&
              rChar.oldValue === "before" &&
              rRem.type === "childList" &&
              rRem.target === d2 &&
              rRem.removedNodes.length === 1 &&
              rRem.removedNodes[0] === sp &&
              rAdd.type === "childList" &&
              rAdd.target === d1 &&
              rAdd.addedNodes.length === 1 &&
              rAdd.addedNodes[0] === sp &&
              mo.takeRecords().length === 0
            );
          } finally {
            mo.disconnect();
          }
        }),
        // [7] fn_660650: Closed Shadow DOM button event propagation for both composed:false and composed:true
        runCheck("closed_shadow_composed_bubble", () => {
          const host = document.createElement("div");
          const sr = host.attachShadow({ mode: "closed" });
          const btn = document.createElement("button");
          sr.appendChild(btn);
          const evName = "_5bc5c3780cedabf6618827a8";
          const counts = { shadow: 0, host: 0 };
          sr.addEventListener(evName, () => {
            counts.shadow++;
          });
          host.addEventListener(evName, () => {
            counts.host++;
          });
          btn.dispatchEvent(new Event(evName, { bubbles: true, composed: false }));
          const firstOk = counts.shadow === 1 && counts.host === 0;
          btn.dispatchEvent(new Event(evName, { bubbles: true, composed: true }));
          return firstOk && counts.shadow === 2 && counts.host === 1 && host.shadowRoot === null;
        }),
      ];

      return {
        lcaConcat,
        w3cPassed: checks.filter((c) => c.pass).length,
        w3cTotal: checks.length,
        w3cChecks: checks,
      };
    },
    formatPreview(data) {
      const d = data as { lcaConcat?: string; w3cPassed?: number; w3cTotal?: number };
      return `LCA="${d.lcaConcat}" · W3C=${d.w3cPassed}/${d.w3cTotal}`;
    },
  };
