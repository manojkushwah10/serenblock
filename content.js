// Aam websites ke liye:
// 1) block hue ad ke bache khaali iframe hatana
// 2) "AdBlock Detected" jaise popup hatana aur page ka scroll / click wapas chalu karna
//
// Performance: poora page sirf 3 baar scan hota hai (shuru, 2s, 5s). Uske baad sirf
// naye jude (added) nodes dekhe jaate hain — har DOM badlav par poora body nahi padhte.
(() => {
  const AD_IFRAMES = [
    'iframe[src*="doubleclick.net"]',
    'iframe[src*="googlesyndication.com"]',
    'iframe[src*="amazon-adsystem.com"]',
    'iframe[src*="adnxs.com"]',
    'iframe[src*="taboola.com"]',
    'iframe[src*="outbrain.com"]',
    'iframe[id^="google_ads_iframe"]'
  ].join(",");

  // Anti-adblock popup ke aam shabd
  const NAG_TEXT = new RegExp([
    "ad\\s*-?\\s*block(er)?s?\\s*(is\\s*)?(detected|enabled|active|found)",
    "(disable|turn\\s*off|deactivate|pause|whitelist|allowlist)\\s+(your\\s+|the\\s+)?ad\\s*-?\\s*block",
    "(using|use)\\s+(an?\\s+)?ad\\s*-?\\s*block",
    "dns[\\s-]*(based\\s+)?(ad\\s*)?block(ing|er)?\\s*(is\\s*)?detected",
    "ad\\s*-?\\s*block(er)?\\s*/\\s*dns",
    "(please|kindly)\\s+(support\\s+us\\s+by\\s+)?(disabl|whitelist)\\w*\\s+.{0,20}ad",
    "ads?\\s+help\\s+us\\s+(keep|run)"
  ].join("|"), "i");
  // Overlay ke bina (page ke beech) sirf saaf-saaf maang chhupao, aur comment/lekh/link me kabhi nahi:
  // warna ad blocker par baat karne wale comments gayab ho jaate.
  const STRONG_NAG = /ad\s*-?\s*block\w*[^.]{0,20}detected|(please|kindly)[^.]{0,40}(disabl|turn\s*off|whitelist|allowlist|pause)\w*[^.]{0,30}ad\s*-?\s*block/i;
  const CONTENT_AREAS = "article, [role='article'], [class*='comment' i], [id*='comment' i], [class*='message' i], blockquote, li, td, pre, code, a, h1";
  const NAG_TAGS = "div, section, aside, dialog, p, span, h1, h2, h3, h4, strong, b";
  const MAX_SCAN_TEXT = 300000;   // isse bade naye subtree ko detail me nahi padhte

  let enabled = false;
  let nagOn = true;
  let removedAny = false;

  function isOverlayish(el) {
    const cs = getComputedStyle(el);
    return cs.position === "fixed" || cs.position === "sticky" ||
           (cs.position === "absolute" && parseInt(cs.zIndex || "0", 10) > 100) ||
           el.getAttribute("role") === "dialog" || el.getAttribute("aria-modal") === "true" ||
           el.tagName === "DIALOG";
  }

  function coversScreen(el) {
    const r = el.getBoundingClientRect();
    return r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9;
  }

  // Popup chhota hota hai. Bahut text ya likhne ki jagah wala "overlay" asal me poori app hai
  // (chat, mail, SPA) — use kabhi mat hatao, chahe kisi message me "ad blocker" likha ho.
  const looksLikeApp = (el) => (el.innerText || "").length > 1500 ||
    !!el.querySelector("main, article, [role='main'], [role='article'], textarea, [contenteditable='true'], video");

  // Popup ka sabse bahar wala overlay dhundhna (lekin body tak nahi)
  function outermostOverlay(el) {
    let best = null, cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (isOverlayish(cur)) { if (looksLikeApp(cur)) break; best = cur; }
      cur = cur.parentElement;
    }
    return best;
  }

  function restorePage() {
    for (const el of [document.documentElement, document.body]) {
      if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.overflow === "hidden" || cs.overflowY === "hidden") el.style.setProperty("overflow", "auto", "important");
      if (cs.position === "fixed") el.style.setProperty("position", "static", "important");
      if (cs.pointerEvents === "none") el.style.setProperty("pointer-events", "auto", "important");
      if (cs.filter && cs.filter !== "none") el.style.setProperty("filter", "none", "important");
    }
    // Page ke andar blur kiye gaye hisse
    for (const el of document.body?.children || []) {
      const cs = getComputedStyle(el);
      if (cs.filter.includes("blur")) el.style.setProperty("filter", "none", "important");
      if (cs.pointerEvents === "none" && !isOverlayish(el)) el.style.setProperty("pointer-events", "auto", "important");
    }
  }

  // Popup ke saath aane wala kaala/dhundhla background (bina text ka, poori screen).
  // Backdrop lagbhag hamesha body ke paas hota hai: sirf 2 level tak dekho, poora page nahi.
  function removeBackdrops() {
    if (!document.body) return;
    for (const el of document.body.querySelectorAll(":scope > *, :scope > * > *")) {
      if (!isOverlayish(el) || !coversScreen(el)) continue;
      if ((el.innerText || "").trim().length > 0) continue;
      if (el.querySelector("video, iframe, canvas, img")) continue;
      el.remove();
    }
  }

  // root ke andar anti-adblock popup dhundho aur hatao. true = kuch hataya
  function removeNagsIn(root) {
    const text = root.textContent;
    if (!text || !/block/i.test(text)) return false;      // jaldi wala check
    let removed = false;
    const candidates = root.matches?.(NAG_TAGS) ? [root, ...root.querySelectorAll(NAG_TAGS)] : root.querySelectorAll(NAG_TAGS);
    // Anti-adblock shabd wale elements, aur unme se sabse andar wale (sabse chhote)
    const matches = [];
    for (const el of candidates) {
      if (el.childElementCount > 40) continue;
      const t = el.textContent;
      if (t && t.length <= 600 && NAG_TEXT.test(t)) matches.push(el);
    }
    const deepest = matches.filter((m) => !matches.some((o) => o !== m && m.contains(o)));
    for (const el of deepest) {
      if (!el.isConnected) continue;
      const overlay = outermostOverlay(el);
      if (overlay) {
        overlay.remove(); removed = true;
      } else if (el.textContent.length < 200 && STRONG_NAG.test(el.textContent) && !el.closest(CONTENT_AREAS)) {
        // Overlay nahi (jaise page ke beech laal patti) — sirf wahi patti chhupao.
        // Upar sirf tab badho jab parent me lagbhag yahi text ho (yaani bas wrapper ho)
        let box = el;
        while (box.parentElement && box.parentElement !== document.body &&
               box.parentElement.textContent.trim().length <= box.textContent.trim().length + 15) {
          box = box.parentElement;
        }
        if (box.style.display !== "none") {
          box.style.setProperty("display", "none", "important");
          removed = true;
        }
      }
    }
    return removed;
  }

  function afterRemoval(removed) {
    if (removed) {
      removedAny = true;
      removeBackdrops();
      try { chrome.runtime.sendMessage({ type: "bump", key: "nags" }); } catch (e) {}
    }
    if (removedAny) restorePage();
  }

  function removeAdFrames(root) {
    if (root.matches?.(AD_IFRAMES)) { root.remove(); return; }
    root.querySelectorAll?.(AD_IFRAMES).forEach((f) => f.remove());
  }

  // ---------- ad hatne ke baad bachi khaali jagah samet do ----------
  const AD_NAME = /(^|[\s_-])(ads?|advert(isement)?s?|ad-?(slot|unit|box|container|wrapper|banner|placeholder)s?|sponsored)(?=$|[\s_\d-])/i;
  const AD_LABEL = /^(advertisements?|ads?|sponsored|विज्ञापन|anzeige|werbung|publicit[ée]|publicidad|реклама)?$/i;
  const CONTENT = "video, canvas, svg, input, button, textarea, select, object, embed, audio, iframe, a[href]";
  let collapseOn = true;
  function collapseEmptyAds() {
    if (!enabled || !collapseOn || window !== window.top || !document.body) return;
    for (const el of document.body.querySelectorAll("div[id*='ad' i], div[class*='ad' i], aside[class*='ad' i], section[class*='ad' i], ins")) {
      if (!AD_NAME.test(el.id) && !AD_NAME.test(el.getAttribute("class") || "")) continue;
      if (el.offsetHeight < 50 || el.offsetWidth < 100) continue;               // chhote "bait" elements ko mat chhuo
      const r = el.getBoundingClientRect();
      if (r.right <= 0 || r.bottom + scrollY <= 0) continue;                     // screen ke bahar = bait
      if (!AD_LABEL.test(el.textContent.trim()) || el.querySelector(CONTENT)) continue;
      if ([...el.querySelectorAll("img")].some((i) => !i.complete || i.naturalWidth > 2)) continue;
      if (getComputedStyle(el).backgroundImage !== "none") continue;
      el.style.setProperty("display", "none", "important");
    }
  }
  let collapseTimer = 0;
  function collapseSoon() {
    if (collapseTimer || !collapseOn) return;
    collapseTimer = setTimeout(() => { collapseTimer = 0; collapseEmptyAds(); }, 3000);
  }

  // Poora page (sirf shuru me aur der se aane wale popups ke liye 2s/5s par)
  function fullScan() {
    if (!enabled || !document.body) return;
    removeAdFrames(document.body);
    if (nagOn) afterRemoval(removeNagsIn(document.body));
  }

  // Sirf naye nodes
  let pending = new Set();
  let bodyTouched = false;
  let scheduled = false;
  function flush() {
    scheduled = false;
    if (!enabled) { pending.clear(); return; }
    const roots = [...pending].filter((n) => n.isConnected);
    pending.clear();
    let removed = false;
    for (const r of roots) {
      // Kisi aur root ke andar hai to dobara mat padho
      if (roots.some((o) => o !== r && o.contains(r))) continue;
      removeAdFrames(r);
      if (nagOn && (r.textContent || "").length <= MAX_SCAN_TEXT && removeNagsIn(r)) removed = true;
    }
    if (removed || (bodyTouched && removedAny)) afterRemoval(removed);
    if (roots.length) collapseSoon();
    bodyTouched = false;
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(flush, 100);
  }

  function onMutations(records) {
    for (const rec of records) {
      if (rec.type === "childList") {
        for (const n of rec.addedNodes) if (n.nodeType === 1) pending.add(n);
      } else if (rec.target === document.body || rec.target === document.documentElement) {
        bodyTouched = true;   // html/body ka style/class badla (scroll lock wapas?)
      }
    }
    if (pending.size || bodyTouched) schedule();
  }

  globalThis.__myabReady((on, features) => {
    enabled = on;
    nagOn = features.nagRemover !== false;
    collapseOn = features.collapse !== false;
    if (!enabled) return;
    const obs = new MutationObserver(onMutations);
    const start = () => {
      // Ek hi observe() call: same node par doosri call pehle wale options ko badal deti hai
      obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
      fullScan();
    };
    if (document.body) start();
    else document.addEventListener("DOMContentLoaded", start, { once: true });
    // Kuch sites popup der se dikhati hain
    setTimeout(fullScan, 2000);
    setTimeout(fullScan, 5000);
    collapseSoon();
  });
})();
