// SerenBlock background (service worker)
// - filter lists on/off, allowlist, custom rules
// - har page par cosmetic CSS + scriptlets lagana
// - pop-up tab blocker, stats, context menu, keyboard shortcuts
importScripts("lib/scriptlets.js");

const VERSION = chrome.runtime.getManifest().version;
const ALLOW_RULE_ID = 1;      // dynamic rule: saari allowed sites ek hi rule me
const CUSTOM_RULE_ID = 2;     // dynamic rule: user ke saare blocked domains ek hi rule me
const msg = (k) => chrome.i18n.getMessage(k);
const EXT_ORIGIN = chrome.runtime.getURL("");
const ICON_ON = { 16: "icons/icon16.png", 32: "icons/icon32.png", 48: "icons/icon48.png", 128: "icons/icon128.png" };
const ICON_OFF = { 16: "icons/icon16_off.png", 32: "icons/icon32_off.png", 48: "icons/icon48_off.png", 128: "icons/icon128_off.png" };

// Naye tab me khulne wale pop-up / pop-under ad networks
const POPUP_AD_HOSTS = [
  "popads.net", "popcash.net", "propellerads.com", "propellerclick.com", "onclickads.net", "onclkds.com",
  "adcash.com", "exoclick.com", "exosrv.com", "juicyads.com", "hilltopads.net", "hilltopads.com",
  "adsterra.com", "adsterratools.com", "clickadu.com", "popmyads.com", "poptm.com", "admaven.com",
  "ad-maven.com", "trafficjunky.net", "trafficstars.com", "tsyndicate.com", "adspyglass.com",
  "pushance.com", "richpush.co", "monetag.com", "profitablegatecpm.com", "highperformanceformat.com",
  "toprevenuegate.com", "effectivegatecpm.com", "highrevenuecpm.com", "clickaine.com", "galaksion.com"
];

const DEFAULTS = {
  enabled: true,
  allowlist: [],
  level: "optimal",           // basic | optimal | complete
  lists: null,                // enabled list ids (null = defaults)
  customDomains: [],          // user ke block kiye domains
  customCosmetic: {},         // host -> [selectors] (element picker)
  ytChannels: [],             // YouTube channels jinke ads user dekhna chahta hai: {id, handle, name}
  siteLevels: {},             // host -> level, sirf us site ke liye ("Still seeing ads" / "Page looks broken")
  features: { popupTabs: true, nagRemover: true, ytSkip: true, badge: true, collapse: true, twitchAds: true },
  blocked: 0, nags: 0, popups: 0,
  stats: { total: 0, days: {}, since: 0, lastTs: 0 }
};

// ---------- helpers ----------
const hostOf = (url) => {
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : null;
  } catch (e) { return null; }
};
const isHost = (h) => typeof h === "string" && h.length < 254 && /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/i.test(h) && h !== "__proto__";
const matchHost = (host, list) => !!host && list.some((h) => host === h || host.endsWith("." + h));
// Element picker ka selector: sirf ek saada CSS selector, koi extra CSS nahi
const isSafeSelector = (s) => typeof s === "string" && s.length > 0 && s.length < 500 && !/[{};@]|\/\*/.test(s);

const LEVELS = ["basic", "optimal", "complete"];
// Is site par kaunsa level lagega: site ka apna (sabse lamba milta host), warna sab ke liye wala
function levelFor(st, host) {
  let best = null;
  for (const h of Object.keys(st.siteLevels || {})) {
    if (matchHost(host, [h]) && (!best || h.length > best.length)) best = h;
  }
  return best && LEVELS.includes(st.siteLevels[best]) ? st.siteLevels[best] : st.level;
}

let stateCache = null;
async function getState() {
  if (stateCache) return stateCache;
  const d = await chrome.storage.local.get(DEFAULTS);
  d.features = { ...DEFAULTS.features, ...(d.features || {}) };
  const meta = await getListMeta();
  // Update me hatayi gayi list purani settings me reh sakti hai: use chhod do
  d.lists = d.lists ? d.lists.filter((id) => meta.lists[id]) : meta.defaults;
  stateCache = d;
  return d;
}
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== "local") return;
  stateCache = null;
  if (c.enabled || c.allowlist || c.lists || c.customDomains || c.features || c.level || c.siteLevels) applyState();
});

