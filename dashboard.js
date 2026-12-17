const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach((k) => n.append(k));
  return n;
};
// Dashboard English aur Hindi me hai: tareekh bhi usi bhasha me
const LOCALE = chrome.i18n.getUILanguage().startsWith("hi") ? "hi-IN" : "en-US";
let build = null;
const fmt = (n) => (Number(n) || 0).toLocaleString("en-US");
const GROUPS = {
  ads: t("d_gAds"), privacy: t("d_gPrivacy"), security: t("d_gSecurity"),
  annoyances: t("d_gAnnoy"), social: t("d_gSocial"), regional: t("d_gRegional")
};
const DEFAULT_FEATURES = { popupTabs: true, nagRemover: true, ytSkip: true, badge: true, collapse: true, twitchAds: true };
const COOKIE_LIST = "18";
async function setCookies(on) {
  const cur = (await status()).state.lists;
  await save({ lists: on ? [...new Set([...cur, COOKIE_LIST])] : cur.filter((x) => x !== COOKIE_LIST) });
  setTimeout(render, 900);
}

$("ver").textContent = chrome.runtime.getManifest().version;

// ---------- navigation ----------
function show(section) {
  const names = [...document.querySelectorAll("nav a")].map((a) => a.dataset.s);
  if (!names.includes(section)) section = "overview";
  names.forEach((n) => { $("s-" + n).hidden = n !== section; });
  document.querySelectorAll("nav a").forEach((a) => a.classList.toggle("active", a.dataset.s === section));
}
function route() {
  const h = location.hash.slice(1);
  if (h === "welcome") { $("welcome").hidden = false; show("overview"); } else show(h || "overview");
}
window.addEventListener("hashchange", route);
$("welcomeClose").addEventListener("click", () => { $("welcome").hidden = true; location.hash = "overview"; });

const status = () => chrome.runtime.sendMessage({ type: "status" });
const save = (obj) => chrome.storage.local.set(obj);

