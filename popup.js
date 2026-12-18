const $ = (id) => document.getElementById(id);
const master = $("master");
const siteToggle = $("siteToggle");
let tab = null;
let host = null;
const COOKIE_LIST = "18";      // AdGuard Cookie Notices filter
let siteMode = null;           // is site ka apna level (agar hai)
let globalLevel = "optimal";

function say(text) { $("helpMsg").textContent = text; $("helpMsg").hidden = !text; }
async function setSiteMode(level) {
  say(t("p_applying"));
  const r = await chrome.runtime.sendMessage({ type: "siteLevel", host, level, tabId: tab.id });
  if (r?.ok) render(); else say(t("p_failed"));
}

$("ver").textContent = chrome.runtime.getManifest().version;

// Chhota number (12K, 1,2 Mio., 48 тыс.) UI ki bhasha me
const compact = new Intl.NumberFormat(UI_LOCALE, { notation: "compact", maximumFractionDigits: 1 });
const fmt = (n) => compact.format(Number(n) || 0);

async function pageCount() {
  if (!tab) return 0;
  const r = await chrome.runtime.sendMessage({ type: "pageCount", tabId: tab.id });
  return r ? r.count : null;
}

async function render() {
  const d = await chrome.storage.local.get({ enabled: true, allowlist: [], blocked: 0, stats: { total: 0 }, siteLevels: {}, level: "optimal", lists: [] });
  const paused = !!host && d.allowlist.includes(host);

  master.checked = d.enabled;
  document.body.classList.toggle("off", !d.enabled);
  document.body.classList.toggle("paused", d.enabled && paused);
  $("logo").src = d.enabled && !paused ? "icons/icon128.png" : "icons/icon128_off.png";

  if (!d.enabled) {
    $("statusTitle").textContent = t("p_offTitle");
    $("statusSub").textContent = t("p_offSub");
  } else if (paused) {
    $("statusTitle").textContent = t("p_pausedTitle");
    $("statusSub").textContent = t("p_pausedSub");
  } else {
    $("statusTitle").textContent = t("p_onTitle");
    $("statusSub").textContent = t("p_onSub");
  }

  $("ytCount").textContent = fmt(d.blocked);
  $("totalCount").textContent = fmt(d.stats?.total);
  const pc = d.enabled && !paused ? await pageCount() : 0;
  $("pageCount").textContent = pc === null ? "—" : fmt(pc);

  $("cookieToggle").checked = (d.lists || []).includes(COOKIE_LIST);
  $("help").hidden = !host || !d.enabled || paused;
  siteMode = host ? d.siteLevels[host] || null : null;
  globalLevel = d.level;
  $("resetMode").hidden = !siteMode;
  if (siteMode) say(siteMode === "complete" ? t("p_strong") : siteMode === "basic" ? t("p_gentle") : "");

  if (host) {
    $("host").textContent = host;
    $("favicon").textContent = host[0];
    // Tab ka apna favicon (Chrome pehle se rakhta hai); na mile to pehla akshar
    if (/^(https?:|data:image\/)/.test(tab.favIconUrl || "")) {
      const img = new Image();
      img.alt = "";
      img.onload = () => $("favicon").replaceChildren(img);
      img.src = tab.favIconUrl;
    }
    siteToggle.disabled = false;
    $("pickBtn").disabled = !d.enabled || paused;
    siteToggle.checked = !paused;
    $("siteSub").textContent = paused ? t("p_pausedTitle") : t("p_siteOn");
  } else {
    $("host").textContent = t("p_thisPage");
    $("favicon").textContent = "•";
    siteToggle.disabled = true;
    $("pickBtn").disabled = true;
    siteToggle.checked = false;
    $("siteSub").textContent = t("p_notHere");
  }
}

function needReload() {
  if (tab && host) $("notice").hidden = false;
}

master.addEventListener("change", async () => {
  await chrome.storage.local.set({ enabled: master.checked });
  needReload();
  render();
  renderChannel();
});

