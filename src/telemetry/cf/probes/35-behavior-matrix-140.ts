import type { ProbeDefinition } from "../../core/types";
import { safeErrorMessage } from "../../core/utils";
import { getCfInnerSandbox } from "../sandbox";

export const probe: ProbeDefinition = {
    id: "cf:#35",
    code: "#35",
    vendor: "cf",
    category: "runtime-matrices",
    title: "JS/HTML 规范行为矩阵与 WebAuthn 6 项客户端能力",
    summary: "执行 JS 类型强转/DOMParser/DOM 异常边界规范测试、Blob 换行符检测，及 PublicKeyCredential.getClientCapabilities() 6 项能力向量",
    mode: "async-pool",
    fidelity: "exact",
    sourceRef: "inner-fo-2 · tag=29 · 7 字段（140 项矩阵 + WebAuthn）",
    timeoutMs: 3500,
    async collect() {
      // Exact fn_81912: compare native vs transparent Blob endings ("a\nb" vs "ab")
      const nativeNewlineSize = new Blob(["a\nb"], { endings: "native" }).size;
      const transparentNewlineSize = new Blob(["a\nb"], { endings: "transparent" }).size;
      const baselineAbSize = new Blob(["ab"]).size;
      const isWindowsCrlf =
        nativeNewlineSize !== transparentNewlineSize && nativeNewlineSize > baselineAbSize + 1;

      type JsCheckRes = { name: string; value?: unknown; error?: string };
      type DomCheckRes = { name: string; code: number; actual: string };

      const safeTest = (name: string, fn: () => unknown): (() => JsCheckRes) => () => {
        try {
          return { name, value: fn() };
        } catch (err) {
          return { name, error: safeErrorMessage(err) };
        }
      };

      const expectBool = (name: string, fn: () => boolean): (() => DomCheckRes) => () => {
        try {
          return { name, code: fn() === true ? 1 : 0, actual: "ok" };
        } catch (err) {
          return { name, code: -1, actual: safeErrorMessage(err) };
        }
      };

      const expectDomException = (
        name: string,
        expectedErrName: string,
        fn: () => void
      ): (() => DomCheckRes) => () => {
        try {
          fn();
          return { name, code: 0, actual: "no_throw" };
        } catch (err) {
          if (err instanceof DOMException) {
            return {
              name,
              code: err.name === expectedErrName ? 1 : 0,
              actual: err.name,
            };
          }
          return { name, code: -1, actual: safeErrorMessage(err) };
        }
      };

      // Runtime coercion helpers to execute exact JS abstract equality without TS literal-check errors
      // eslint-disable-next-line eqeqeq
      const eq = (a: unknown, b: unknown) => (a as any) == (b as any);
      const seq = (a: unknown, b: unknown) => a === b;
      const not = (a: unknown) => !a;
      const bool = (a: unknown) => !!a;

      // Full 120-item JS coercion, host & HTML serialization checks (rawIdx 0..119) executed in shuffled order
      const jsAndHtmlTasks: Array<() => JsCheckRes> = [
        // 0..65: JS syntax & coercion
        safeTest("000_loose_eq_1", () => eq("1", 1)),
        safeTest("001_strict_neq_1", () => !seq("1", 1)),
        safeTest("002_strict_eq_1", () => seq(1, 1)),
        safeTest("003_5e_minus_7_not_dec", () => !eq("" + 5e-7, "0.0000005")),
        safeTest("004_5e_minus_7_eq_str", () => eq(5e-7, "" + 5e-7)),
        safeTest("005_5e_minus_7_not_strict_dec", () => !seq("0.0000005", "" + 5e-7)),
        safeTest("006_5e_minus_7_strict", () => seq("5e-7", "" + 5e-7)),
        safeTest("007_5e_minus_7_loose", () => eq("" + 5e-7, "5e-7")),
        safeTest("008_5e25_not_dec", () => !eq("" + 5e25, "50000000000000000000000000")),
        safeTest("009_5e25_eq_num", () => eq("" + 5e25, 5e25)),
        safeTest("010_5e25_strict", () => seq("5e+25", "" + 5e25)),
        safeTest("011_5e25_loose", () => eq("5e+25", "" + 5e25)),
        safeTest("012_parseInt_5e25_12", () => parseInt(String(5e25), 12) === 5),
        safeTest("013_div_zero_inf", () => "" + 1 / 0 === "Infinity"),
        safeTest("014_div_inf_zero", () => eq("" + 1 / Infinity, 0)),
        safeTest("015_batman_nan", () => Array(16).join(String(NaN)) + " Batman!" === "NaN".repeat(15) + " Batman!"),
        safeTest("016_plus_arr_nan", () => "" + Number(([] as unknown as string) + undefined) === "NaN"),
        safeTest("017_nan_neq_nan", () => !seq(NaN, NaN)),
        safeTest("018_true_neq_arr", () => !eq(true, []) && !eq([], true)),
        safeTest("019_arr_eq_false", () => eq([], false)),
        safeTest("020_arr_eq_not_arr", () => eq([], not([]))),
        safeTest("021_arr_eq_not_arr_2", () => eq([], not([]))),
        safeTest("022_false_eq_not_arr", () => eq(false, not([]))),
        safeTest("023_bool_str_loose", () => eq(bool("false"), bool("true"))),
        safeTest("024_bool_str_strict", () => seq(bool("true"), bool("false"))),
        safeTest("025_baNaNa", () => "b" + "a" + +"a" + "a" === "baNaNa"),
        safeTest("026_fooNaN", () => "fooNaN" === "foo" + +"bar"),
        safeTest("027_jsfuck_fail", () => {
          // eslint-disable-next-line no-eval
          return (0, eval)('(![]+[])[+[]]+(![]+[])[+!+[]]+([![]]+[][[]])[+!+[]+[+[]]]+(![]+[])[!+[]+!+[]] === "fail"');
        }),
        safeTest("028_document_all_instanceof", () => document.all instanceof Object),
        safeTest("029_zero_eq_arr", () => eq(0, [])),
        safeTest("030_arr_eq_empty", () => eq([], "")),
        safeTest("031_arr_empty_str", () => eq([""], "")),
        safeTest("032_arr_null_empty", () => eq([null], "")),
        safeTest("033_arr_null_zero", () => eq([null], 0)),
        safeTest("034_empty_arr_undef", () => eq("", [undefined])),
        safeTest("035_arr_undef_zero", () => eq([undefined], 0)),
        safeTest("036_nested_arr_zero", () => eq([[]], 0)),
        safeTest("037_empty_nested_arr", () => eq("", [[]])),
        safeTest("038_deep_arr_empty", () => eq("", [[[[[[]]]]]])),
        safeTest("039_sparse_arr_neq_zero", () => !eq(0, [[[[[[]], , ]]]])),
        safeTest("040_number_undef_nan", () => !seq(Number(undefined), NaN)),
        safeTest("041_parseInt_fv_16", () => parseInt("f*v", 16) === 15),
        safeTest("042_parseInt_inf_10", () => !seq(parseInt("Infinity", 10), NaN)),
        safeTest("043_parseInt_inf_18", () => !seq(parseInt("Infinity", 18), NaN)),
        safeTest("044_parseInt_inf_19_23", () => parseInt("Infinity", 19) === parseInt("Infinity", 23)),
        safeTest("045_parseInt_inf_10_b", () => !seq(parseInt("Infinity", 10), NaN)),
        safeTest("046_parseInt_inf_29_30", () => !(parseInt("Infinity", 29) === parseInt("Infinity", 30))),
        safeTest("047_parseInt_inf_24_23", () => !(parseInt("Infinity", 24) === parseInt("Infinity", 23))),
        safeTest("048_parseInt_null_24", () => parseInt(String(null), 24) === 23),
        safeTest("049_parseInt_06", () => !(parseInt("06") === 0)),
        safeTest("050_big_int_precision", () => 10000000000000000 === 10000000000000000 + 1),
        safeTest("051_big_float_precision", () => !(10000000000000002 + 1.1 === 10000000000000000 + 1.1)),
        safeTest("052_const_true", () => true),
        safeTest("053_typeof_nan", () => typeof NaN === "number"),
        safeTest("054_typeof_inf", () => typeof Infinity === "number"),
        safeTest("055_unary_signs_zero", () => {
          // eslint-disable-next-line no-eval
          return (0, eval)("(+ + +1 + - + - + -1) === 0");
        }),
        safeTest("056_parseInt_5e_minus_7", () => parseInt(String(5e-7), 10) === 5),
        safeTest("057_banana_nan_slice", () => ("b" + "a" + +"n" + "a").toLowerCase().slice(2, 5) === ("" + +NaN).toLowerCase()),
        safeTest("058_arr_plus_arr", () => "" === String([] as unknown as string) + String([] as unknown as string)),
        safeTest("059_arr_plus_obj", () => ([] as unknown as string) + ({} as unknown as string) === "[object Object]"),
        safeTest("060_float_01_plus_02", () => !(0.1 + 0.2 === 0.3)),
        safeTest("061_const_true_2", () => true),
        safeTest("062_math_max_empty", () => "" + Math.max() === "-Infinity"),
        safeTest("063_neg_math_min_eq_max", () => "" + (0 - Math.min()) === "" + Math.max()),
        safeTest("064_stateful_toString", () => {
          // eslint-disable-next-line no-eval
          const o = window.eval("0, { i: 1, toString: function(){return this.i++;}}");
          return o == 1 && o == 2 && o == 3;
        }),
        safeTest("065_mod_float_diff", () => !(13.14 % 5 === 3.14 % 5)),
        // 66..119: host, DOM & HTML serialization (exact fn_71760 .. fn_473119)
        safeTest("066_plugins_getter_charCode", () => {
          const g = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(navigator), "plugins")?.get;
          return g ? JSON.stringify(g.toString()).charCodeAt(2) : 0;
        }),
        safeTest("067_typeof_module", () => window.eval("typeof module")),
        safeTest("068_typeof_global", () => window.eval("typeof global")),
        safeTest("069_typeof_window", () => typeof window),
        safeTest("070_typeof_document", () => typeof window !== "undefined" ? typeof window.document : false),
        safeTest("071_typeof_process", () => typeof window !== "undefined" ? typeof (window as unknown as Record<string, unknown>).process : false),
        safeTest("072_process_env", () => {
          const proc = (window as unknown as { process?: { env?: unknown } }).process;
          return typeof proc !== "undefined" ? JSON.stringify(proc.env) : false;
        }),
        safeTest("073_typeof_pyimport", () => window.eval("typeof pyimport")),
        safeTest("074_sloppy_boxed_this", () => {
          // eslint-disable-next-line no-eval
          return (0, eval)("(function(){return this}.call(1)) !== (function(){return this}.call(1))");
        }),
        safeTest("075_random_base36_len", () => Math.random().toString(36).length),
        safeTest("076_baseline_zero", () => 0),
        safeTest("077_math_round_half", () => Math.round(0.5)),
        safeTest("078_comment_innerHTML_eq", () => {
          const p1 = document.createElement("p");
          p1.appendChild(document.createComment("-->--<!--"));
          const p2 = document.createElement("p");
          p2.innerHTML = p1.innerHTML;
          return p1.innerHTML === p2.innerHTML;
        }),
        safeTest("079_comment_innerText_eq", () => {
          const p1 = document.createElement("p");
          p1.appendChild(document.createComment("-->--<!--"));
          const p2 = document.createElement("p");
          p2.innerHTML = p1.innerHTML;
          return p1.innerText === p2.innerText;
        }),
        safeTest("080_input_maxLength", () => document.createElement("input").maxLength),
        safeTest("081_textarea_maxLength", () => document.createElement("textarea").maxLength),
        safeTest("082_style_innerText_eq", () => {
          const st = document.createElement("style");
          st.innerText = ".revlab { display: flex; }";
          return st.innerText === st.textContent;
        }),
        safeTest("083_scrollIntoView_fn", () => typeof document.createElement("div").scrollIntoView === "function"),
        safeTest("084_shadow_composed_true", () => {
          const d = document.createElement("div");
          const sr = d.attachShadow({ mode: "open" });
          const sp = document.createElement("span");
          sr.appendChild(sp);
          return sp.getRootNode({ composed: true }) === d;
        }),
        safeTest("085_domparser_malformed_p", () =>
          new DOMParser().parseFromString("<p>A</div><p>B</p>", "text/html").body.innerHTML
        ),
        safeTest("086_domparser_entity_attr", () =>
          new DOMParser().parseFromString('<div data-foo="&#34;"></div>', "text/html").body.innerHTML
        ),
        safeTest("087_event_capture_bubble", () => {
          // Exact fn_662121: removeEventListener with mismatched capture flag must NOT remove capture listener
          const d = document.createElement("div");
          let cap = 0;
          let bub = 0;
          const h1 = () => { cap++; };
          const h2 = () => { bub++; };
          d.addEventListener("x", h1, true);
          d.addEventListener("x", h2, false);
          d.removeEventListener("x", h1, false);
          d.dispatchEvent(new Event("x", { bubbles: true }));
          return cap === 1 && bub === 1;
        }),
        safeTest("088_xhr_constants", () => {
          const x = new XMLHttpRequest();
          return x.UNSENT === 0 && x.OPENED === 1 && x.HEADERS_RECEIVED === 2 && x.LOADING === 3 && x.DONE === 4;
        }),
        safeTest("089_div_translate", () => document.createElement("div").translate === true),
        safeTest("090_div_draggable", () => document.createElement("div").draggable === false),
        safeTest("091_div_spellcheck", () => typeof document.createElement("div").spellcheck === "boolean"),
        safeTest("092_input_dirName", () => document.createElement("input").dirName === ""),
        safeTest("093_option_defaultSelected", () => document.createElement("option").defaultSelected === false),
        safeTest("094_b_input_maxLength", () => document.createElement("input").maxLength),
        safeTest("095_b_textarea_maxLength", () => document.createElement("textarea").maxLength),
        safeTest("096_b_option_defaultSelected", () => document.createElement("option").defaultSelected === false),
        safeTest("097_b_div_translate", () => document.createElement("div").translate === true),
        safeTest("098_b_input_dirName", () => document.createElement("input").dirName === ""),
        safeTest("099_b_shadow_composed_false", () => {
          const d = document.createElement("div");
          const sr = d.attachShadow({ mode: "open" });
          const sp = document.createElement("span");
          sr.appendChild(sp);
          return sp.getRootNode({ composed: false }) === sr;
        }),
        safeTest("100_b_div_draggable", () => document.createElement("div").draggable === false),
        safeTest("101_b_div_spellcheck", () => typeof document.createElement("div").spellcheck === "boolean"),
        safeTest("102_b_textarea_dirName", () => document.createElement("textarea").dirName === ""),
        safeTest("103_b_domparser_malformed_p", () =>
          new DOMParser().parseFromString("<p>A</div><p>B</p>", "text/html").body.innerHTML
        ),
        safeTest("104_b_domparser_entity_attr", () =>
          new DOMParser().parseFromString('<div data-foo="&#34;"></div>', "text/html").body.innerHTML
        ),
        safeTest("105_c_input_maxLength", () => document.createElement("input").maxLength),
        safeTest("106_c_textarea_maxLength", () => document.createElement("textarea").maxLength),
        safeTest("107_c_option_defaultSelected", () => document.createElement("option").defaultSelected === false),
        safeTest("108_c_div_translate", () => document.createElement("div").translate === true),
        safeTest("109_c_input_dirName", () => document.createElement("input").dirName === ""),
        safeTest("110_c_textarea_dirName", () => document.createElement("textarea").dirName === ""),
        safeTest("111_c_option_label", () => document.createElement("option").label === ""),
        safeTest("112_select_opt_selected", () => {
          // Exact fn_606967: parse <select><option> via div.innerHTML
          const d = document.createElement("div");
          d.innerHTML = "<select><option>v0</option></select>";
          const sel = d.firstChild as HTMLSelectElement;
          return sel.options[0].selected === true;
        }),
        safeTest("113_select_selectedIndex", () => {
          const d = document.createElement("div");
          d.innerHTML = "<select><option>v0</option></select>";
          const sel = d.firstChild as HTMLSelectElement;
          return sel.selectedIndex;
        }),
        safeTest("114_select_value", () => {
          const d = document.createElement("div");
          d.innerHTML = "<select><option>v0</option></select>";
          const sel = d.firstChild as HTMLSelectElement;
          return sel.value;
        }),
        safeTest("115_c_div_draggable", () => document.createElement("div").draggable === false),
        safeTest("116_range_mousedown_throws", () => {
          try {
            const r = document.createElement("input");
            r.type = "range";
            r.dispatchEvent(new MouseEvent("mousedown", { buttons: 1 }));
            return false;
          } catch {
            return true;
          }
        }),
        safeTest("117_obj_toString_undef", () => Object.prototype.toString.call(undefined)),
        safeTest("118_structuredClone_bigint", () =>
          structuredClone(Object(BigInt(~~("luagobrr" as unknown as number) + 611))).toString()
        ),
        safeTest("119_structuredClone_regex", () => structuredClone(/\u0067\u0075\u006c\u0065/).toString()),
      ];

      // Full 20-item DOM spec & DOMException checks (rawIdx 120..139) executed in shuffled order
      const domExceptionTasks: Array<() => DomCheckRes> = [
        expectBool("120_no_happyDOM", () => !Reflect.has(window, "happyDOM")),
        expectBool("121_no_HappyDOM_ua", () => !navigator.userAgent.includes("HappyDOM")),
        expectBool("122_css_supports_invalid", () => !CSS.supports("display", "invalid")),
        expectBool("123_detached_div_rects_0", () => document.createElement("div").getClientRects().length === 0),
        expectBool("124_elementsFromPoint_fn", () => typeof document.elementsFromPoint === "function"),
        expectBool("125_raf_returns_number", () => {
          const id = requestAnimationFrame(() => {});
          cancelAnimationFrame(id);
          return typeof id === "number";
        }),
        expectBool("126_video_width_0", () => document.createElement("video").videoWidth === 0),
        expectDomException("127_dataset_hyphen_syntax", "SyntaxError", () => {
          Reflect.set(document.createElement("div").dataset, "foo-bar", "x");
        }),
        expectBool("128_classList_replace", () => {
          const d = document.createElement("div");
          d.className = "a b c";
          d.classList.replace("a", "c");
          return d.className === "c b";
        }),
        expectDomException("129_matches_bad_selector", "SyntaxError", () => {
          document.createElement("div").matches("[");
        }),
        expectBool("130_template_ownerDocument_diff", () => document.createElement("template").content.ownerDocument !== document),
        expectBool("131_createHTMLDocument_location_null", () => document.implementation.createHTMLDocument("").location === null),
        expectBool("132_nodeIterator_nav", () => {
          // Exact fn_120679: document.createNodeIterator(div, SHOW_ELEMENT) over div > p
          const d = document.createElement("div");
          const p = document.createElement("p");
          d.appendChild(p);
          const it = document.createNodeIterator(d, 1);
          return (
            it.nextNode() === d &&
            it.nextNode() === p &&
            it.nextNode() === null &&
            it.previousNode() === p
          );
        }),
        expectBool("133_composedPath_after_dispatch", () => {
          const ev = new Event("x");
          document.createElement("div").dispatchEvent(ev);
          return ev.composedPath().length === 0;
        }),
        expectDomException("134_dispatch_uninit_event", "InvalidStateError", () => {
          document.createElement("div").dispatchEvent(document.createEvent("Event"));
        }),
        expectBool("135_mutation_observer_init", () => {
          // Exact fn_617887: setAttribute("x","a") -> observe -> setAttribute("x","b") -> takeRecords()[0].oldValue === "a"
          const d = document.createElement("div");
          const mo = new MutationObserver(() => {});
          d.setAttribute("x", "a");
          mo.observe(d, { attributes: true, attributeOldValue: true });
          d.setAttribute("x", "b");
          const recs = mo.takeRecords();
          mo.disconnect();
          return recs.length === 1 && recs[0].oldValue === "a";
        }),
        expectDomException("136_cssSheet_deleteRule_0", "IndexSizeError", () => {
          new CSSStyleSheet().deleteRule(0);
        }),
        expectDomException("137_html_createCDATASection", "NotSupportedError", () => {
          document.createCDATASection("a");
        }),
        expectDomException("138_createElement_space", "InvalidCharacterError", () => {
          document.createElement("a b");
        }),
        expectBool("139_datatransfer_case_fold", () => {
          const dt = new DataTransfer();
          dt.setData("x", "a");
          dt.setData("X", "b");
          return dt.types.length === 1;
        }),
      ];

      // Shuffle execution order across all 140 matrix checks, writing each result back to its canonical index
      const totalMatrix = jsAndHtmlTasks.length + domExceptionTasks.length;
      const execOrder = Array.from({ length: totalMatrix }, (_, i) => i);
      for (let i = execOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [execOrder[i], execOrder[j]] = [execOrder[j], execOrder[i]];
      }
      const jsAndHtmlMatrix = new Array<JsCheckRes>(jsAndHtmlTasks.length);
      const domExceptionChecks = new Array<DomCheckRes>(domExceptionTasks.length);
      for (const idx of execOrder) {
        if (idx < jsAndHtmlTasks.length) {
          jsAndHtmlMatrix[idx] = jsAndHtmlTasks[idx]();
        } else {
          const dIdx = idx - jsAndHtmlTasks.length;
          domExceptionChecks[dIdx] = domExceptionTasks[dIdx]();
        }
      }

      // WebAuthn PublicKeyCredential.getClientCapabilities() 6-bool vector
      const webAuthnKeys = [
        "extension:largeBlob",
        "hybridTransport",
        "passkeyPlatformAuthenticator",
        "userVerifyingPlatformAuthenticator",
        "extension:credentialProtectionPolicy",
        "extension:enforceCredentialProtectionPolicy",
      ] as const;

      let webAuthnCapabilities: Record<string, boolean> | string = "api_unavailable";
      const pkc = (window as unknown as {
        PublicKeyCredential?: {
          getClientCapabilities?: () => Promise<Record<string, boolean>>;
        };
      }).PublicKeyCredential;
      if (pkc && typeof pkc.getClientCapabilities === "function") {
        try {
          const caps = await pkc.getClientCapabilities();
          const out: Record<string, boolean> = {};
          for (const k of webAuthnKeys) out[k] = Boolean(caps[k]);
          webAuthnCapabilities = out;
        } catch (err) {
          webAuthnCapabilities = `error:${safeErrorMessage(err)}`;
        }
      }

      // [5] Selection word-boundary & [6] queryCommandState("bold") in inert iframe (exact fn_81912@111432-112584)
      let selectionFocusCheck: boolean | null = null;
      let boldCommandState: boolean | null = null;
      {
        const parentDoc = getCfInnerSandbox().doc;
        const selFrame = parentDoc.createElement("iframe") as HTMLIFrameElement & { inert?: boolean };
        selFrame.inert = true;
        selFrame.style.position = "fixed";
        selFrame.style.left = "-1000px";
        selFrame.width = "200";
        selFrame.height = "100";
        parentDoc.body.appendChild(selFrame);
        try {
          const sdoc = selFrame.contentDocument;
          const sel = sdoc?.getSelection();
          if (sdoc && sel && sdoc.body) {
            const ed = sdoc.createElement("div");
            ed.contentEditable = "true";
            ed.dir = "ltr";
            ed.textContent = "abc def";
            sdoc.body.appendChild(ed);
            const t0 = ed.firstChild;
            if (t0) {
              sel.collapse(t0, 0);
              (sel as Selection & { modify?: (a: string, b: string, c: string) => void }).modify?.(
                "move",
                "forward",
                "word"
              );
              if (sel.focusNode === t0) {
                const isThree = sel.focusOffset === 3;
                if (!isThree) {
                  selectionFocusCheck = isThree;
                }
              }
            }
            ed.textContent = "";
            const b = sdoc.createElement("b");
            b.textContent = "abc";
            const tail = sdoc.createTextNode(" def");
            ed.appendChild(b);
            ed.appendChild(tail);
            if (b.firstChild) {
              sel.setBaseAndExtent(b.firstChild, 0, b.firstChild, 3);
              if (sdoc.queryCommandState("bold") === true) {
                sel.extend(tail, 4);
                if (sel.focusNode === tail && sel.focusOffset === 4) {
                  boldCommandState = sdoc.queryCommandState("bold");
                }
              }
            }
          }
        } catch {
          // inert / unsupported branch leaves null
        } finally {
          selFrame.remove();
        }
      }

      return {
        nativeNewlineByteSize: nativeNewlineSize,
        isWindowsCrlf,
        matrixCheckCount: jsAndHtmlMatrix.length + domExceptionChecks.length,
        domExceptionsPassed: domExceptionChecks.filter((c) => c.code === 1).length,
        domExceptionsTotal: domExceptionChecks.length,
        webAuthnCapabilities,
        selectionFocusCheck,
        boldCommandState,
        jsAndHtmlMatrix,
        domExceptionChecks,
      };
    },
    formatPreview(data) {
      const d = data as {
        domExceptionsPassed?: number;
        domExceptionsTotal?: number;
        webAuthnCapabilities?: Record<string, boolean> | string;
      };
      const wa =
        typeof d.webAuthnCapabilities === "object" && d.webAuthnCapabilities
          ? `${Object.values(d.webAuthnCapabilities).filter(Boolean).length}/6`
          : String(d.webAuthnCapabilities);
      return `DOMEx=${d.domExceptionsPassed}/${d.domExceptionsTotal} · WebAuthn=${wa}`;
    },
  };