// ---------- render ----------
async function render() {
  build ??= await (await fetch("data/build.json")).json();
  const { state: st, lists, failedLists, enabledSets, available } = await status();
  const features = { ...DEFAULT_FEATURES, ...(st.features || {}) };

  // Overview
  const stats = st.stats || { total: 0, days: {} };
  $("stTotal").textContent = fmt(stats.total);
  $("stYt").textContent = fmt(st.blocked);
  $("stNag").textContent = fmt(st.nags);
  $("stPop").textContent = fmt(st.popups);
  const chart = $("chart"); chart.textContent = "";
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5);
    days.push([d.toISOString().slice(0, 10), d.toLocaleDateString(LOCALE, { weekday: "short" })]);
  }
  const max = Math.max(1, ...days.map(([k]) => stats.days?.[k] || 0));
  days.forEach(([k, label]) => {
    const v = stats.days?.[k] || 0;
    const bar = el("i"); bar.style.setProperty("--v", v / max);
    chart.append(el("div", { className: "bar" }, el("b", { textContent: fmt(v) }), bar, el("span", { textContent: label })));
  });
  $("since").textContent = stats.since ? t("d_since", new Date(stats.since).toLocaleDateString(LOCALE, { year: "numeric", month: "short", day: "numeric" })) : t("d_sinceNone");

  const active = st.lists.filter((id) => enabledSets.includes("f" + id));
  const ruleTotal = active.reduce((a, id) => a + (lists[id]?.rules || 0), 0);
  $("rulesLine").textContent = st.enabled
    ? t("d_activeLine", active.length, fmt(ruleTotal), t("d_" + st.level)) + " " + t("d_listDate", new Date(build.date).toLocaleDateString(LOCALE, { year: "numeric", month: "short", day: "numeric" }))
    : t("d_isOff");
  const fb = $("failBox");
  fb.hidden = !failedLists.length;
  if (failedLists.length) {
    fb.textContent = t("d_fail", failedLists.map((id) => lists[id]?.name || id).join(", "));
  }

  // Protection
  $("fEnabled").checked = st.enabled;
  document.querySelectorAll('input[name="level"]').forEach((r) => { r.checked = r.value === st.level; });
  document.querySelectorAll("input[data-f]").forEach((c) => { c.checked = !!features[c.dataset.f]; });

  $("fCookies").checked = st.lists.includes(COOKIE_LIST);

  // Lists
  $("budget").textContent = t("d_budget", fmt(available));
  const box = $("listGroups"); box.textContent = "";
  for (const [g, title] of Object.entries(GROUPS)) {
    const ids = Object.keys(lists).filter((id) => lists[id].group === g);
    if (!ids.length) continue;
    box.append(el("div", { className: "group-title", textContent: title }));
    const card = el("div", { className: "card" });
    ids.forEach((id) => {
      const L = lists[id];
      const input = el("input", { type: "checkbox", checked: st.lists.includes(id) });
      input.addEventListener("change", async () => {
        const cur = (await status()).state.lists;
        const next = input.checked ? [...new Set([...cur, id])] : cur.filter((x) => x !== id);
        await save({ lists: next });
        setTimeout(render, 900);
      });
      const title2 = el("b", { textContent: L.name });
      const left = el("div", {}, title2, el("div", { className: "list-meta", textContent: t("d_nRules", fmt(L.rules)) + (L.version ? ` · v${L.version}` : "") }));
      if (failedLists.includes(id)) title2.append(el("span", { className: "chip", textContent: t("d_limit") }));
      const sw = el("label", { className: "switch" }, input, el("span", { className: "track" }, el("span", { className: "thumb" })));
      card.append(el("div", { className: "row" }, left, sw));
    });
    box.append(card);
  }

  // Rules
  if (document.activeElement !== $("domains")) $("domains").value = (st.customDomains || []).join("\n");
  const cl = $("cosmeticList"); cl.textContent = "";
  const entries = Object.entries(st.customCosmetic || {}).flatMap(([host, sels]) => sels.map((s) => [host, s]));
  if (!entries.length) cl.append(el("div", { className: "empty", textContent: t("d_hidNone") }));
  entries.forEach(([host, sel]) => {
    const btn = el("button", { textContent: t("d_remove") });
    btn.addEventListener("click", async () => {
      const cc = (await status()).state.customCosmetic || {};
      cc[host] = (cc[host] || []).filter((s) => s !== sel);
      if (!cc[host].length) delete cc[host];
      await save({ customCosmetic: cc }); render();
    });
    cl.append(el("div", { className: "item" }, el("div", {}, el("b", { textContent: host }), el("div", {}, el("code", { textContent: sel }))), btn));
  });

  // Sites
  const sl = $("siteList"); sl.textContent = "";
  if (!st.allowlist.length) sl.append(el("div", { className: "empty", textContent: t("d_sitesNone") }));
  st.allowlist.forEach((host) => {
    const btn = el("button", { textContent: t("d_remove") });
    btn.addEventListener("click", async () => { await save({ allowlist: st.allowlist.filter((h) => h !== host) }); render(); });
    sl.append(el("div", { className: "item" }, el("b", { textContent: host }), btn));
  });
  const yl = $("channelList"); yl.textContent = "";
  if (!st.ytChannels?.length) yl.append(el("div", { className: "empty", textContent: t("d_ytNone") }));
  (st.ytChannels || []).forEach((c) => {
    const btn = el("button", { textContent: t("d_remove") });
    btn.addEventListener("click", async () => {
      await save({ ytChannels: (await status()).state.ytChannels.filter((x) => x.id !== c.id || x.handle !== c.handle) }); render();
    });
    yl.append(el("div", { className: "item" }, el("div", {}, el("b", { textContent: c.name }), el("div", { className: "list-meta", textContent: c.handle.slice(1) || c.id })), btn));
  });
  const ml = $("modeList"); ml.textContent = "";
  const modes = Object.entries(st.siteLevels || {});
  if (!modes.length) ml.append(el("div", { className: "empty", textContent: t("d_modesNone") }));
  modes.forEach(([host, level]) => {
    const btn = el("button", { textContent: t("d_remove") });
    btn.addEventListener("click", async () => {
      const sl2 = { ...(await status()).state.siteLevels }; delete sl2[host];
      await save({ siteLevels: sl2 }); render();
    });
    ml.append(el("div", { className: "item" }, el("div", {}, el("b", { textContent: host }), el("div", { className: "list-meta", textContent: level === "complete" ? t("d_strong") : level === "basic" ? t("d_gentle") : t("d_optimal") })), btn));
  });
}

// ---------- handlers ----------
const cleanHost = (s) => {
  s = s.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#:]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : null;
};

$("fEnabled").addEventListener("change", (e) => save({ enabled: e.target.checked }).then(() => setTimeout(render, 900)));
document.querySelectorAll('input[name="level"]').forEach((r) => r.addEventListener("change", () => save({ level: r.value }).then(render)));
document.querySelectorAll("input[data-f]").forEach((c) => c.addEventListener("change", async () => {
  const cur = (await status()).state.features || {};
  await save({ features: { ...DEFAULT_FEATURES, ...cur, [c.dataset.f]: c.checked } });
}));

$("fCookies").addEventListener("change", (e) => setCookies(e.target.checked));
$("welcomeCookies").addEventListener("click", async () => { await setCookies(true); $("welcomeCookies").textContent = t("d_cookiesDone"); $("welcomeCookies").disabled = true; });
$("reloadTabs").addEventListener("click", async () => {
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  const list = tabs.filter((t) => !t.audible && !t.discarded);   // chal rahi video/call mat roko
  list.forEach((t) => chrome.tabs.reload(t.id).catch(() => {}));
  $("reloadTabs").textContent = t("d_tabsDone", list.length); $("reloadTabs").disabled = true;
});