let listMeta = null;
async function getListMeta() {
  if (listMeta) return listMeta;
  const lists = await (await fetch(chrome.runtime.getURL("data/lists.json"))).json();
  const defaults = Object.keys(lists).filter((id) => lists[id].def);
  listMeta = { lists, defaults };
  return listMeta;
}

// ---------- apply state: rulesets, dynamic rules, icon ----------
let applying = Promise.resolve();
function applyState() {
  applying = applying.then(doApply).catch((e) => console.warn("applyState", e));
  return applying;
}

async function doApply() {
  stateCache = null;
  const st = await getState();
  const { lists } = await getListMeta();
  // Chrome ki rule jagah kam ho to sabse zaroori list pehle: ads, bhasha, security ... sabse badi tracking list aakhir me
  const RANK = { ads: 0, regional: 1, security: 2, annoyances: 3, social: 4, privacy: 5 };
  const all = Object.keys(lists)
    .sort((a, b) => (RANK[lists[a].group] ?? 9) - (RANK[lists[b].group] ?? 9) || lists[a].rules - lists[b].rules)
    .map((id) => "f" + id);
  const want = new Set(st.enabled ? ["ad_rules", ...st.lists.map((id) => "f" + id)] : []);
  const current = new Set(await chrome.declarativeNetRequest.getEnabledRulesets());

  const disable = [...current].filter((id) => !want.has(id));
  if (disable.length) await chrome.declarativeNetRequest.updateEnabledRulesets({ disableRulesetIds: disable });

  // Ek-ek karke chalu karo: rule limit khatam ho to baaki chhod do, crash nahi
  let failed = [];
  const enable = async (id) => {
    try { await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: [id] }); return true; }
    catch (e) { return false; }
  };
  for (const id of ["ad_rules", ...all]) {
    if (!want.has(id) || current.has(id)) continue;
    if (!(await enable(id))) failed.push(id);
  }
  // Zaroori list ke liye jagah nahi, par badi tracking list chalu hai? Use hatakar dobara koshish karo
  const BIG = "f3";
  if (failed.length && !failed.includes(BIG) && want.has(BIG)) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({ disableRulesetIds: [BIG] });
    const still = [];
    for (const id of failed) if (!(await enable(id))) still.push(id);
    if (!(await enable(BIG))) still.push(BIG);
    failed = still;
  }
  failed = failed.map((id) => id.replace(/^f/, ""));
  await chrome.storage.session.set({ failedLists: failed });

  // Dynamic rules: allowlist + custom blocked domains
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const addRules = [];
  if (st.allowlist.length) addRules.push({
    id: ALLOW_RULE_ID, priority: 2000000,
    action: { type: "allowAllRequests" },
    condition: { requestDomains: [...new Set(st.allowlist)], resourceTypes: ["main_frame", "sub_frame"] }
  });
  if (st.enabled && st.customDomains.length) addRules.push({
    id: CUSTOM_RULE_ID, priority: 3000,
    action: { type: "block" },
    condition: { requestDomains: [...new Set(st.customDomains)], resourceTypes: ["script", "image", "sub_frame", "xmlhttprequest", "media", "ping", "other", "stylesheet", "object", "font", "websocket"] }
  });
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules });

  await chrome.declarativeNetRequest.setExtensionActionOptions({
    displayActionCountAsBadgeText: st.enabled && st.features.badge
  });
  chrome.action.setBadgeBackgroundColor({ color: "#E8925A" });
  chrome.action.setBadgeTextColor?.({ color: "#0B0B0D" });
  await chrome.action.setIcon({ path: st.enabled ? ICON_ON : ICON_OFF });
  const tabs = await chrome.tabs.query({});
  tabs.forEach((t) => updateTabIcon(t.id, t.url, st));
  setupMenus(st);
  registerScriptlets(st);
}