siteToggle.addEventListener("change", async () => {
  if (!host) return;
  const { allowlist } = await chrome.storage.local.get({ allowlist: [] });
  const list = siteToggle.checked ? allowlist.filter((h) => h !== host) : [...new Set([...allowlist, host])];
  await chrome.storage.local.set({ allowlist: list });
  needReload();
  render();
  renderChannel();
});

$("pickBtn").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "pick" });
  window.close();
});
$("dashBtn").addEventListener("click", () => chrome.runtime.openOptionsPage());

// "Still seeing ads": is site par sabse tez mode. Pehle se hai to seedha element picker batao.
$("adsBtn").addEventListener("click", () => {
  if ((siteMode || globalLevel) !== "complete") return setSiteMode("complete");
  say(t("p_adsMax", t("p_pick")));
});
// "Page looks broken": halka mode, phir bhi toota ho to is site par pause
$("brokenBtn").addEventListener("click", () => {
  if ((siteMode || globalLevel) !== "basic") return setSiteMode("basic");
  say(t("p_brokenMax"));
});
$("resetMode").addEventListener("click", async () => { await setSiteMode(null); say(""); });
// Report sirf clipboard me jaati hai; kahin bheji nahi jaati. Poora URL nahi, sirf site ka naam.
$("reportBtn").addEventListener("click", async () => {
  const s = await chrome.runtime.sendMessage({ type: "status" });
  const text = [
    `Site: ${host}`,
    `SerenBlock: ${chrome.runtime.getManifest().version}`,
    `Browser: ${(navigator.userAgent.match(/(Edg|OPR|Chrome)\/[\d.]+/) || ["unknown"])[0]}`,
    `Level: ${globalLevel}${siteMode ? ` (this site: ${siteMode})` : ""}`,
    `Lists: ${s.state.lists.join(", ")}`,
    `Lists not loaded: ${s.failedLists.join(", ") || "none"}`,
    "What I see: "
  ].join("\n");
  try { await navigator.clipboard.writeText(text); say(t("p_copied")); }
  catch (e) { say(t("p_copyFail")); }
});
$("cookieToggle").addEventListener("change", async (e) => {
  const on = e.target.checked;
  const cur = (await chrome.runtime.sendMessage({ type: "status" })).state.lists;
  await chrome.storage.local.set({ lists: on ? [...new Set([...cur, COOKIE_LIST])] : cur.filter((x) => x !== COOKIE_LIST) });
  needReload();
});

// YouTube video khula ho to us channel ke ads allow karne ka switch
let channel = null;
async function renderChannel() {
  channel = null;
  if (host && /(^|\.)youtube\.com$/.test(host)) channel = await chrome.tabs.sendMessage(tab.id, { type: "ytChannel" }, { frameId: 0 }).catch(() => null);
  $("channelRow").hidden = !channel;
  if (channel) { $("channelName").textContent = channel.name; $("channelToggle").checked = channel.allowed; }
}
$("channelToggle").addEventListener("change", async (e) => {
  const { ytChannels } = await chrome.storage.local.get({ ytChannels: [] });
  const rest = ytChannels.filter((c) => !(c.id && c.id === channel.id) && !(c.handle && c.handle === channel.handle));
  const me = { id: channel.id, handle: channel.handle, name: channel.name.slice(0, 100) };
  await chrome.storage.local.set({ ytChannels: e.target.checked ? [...rest, me] : rest });   // youtube.js khud page reload karta hai
});

$("reloadBtn").addEventListener("click", () => {
  if (tab) chrome.tabs.reload(tab.id);
  window.close();
});

chrome.tabs.query({ active: true, currentWindow: true }, ([t]) => {
  tab = t || null;
  try {
    const u = new URL(t.url);
    if (u.protocol === "http:" || u.protocol === "https:") host = u.hostname.replace(/^www\./, "");
  } catch (e) {}
  render();
  renderChannel();
});
