// SerenBlock element picker: page par kisi cheez par click karke use hamesha ke liye chhupana
(() => {
  if (window.__serenblockPicker) { window.__serenblockPicker.stop(); return; }

  const host = document.createElement("div");
  host.id = "serenblock-picker-host";
  host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      .box { position: fixed; pointer-events: none; border: 2px solid #e8925a; background: rgba(217,122,66,.2);
             border-radius: 4px; transition: all .05s; display: none; }
      .bar { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); pointer-events: auto;
             background: #131316; color: #f4f2ef; border: 1px solid #ffffff1f; border-radius: 18px; padding: 12px 14px; max-width: min(640px, 92vw);
             font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
             box-shadow: 0 12px 40px rgba(0,0,0,.35); display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
      .logo { width: 22px; height: 22px; border-radius: 6px; background: linear-gradient(135deg,#b9622f,#e8925a); flex: none; }
      .msg { flex: 1; min-width: 160px; }
      code { display: block; margin-top: 3px; color: #e8925a; font: 12px ui-monospace, Menlo, Consolas, monospace;
             max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      button { border: 1px solid transparent; border-radius: 999px; padding: 7px 14px; cursor: pointer; font: 500 12px system-ui, sans-serif; }
      .primary { background: #f4f2ef; color: #0b0b0d; }
      .ghost { background: transparent; color: #f4f2ef; border-color: #ffffff2b; }
      [hidden] { display: none !important; }
    </style>
    <div class="box"></div>
    <div class="bar">
      <div class="logo"></div>
      <div class="msg"><span id="text"></span><code id="sel" hidden></code></div>
      <button class="ghost" id="wider" hidden ></button>
      <button class="primary" id="block" hidden></button>
      <button class="ghost" id="cancel"></button>
    </div>`;
  document.documentElement.appendChild(host);
  document.documentElement.classList.add("serenblock-picking");

  const box = root.querySelector(".box");
  const $ = (id) => root.getElementById(id);
  const msg = (k) => chrome.i18n.getMessage(k);
  for (const [id, k] of [["text", "k_start"], ["wider", "k_wider"], ["block", "k_block"], ["cancel", "k_cancel"]]) $(id).textContent = msg(k);
  let current = null;   // hover wala element
  let chosen = null;    // click kiya hua element
  let hidden = [];      // preview me chhupaye elements

  const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/[^a-zA-Z0-9_-]/g, "\\$&"));
  const stableClass = (c) => c && c.length < 40 && !/\d{4,}/.test(c) && !/^(active|open|show|hidden|selected|hover|focus)$/i.test(c);

  function selectorFor(el) {
    // 1) unique id
    if (el.id && !/\d{5,}/.test(el.id)) {
      const s = "#" + esc(el.id);
      try { if (document.querySelectorAll(s).length === 1) return s; } catch (e) {}
    }
    // 2) tag + classes (agar bahut zyada elements match na karein)
    const tag = el.tagName.toLowerCase();
    const classes = [...el.classList].filter(stableClass).slice(0, 3);
    if (classes.length) {
      const s = tag + classes.map((c) => "." + esc(c)).join("");
      try { if (document.querySelectorAll(s).length <= 20) return s; } catch (e) {}
    }
    // 3) src/href wale attribute (iframe, img)
    for (const attr of ["src", "href"]) {
      const v = el.getAttribute && el.getAttribute(attr);
      if (v && /^https?:\/\//.test(v)) {
        try { return `${tag}[${attr}*="${new URL(v).hostname}"]`; } catch (e) {}
      }
    }
    // 4) raasta (path) nth-of-type ke saath
    const parts = [];
    let node = el;
    for (let depth = 0; node && node !== document.body && depth < 5; depth++) {
      const t = node.tagName.toLowerCase();
      if (node.id && !/\d{5,}/.test(node.id)) { parts.unshift("#" + esc(node.id)); break; }
      const sibs = node.parentElement ? [...node.parentElement.children].filter((c) => c.tagName === node.tagName) : [];
      parts.unshift(sibs.length > 1 ? `${t}:nth-of-type(${sibs.indexOf(node) + 1})` : t);
      node = node.parentElement;
    }
    return (parts[0] && parts[0].startsWith("#") ? "" : "body > ") + parts.join(" > ");
  }

  function showBox(el) {
    if (!el) { box.style.display = "none"; return; }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: "block", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
  }

  function unpreview() {
    hidden.forEach(([el, v]) => { el.style.visibility = v; });
    hidden = [];
  }

  function choose(el) {
    unpreview();
    chosen = el;
    const s = selectorFor(el);
    showBox(el);
    $("text").textContent = msg("k_chosen");
    $("sel").textContent = s; $("sel").hidden = false;
    $("block").hidden = false;
    $("wider").hidden = !el.parentElement || el.parentElement === document.body;
    chosen.__serenblockSel = s;
  }

  const inUI = (e) => e.composedPath().includes(host);

  function onMove(e) {
    if (chosen || inUI(e)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === host || el === document.documentElement || el === document.body) return;
    current = el;
    showBox(el);
  }
  function onClick(e) {
    if (inUI(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (current) choose(current);
  }
  function onKey(e) { if (e.key === "Escape") stop(); }
  const swallow = (e) => { if (!inUI(e)) { e.preventDefault(); e.stopPropagation(); } };

  function stop() {
    unpreview();
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("mousedown", swallow, true);
    document.removeEventListener("mouseup", swallow, true);
    document.removeEventListener("keydown", onKey, true);
    document.documentElement.classList.remove("serenblock-picking");
    host.remove();
    window.__serenblockPicker = null;
  }

  $("cancel").addEventListener("click", stop);
  $("wider").addEventListener("click", () => { if (chosen?.parentElement) choose(chosen.parentElement); });
  $("block").addEventListener("click", () => {
    const selector = chosen.__serenblockSel;
    chrome.runtime.sendMessage({ type: "addCosmetic", selector }, () => stop());
  });

  document.addEventListener("mousemove", onMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("mousedown", swallow, true);
  document.addEventListener("mouseup", swallow, true);
  document.addEventListener("keydown", onKey, true);

  window.__serenblockPicker = { stop };
})();