// Scriptlets ko pehle se register karo taaki ve page ke apne scripts se PEHLE chalein.
// Ye kuch second leta hai, isliye alag qataar me chalta hai (baaki settings turant lagti hain).
let scrQueue = Promise.resolve();
function registerScriptlets(st) {
  scrQueue = scrQueue.then(() => doRegisterScriptlets(st)).catch((e) => console.warn("scriptlets", e));
  return scrQueue;
}
async function doRegisterScriptlets(st) {
  const on = st.enabled && st.level !== "basic";
  const listSig = JSON.stringify([VERSION, on, on ? [...st.lists].sort() : []]);
  // Jin sites par scriptlets nahi chalne chahiye: paused + "Basic" mode wali
  const skipHosts = [...new Set([...st.allowlist, ...Object.keys(st.siteLevels || {}).filter((h) => st.siteLevels[h] === "basic")])].sort();
  const allowSig = JSON.stringify(on ? skipHosts : []);
  const prev = await chrome.storage.local.get({ scrListSig: null, scrAllowSig: null });
  const existing = (await chrome.scripting.getRegisteredContentScripts()).filter((x) => x.id.startsWith("scr-"));
  const exclude = skipHosts.flatMap((h) => [`*://${h}/*`, `*://*.${h}/*`]);

  if (listSig === prev.scrListSig && (existing.length > 0 || !on)) {
    // Sirf allowed sites badli hain: halka update
    if (allowSig !== prev.scrAllowSig && existing.length) {
      await chrome.scripting.updateContentScripts(existing.map((x) => ({ id: x.id, excludeMatches: exclude }))).catch(() => {});
      await chrome.storage.local.set({ scrAllowSig: allowSig });
    }
    return;
  }
  await chrome.storage.local.set({ scrListSig: null });   // beech me fail ho to agli baar dobara banao
  if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: existing.map((x) => x.id) });
  if (on) {
    const index = (await loadJSON("data/scr/index.json")) || {};
    const scripts = [];
    for (const id of st.lists) {
      for (const [k, sh] of (index[id] || []).entries()) {
        const script = {
          id: `scr-${id}-${k}`,
          js: ["lib/scriptlets-main.js", sh.file, "lib/scriptlets-cleanup.js"],
          matches: sh.domains.map((d) => (/^[\d.]+$/.test(d) ? `*://${d}/*` : `*://*.${d}/*`)),
          runAt: "document_start", world: "MAIN", allFrames: true, persistAcrossSessions: true
        };
        if (exclude.length) script.excludeMatches = exclude;
        scripts.push(script);
      }
    }
    try { await chrome.scripting.registerContentScripts(scripts); }
    catch (e) {
      // Ek saath na ho paye to ek-ek karke
      for (const sc of scripts) {
        try { await chrome.scripting.registerContentScripts([sc]); } catch (e2) { console.warn("scriptlet register", sc.id, String(e2)); }
      }
    }
  }
  await chrome.storage.local.set({ scrListSig: listSig, scrAllowSig: allowSig });
}

// Registered (document_start) scriptlets taiyaar hain? Tab onCommitted wala raasta
// sirf wahi scriptlets chalayega jo registered scripts nahi kar sakte ("example.*" wale).
async function scriptletsRegistered(st) {
  const listSig = JSON.stringify([VERSION, true, [...st.lists].sort()]);
  const { scrListSig } = await chrome.storage.local.get({ scrListSig: null });
  return scrListSig === listSig;
}

function updateTabIcon(tabId, url, st) {
  const on = st.enabled && !matchHost(hostOf(url), st.allowlist);
  chrome.action.setIcon({ tabId, path: on ? ICON_ON : ICON_OFF }).catch(() => {});
  chrome.action.setTitle({
    tabId,
    title: !st.enabled ? msg("titleOff") : on ? msg("titleOn") : msg("titlePaused")
  }).catch(() => {});
}

// ---------- cosmetic + scriptlet data ----------
const dataCache = new Map();
function loadJSON(path) {
  if (!dataCache.has(path)) {
    dataCache.set(path, fetch(chrome.runtime.getURL(path)).then((r) => r.json()).catch(() => null));
  }
  return dataCache.get(path);
}