$("saveDomains").addEventListener("click", async () => {
  const list = [...new Set($("domains").value.split(/\s+/).map(cleanHost).filter(Boolean))].slice(0, 2000);
  await save({ customDomains: list });
  $("domains").value = list.join("\n");
  $("domSaved").hidden = false; setTimeout(() => { $("domSaved").hidden = true; }, 1800);
});

$("siteAdd").addEventListener("click", async () => {
  const host = cleanHost($("siteInput").value);
  if (!host) { $("siteInput").focus(); return; }
  const cur = (await status()).state.allowlist;
  await save({ allowlist: [...new Set([...cur, host])] });
  $("siteInput").value = ""; render();
});
$("siteInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("siteAdd").click(); });

const BACKUP_KEYS = ["enabled", "allowlist", "level", "lists", "customDomains", "customCosmetic", "features", "siteLevels", "ytChannels"];
$("exportBtn").addEventListener("click", async () => {
  const data = await chrome.storage.local.get(BACKUP_KEYS);
  const blob = new Blob([JSON.stringify({ serenblock: chrome.runtime.getManifest().version, ...data }, null, 2)], { type: "application/json" });
  const a = el("a", { href: URL.createObjectURL(blob), download: "serenblock-settings.json" });
  a.click(); URL.revokeObjectURL(a.href);
});
$("importBtn").addEventListener("click", () => $("importFile").click());
$("importFile").addEventListener("change", async (e) => {
  const msg = $("bkMsg"); msg.hidden = false;
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!data.serenblock && !data.sukoon) throw new Error("not a SerenBlock file");
    const known = Object.keys((await status()).lists);
    const out = {};
    if (typeof data.enabled === "boolean") out.enabled = data.enabled;
    if (["basic", "optimal", "complete"].includes(data.level)) out.level = data.level;
    if (Array.isArray(data.lists)) out.lists = data.lists.map(String).filter((id) => known.includes(id));
    if (Array.isArray(data.allowlist)) out.allowlist = data.allowlist.map(cleanHost).filter(Boolean);
    if (Array.isArray(data.customDomains)) out.customDomains = data.customDomains.map(cleanHost).filter(Boolean);
    if (data.customCosmetic && typeof data.customCosmetic === "object") {
      out.customCosmetic = {};
      for (const [h, sels] of Object.entries(data.customCosmetic)) {
        const host = cleanHost(h);
        if (host && Array.isArray(sels)) out.customCosmetic[host] = sels.filter((s) => typeof s === "string" && s.length < 500 && !/[{}]/.test(s));
      }
    }
    if (Array.isArray(data.ytChannels)) {
      out.ytChannels = data.ytChannels.filter((c) => c && typeof c === "object").slice(0, 1000)
        .map((c) => ({ id: /^\/channel\/UC[\w-]{22}$/.test(c.id) ? c.id : "", handle: /^\/@[^/?#\s]{1,60}$/.test(c.handle) ? c.handle : "", name: String(c.name || "").slice(0, 100) }))
        .filter((c) => c.id || c.handle);
    }
    if (data.siteLevels && typeof data.siteLevels === "object") {
      out.siteLevels = {};
      for (const [h, v] of Object.entries(data.siteLevels)) {
        const host = cleanHost(h);
        if (host && ["basic", "optimal", "complete"].includes(v)) out.siteLevels[host] = v;
      }
    }
    if (data.features && typeof data.features === "object") {
      out.features = { ...DEFAULT_FEATURES };
      for (const k of Object.keys(DEFAULT_FEATURES)) if (typeof data.features[k] === "boolean") out.features[k] = data.features[k];
    }
    await save(out);
    msg.textContent = t("d_imported");
    setTimeout(render, 900);
  } catch (err) { msg.textContent = t("d_impFail", err.message); }
  e.target.value = "";
  setTimeout(() => { msg.hidden = true; }, 3000);
});
$("resetStats").addEventListener("click", async () => {
  await save({ blocked: 0, nags: 0, popups: 0, stats: { total: 0, days: {}, since: Date.now(), lastTs: Date.now() } });
  render();
});
$("resetAll").addEventListener("click", async () => {
  if (!$("resetAll").dataset.sure) {
    $("resetAll").dataset.sure = "1"; $("resetAll").textContent = t("d_sure");
    setTimeout(() => { delete $("resetAll").dataset.sure; $("resetAll").textContent = t("d_resetAll"); }, 4000);
    return;
  }
  await chrome.storage.local.clear();
  localStorage.removeItem("theme");
  await chrome.runtime.sendMessage({ type: "apply" });
  location.reload();
});

chrome.storage.onChanged.addListener((c) => { if (c.stats || c.blocked || c.nags || c.popups || c.allowlist || c.siteLevels || c.ytChannels || c.customCosmetic) render(); });
document.querySelectorAll("#themes input").forEach((i) => {
  i.checked = i.value === (localStorage.getItem("theme") || "dark");
  i.addEventListener("change", () => __skSetTheme(i.value));
});
route();
render();