// "a.b.example.co.uk" -> saare suffix + wildcard-TLD ("example.*") keys
function hostKeys(host) {
  const labels = host.split(".");
  const keys = new Set();
  for (let i = 0; i < labels.length; i++) {
    const sub = labels.slice(i);
    if (sub.length >= 2 || i === 0) keys.add(sub.join("."));
    for (const drop of [1, 2]) {
      if (sub.length - drop >= 1) keys.add(sub.slice(0, sub.length - drop).join(".") + ".*");
    }
  }
  return [...keys];
}

function collect(map, keys, into) {
  if (!map) return;
  for (const k of keys) {
    const v = map[k];
    if (v) for (const x of v) into.push(x);
  }
}

function cssFor(selectors) {
  let css = "";
  for (let i = 0; i < selectors.length; i += 40) {
    css += selectors.slice(i, i + 40).join(",\n") + "{display:none!important}\n";
  }
  return css;
}

async function injectForFrame(tabId, frameId, url) {
  const host = hostOf(url);
  if (!host) return;
  const st = await getState();
  if (!st.enabled) return;
  let topHost = host;
  if (frameId !== 0) {
    try { topHost = hostOf((await chrome.tabs.get(tabId)).url) || host; } catch (e) { return; }
  }
  if (matchHost(topHost, st.allowlist)) return;
  if (matchHost(topHost, ["youtube.com"]) && (await ytAllowTabs()).includes(tabId)) return;

  const target = { tabId, frameIds: [frameId] };
  const keys = hostKeys(host);
  const insert = (details) => chrome.scripting.insertCSS({ target, origin: "USER", ...details }).catch(() => {});

  // 1) User ke apne (element picker) rules — hamesha
  const mine = [];
  collect(st.customCosmetic, keys, mine);
  for (let i = mine.length - 1; i >= 0; i--) if (!isSafeSelector(mine[i])) mine.splice(i, 1);
  if (mine.length) insert({ css: cssFor(mine) });

  const level = levelFor(st, topHost);
  if (level === "basic") return;
  const { lists } = await getListMeta();

  // 2) Site-specific cosmetic rules + CSS fixes
  const spec = [], exc = [], rawCss = [];
  let noGeneric = false, noCosmetic = false;      // list kehti hai: is site par CSS mat lagao ($generichide / $elemhide)
  const cos = await Promise.all(st.lists.map((id) => loadJSON(`data/cosmetic_${id}.json`)));
  for (const c of cos) {
    if (!c) continue;
    collect(c.specific, keys, spec);
    collect(c.exceptions, keys, exc);
    collect(c.css, keys, rawCss);
    if (c.noGeneric?.some((h) => keys.includes(h))) noGeneric = true;
    if (c.noCosmetic?.some((h) => keys.includes(h))) noCosmetic = true;
  }
  const excSet = new Set(exc);
  const finalSpec = [...new Set(spec)].filter((s) => !excSet.has(s));
  if (!noCosmetic && (finalSpec.length || rawCss.length)) insert({ css: cssFor(finalSpec) + rawCss.join("\n") });

  // 3) Generic cosmetic rules — sirf "complete" level me
  if (level === "complete" && !noGeneric && !noCosmetic) {
    for (const id of st.lists) {
      if (!lists[id]?.hasGeneric) continue;
      if (!excSet.size) insert({ files: [`data/generic_${id}.css`] });
      else {
        const gen = await loadJSON(`data/generic_${id}.json`);
        if (gen) insert({ css: cssFor(gen.filter((s) => !excSet.has(s))) });
      }
    }
  }

  // 4) Scriptlets (anti-adblock todne wale chhote scripts) — page ke apne JS world me
  // Registered scripts sirf exact domains sambhalte hain; "example.*" wale yahan se.
  const callKeys = (await scriptletsRegistered(st)) ? keys.filter((k) => k.endsWith(".*")) : keys;
  if (!callKeys.length) return;
  const calls = [], callExc = [];
  const scr = await Promise.all(st.lists.map((id) => loadJSON(`data/scriptlets_${id}.json`)));
  for (const s of scr) {
    if (!s) continue;
    collect(s.rules, callKeys, calls);
    collect(s.exc, keys, callExc);
  }
  if (!calls.length) return;
  const excKeys = new Set(callExc.map((c) => JSON.stringify(c)));
  const excNames = new Set(callExc.filter((c) => c.length === 1).map((c) => c[0]));
  const seen = new Set();
  for (const call of calls) {
    const key = JSON.stringify(call);
    if (seen.has(key) || excKeys.has(key) || excNames.has(call[0])) continue;
    seen.add(key);
    const [name, ...args] = call;
    const func = self.skGetScriptlet(name);
    if (typeof func !== "function") continue;
    const source = { name, args, engine: "serenblock", version: VERSION, verbose: false, domainName: host, uniqueId: key };
    chrome.scripting.executeScript({ target, world: "MAIN", injectImmediately: true, func, args: [source, args] })
      .catch(() => {});
  }
}

chrome.webNavigation.onCommitted.addListener((d) => {
  if (d.url.startsWith("http")) injectForFrame(d.tabId, d.frameId, d.url);
});

// ---------- YouTube: "Allow ads on this channel" ----------
// Jis tab me allow kiya hua channel khula hai, us tab ke YouTube page par kuch block nahi hota.
const YT_RULE_ID = 1;         // session rule
const ytAllowTabs = async () => (await chrome.storage.session.get({ ytAllowTabs: [] })).ytAllowTabs;
let ytQueue = Promise.resolve();
function setYtAllow(tabId, on) {
  ytQueue = ytQueue.then(async () => {
    const cur = await ytAllowTabs();
    if (cur.includes(tabId) === on) return;
    const next = on ? [...cur, tabId] : cur.filter((t) => t !== tabId);
    await chrome.storage.session.set({ ytAllowTabs: next });
    await chrome.declarativeNetRequest.updateSessionRules({
      removeRuleIds: [YT_RULE_ID],
      addRules: next.length ? [{
        id: YT_RULE_ID, priority: 2000000, action: { type: "allowAllRequests" },
        condition: { tabIds: next, requestDomains: ["youtube.com"], resourceTypes: ["main_frame"] }
      }] : []
    });
  }).catch((e) => console.warn("ytAllow", e));
  return ytQueue;
}
chrome.tabs.onRemoved.addListener((tabId) => setYtAllow(tabId, false));

// ---------- pop-up tab blocker ----------
const newTabs = new Map(); // tabId -> opener tabId
const SEARCH_HOST = /^(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com|search\.brave\.com|yandex\.[a-z.]+|ecosia\.org)$/;
// Hamari ads list ke ~60,000 hosts (tools/update-lists.mjs). Pehla naya tab khulne par hi load hote hain.
let popupHosts = null;
async function isPopupAdHost(host) {
  if (!popupHosts) popupHosts = fetch(chrome.runtime.getURL("data/popup_hosts.json")).then((r) => r.json()).then((a) => new Set(a)).catch(() => new Set());
  const set = await popupHosts;
  const p = host.split(".");
  for (let i = 0; i <= p.length - 2; i++) if (set.has(p.slice(i).join("."))) return true;
  return false;
}
chrome.tabs.onCreated.addListener((tab) => {
  if (tab.openerTabId != null) {
    newTabs.set(tab.id, tab.openerTabId);
    setTimeout(() => newTabs.delete(tab.id), 8000);
    checkPopupTab(tab.id, tab.pendingUrl || tab.url);
  }
});
// Sabse pehla ishara, poore URL ke saath (tabs.onCreated me URL aksar khaali hota hai, jab tak ad site jawab na de)
chrome.webNavigation.onCreatedNavigationTarget.addListener(({ tabId, sourceTabId, url }) => {
  if (!newTabs.has(tabId)) { newTabs.set(tabId, sourceTabId); setTimeout(() => newTabs.delete(tabId), 8000); }
  checkPopupTab(tabId, url);
});
async function checkPopupTab(tabId, url) {
  if (!newTabs.has(tabId)) return;
  const host = hostOf(url);
  if (!host) return;
  const st = await getState();
  if (!st.enabled || !st.features.popupTabs) return;
  if (!matchHost(host, POPUP_AD_HOSTS) && !(await isPopupAdHost(host))) return;
  if (!newTabs.has(tabId)) return;
  let openerHost = null;
  try { openerHost = hostOf((await chrome.tabs.get(newTabs.get(tabId))).url); } catch (e) {}
  // Paused site, ya user ne khud isi site / search se link khola: band mat karo
  if (!openerHost || matchHost(openerHost, st.allowlist) || matchHost(host, st.allowlist)) return;
  if (SEARCH_HOST.test(openerHost) || host === openerHost || matchHost(host, [openerHost])) return;
  if (!newTabs.delete(tabId)) return;      // doosre event ne pehle hi band kar diya
  chrome.tabs.remove(tabId).catch(() => {});
  const d = await chrome.storage.local.get({ popups: 0 });
  chrome.storage.local.set({ popups: d.popups + 1 });
}

chrome.tabs.onUpdated.addListener(async (tabId, info, tab) => {
  if (info.url) checkPopupTab(tabId, info.url);
  if (!info.url && info.status !== "loading") return;
  updateTabIcon(tabId, tab.url, await getState());
});
chrome.tabs.onRemoved.addListener((tabId) => newTabs.delete(tabId));

// ---------- stats: har minute block hui requests gino ----------
const today = () => new Date().toISOString().slice(0, 10);
async function collectStats() {
  const st = await getState();
  if (!st.enabled) return;
  const stats = { ...DEFAULTS.stats, ...(st.stats || {}) };
  const now = Date.now();
  let n = 0;
  try {
    const r = await chrome.declarativeNetRequest.getMatchedRules({ minTimeStamp: stats.lastTs || now - 60000 });
    n = r.rulesMatchedInfo.length;
  } catch (e) { return; }
  if (!n && stats.since) return;   // kuch naya nahi: storage likhna (aur UI re-render) bachao
  stats.lastTs = now;
  if (!stats.since) stats.since = now;
  if (n) {
    stats.total += n;
    const d = today();
    stats.days[d] = (stats.days[d] || 0) + n;
    const keep = Object.keys(stats.days).sort().slice(-30);
    stats.days = Object.fromEntries(keep.map((k) => [k, stats.days[k]]));
  }
  await chrome.storage.local.set({ stats });
}
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "stats") collectStats(); });

// ---------- site pause toggle, element picker ----------
async function toggleSite(tab) {
  const host = hostOf(tab?.url);
  if (!host) return;
  const { allowlist } = await chrome.storage.local.get({ allowlist: [] });
  const list = allowlist.includes(host) ? allowlist.filter((h) => h !== host) : [...allowlist, host];
  await chrome.storage.local.set({ allowlist: list });
  await applyState();
  chrome.tabs.reload(tab.id);
}

async function startPicker(tab) {
  if (!tab?.id || !hostOf(tab.url)) return;
  await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ["picker.css"] }).catch(() => {});
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["picker.js"] }).catch(() => {});
}

function setupMenus(st) {
  const quiet = () => void chrome.runtime.lastError;   // do apply ek saath chalein to duplicate id
  chrome.contextMenus.removeAll(() => {
    if (!st.enabled) return;
    chrome.contextMenus.create({ id: "pick", title: msg("menuPick"), contexts: ["page", "image", "frame", "link"] }, quiet);
    chrome.contextMenus.create({ id: "pause", title: msg("menuPause"), contexts: ["page", "action"] }, quiet);
    chrome.contextMenus.create({ id: "dash", title: msg("menuDash"), contexts: ["action"] }, quiet);
  });
}
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "pick") startPicker(tab);
  if (info.menuItemId === "pause") toggleSite(tab);
  if (info.menuItemId === "dash") chrome.runtime.openOptionsPage();
});
chrome.commands.onCommand.addListener(async (cmd) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (cmd === "toggle-site") toggleSite(tab);
  if (cmd === "pick-element") startPicker(tab);
});

// ---------- messages (popup, dashboard, picker) ----------
// Counters (nags, YouTube ads) ek qataar me badhao: kai frames ek saath likhein to ginti na khoye
const COUNTERS = new Set(["nags", "blocked"]);
let bumpQueue = Promise.resolve();
function bump(key) {
  bumpQueue = bumpQueue.then(async () => {
    const d = await chrome.storage.local.get({ [key]: 0 });
    await chrome.storage.local.set({ [key]: (d[key] || 0) + 1 });
  }).catch(() => {});
}


chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== "string") return false;
  const fromExtPage = typeof sender.url === "string" && sender.url.startsWith(EXT_ORIGIN);
  if (msg.type === "bump") {
    if (COUNTERS.has(msg.key)) bump(msg.key);
    return false;
  }
  (async () => {
    if (msg.type === "ytAllow") {
      if (!sender.tab || sender.frameId !== 0 || !matchHost(hostOf(sender.url), ["youtube.com"])) return { ok: false };
      await setYtAllow(sender.tab.id, msg.on === true);
      return { ok: true };
    }
    if (msg.type === "addCosmetic") {
      const host = hostOf(sender.tab?.url);
      if (!host || !sender.tab || !isSafeSelector(msg.selector)) return { ok: false };
      const { customCosmetic } = await chrome.storage.local.get({ customCosmetic: {} });
      customCosmetic[host] = [...new Set([...(customCosmetic[host] || []), msg.selector])];
      await chrome.storage.local.set({ customCosmetic });
      await chrome.scripting.insertCSS({ target: { tabId: sender.tab.id }, origin: "USER", css: cssFor([msg.selector]) }).catch(() => {});
      return { ok: true };
    }
    // Baaki sab sirf extension ke apne pages (popup, dashboard) se
    if (!fromExtPage) return null;
    if (msg.type === "pick") {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await startPicker(tab);
      return { ok: true };
    }
    if (msg.type === "status") {
      const st = await getState();
      const { lists } = await getListMeta();
      const { failedLists = [] } = await chrome.storage.session.get({ failedLists: [] });
      const enabledSets = await chrome.declarativeNetRequest.getEnabledRulesets();
      const available = await chrome.declarativeNetRequest.getAvailableStaticRuleCount();
      return { state: st, lists, failedLists, enabledSets, available };
    }
    // Popup: is site ka level badlo (level null = wapas normal), lagne ke baad hi page reload karo
    if (msg.type === "siteLevel") {
      if (!isHost(msg.host) || (msg.level !== null && !LEVELS.includes(msg.level))) return { ok: false };
      const { siteLevels } = await chrome.storage.local.get({ siteLevels: {} });
      if (msg.level === null) delete siteLevels[msg.host]; else siteLevels[msg.host] = msg.level;
      await chrome.storage.local.set({ siteLevels });
      await applyState();
      await scrQueue;
      if (Number.isInteger(msg.tabId)) chrome.tabs.reload(msg.tabId).catch(() => {});
      return { ok: true };
    }
    if (msg.type === "apply") { await applyState(); return { ok: true }; }
    if (msg.type === "pageCount") {
      if (!Number.isInteger(msg.tabId)) return { count: null };
      try {
        const r = await chrome.declarativeNetRequest.getMatchedRules({ tabId: msg.tabId });
        return { count: r.rulesMatchedInfo.length };
      } catch (e) { return { count: null }; }
    }
    return null;
  })().then(sendResponse, () => sendResponse(null));
  return true;
});

// ---------- install / startup ----------
chrome.runtime.onInstalled.addListener(async (info) => {
  const { lists, defaults } = await getListMeta();
  const cur = await chrome.storage.local.get({ lists: null });
  if (!cur.lists) {
    // Browser ki bhasha ke hisaab se regional list apne-aap chalu
    const lang = (chrome.i18n.getUILanguage() || "en").slice(0, 2).toLowerCase();
    const regional = Object.keys(lists).filter((id) => lists[id].langs?.includes(lang));
    await chrome.storage.local.set({ lists: [...defaults, ...regional] });
  }
  chrome.alarms.create("stats", { periodInMinutes: 1 });
  if (info.reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html#welcome") });
  await applyState();
});
chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("stats", { periodInMinutes: 1 });
  applyState();
});
