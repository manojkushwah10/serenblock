// SerenBlock: Chrome Web Store me bhejne se pehle static checks.
// Chalayein:  node tools/validate.mjs
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const errors = [], warns = [];
const err = (m) => errors.push(m), warn = (m) => warns.push(m);
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const json = (p) => JSON.parse(read(p));
const exists = (p) => existsSync(join(ROOT, p.replace(/^\//, "")));

// Chrome ki limits (chrome.declarativeNetRequest constants)
const MAX_STATIC_RULESETS = 100, MAX_ENABLED_RULESETS = 50, MAX_REGEX = 1000, GUARANTEED_STATIC = 30000;

const m = json("manifest.json");
if (m.manifest_version !== 3) err("manifest_version 3 hona chahiye");
if (!/^\d+(\.\d+){0,3}$/.test(m.version)) err("version format galat: " + m.version);
// Store/licence: ye lists dobara na aa jayein, aur paywall todne wale rules na hon (update-lists.mjs unhe nikaalta hai)
// 208 URLhaus aur 255 OpenPhish: commercial/product use par rok; 216: CC BY-NC-SA (GPL ke saath nahi chalta)
const listIds = Object.keys(json("data/lists.json"));
for (const id of ["208", "216", "255"]) if (listIds.includes(id)) err(`list ${id}: licence redistribution ki ijazat nahi deta`);
for (const id of listIds) for (const r of json(`rulesets/${id}.json`))
  if (/^(block|redirect)$/.test(r.action.type) && /paywall|poool\.fr/i.test(r.condition.urlFilter || r.condition.regexFilter || "")) err(`rulesets/${id}.json rule ${r.id}: paywall rule (store policy)`);

// Bhashayein: har locale me wahi keys hon jo English me (dashboard "d_" sirf jahan poora ho), aur lambai ki seema
const locales = readdirSync(join(ROOT, "_locales")).filter((d) => !d.startsWith("."));
const en = json(`_locales/${m.default_locale}/messages.json`);
for (const l of locales) {
  const x = json(`_locales/${l}/messages.json`), keys = Object.keys(x);
  if (x.appDesc.message.length > 132) err(`${l}: description ${x.appDesc.message.length} chars (max 132)`);
  if (x.appName.message.length > 75) err(`${l}: name 75 chars se lamba`);
  const dash = keys.some((k) => k.startsWith("d_"));
  for (const k of Object.keys(en)) if (!x[k] && (dash || !k.startsWith("d_"))) err(`${l}: "${k}" ka anuvaad nahi`);
  for (const k of keys) {
    if (!en[k]) err(`${l}: "${k}" English me nahi`);
    else if (Object.keys(en[k].placeholders || {}).join() !== Object.keys(x[k].placeholders || {}).join()) err(`${l}: "${k}" ke placeholders alag`);
  }
}
for (const f of ["popup.html", "dashboard.html", "popup.js", "dashboard.js", "background.js", "picker.js", "twitch.js"])
  for (const k of read(f).matchAll(/data-i18n(?:-title)?="(\w+)"|\b(?:t|msg|getMessage)\("(\w+)"[,)]/g)) if (!en[k[1] || k[2]]) err(`${f}: message "${k[1] || k[2]}" nahi mila`);
for (const [, p] of Object.entries({ ...m.icons, ...m.action?.default_icon })) if (!exists(p)) err("icon missing: " + p);
for (const p of [m.background?.service_worker, m.action?.default_popup, m.options_ui?.page]) if (p && !exists(p)) err("file missing: " + p);
for (const cs of m.content_scripts || []) for (const p of [...(cs.js || []), ...(cs.css || [])]) if (!exists(p)) err("content script missing: " + p);
if ((m.permissions || []).includes("activeTab") && (m.host_permissions || []).includes("<all_urls>")) warn("activeTab bekaar hai jab <all_urls> hai");
for (const w of m.web_accessible_resources || []) if (!w.use_dynamic_url) warn("web_accessible_resources me use_dynamic_url nahi: sites extension pakad sakti hain");

// Rulesets
const rr = m.declarative_net_request?.rule_resources || [];
if (rr.length > MAX_STATIC_RULESETS) err(`${rr.length} rulesets (max ${MAX_STATIC_RULESETS})`);
const enabled = rr.filter((r) => r.enabled);
if (enabled.length > MAX_ENABLED_RULESETS) err(`${enabled.length} enabled rulesets (max ${MAX_ENABLED_RULESETS})`);
let enabledRules = 0, enabledRegex = 0, totalRules = 0;
const ids = new Set();
for (const r of rr) {
  if (ids.has(r.id)) err("duplicate ruleset id " + r.id);
  ids.add(r.id);
  if (!exists(r.path)) { err("ruleset missing: " + r.path); continue; }
  let rules;
  try { rules = json(r.path); } catch (e) { err(`${r.path}: JSON galat (${e.message})`); continue; }
  const seen = new Set();
  let regex = 0;
  for (const x of rules) {
    if (!Number.isInteger(x.id) || x.id < 1) err(`${r.path}: rule id galat ${x.id}`);
    if (seen.has(x.id)) err(`${r.path}: duplicate rule id ${x.id}`);
    seen.add(x.id);
    if (x.condition?.regexFilter) regex++;
    const ep = x.action?.redirect?.extensionPath;
    if (ep && !exists(ep)) err(`${r.path}: redirect file missing ${ep}`);
  }
  totalRules += rules.length;
  if (r.enabled) { enabledRules += rules.length; enabledRegex += regex; }
}
if (enabledRegex > MAX_REGEX) err(`enabled regex rules ${enabledRegex} (max ${MAX_REGEX})`);
if (enabledRules > GUARANTEED_STATIC) {
  warn(`default enabled static rules ${enabledRules.toLocaleString()} > guaranteed ${GUARANTEED_STATIC.toLocaleString()}: ` +
       "baaki rules Chrome ke shared pool (300k, sab extensions ka) se milte hain — doosre ad blocker hon to kuch lists band reh sakti hain (dashboard dikhata hai).");
}

// lists.json <-> manifest
const lists = json("data/lists.json");
for (const id of Object.keys(lists)) if (!rr.some((r) => r.id === "f" + id)) err(`lists.json id ${id} ka ruleset manifest me nahi`);

// Registered scriptlet shards
const idx = json("data/scr/index.json");
for (const shards of Object.values(idx)) for (const sh of shards) if (!exists(sh.file)) err("scriptlet shard missing: " + sh.file);

// JS syntax
const jsFiles = [];
const walk = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).forEach((e) => {
  const p = d ? `${d}/${e.name}` : e.name;
  if (e.isDirectory()) { if (!["tools", "node_modules", ".git", "dist"].includes(e.name)) walk(p); }
  else if (p.endsWith(".js")) jsFiles.push(p);
});
walk("");
for (const f of jsFiles) {
  try { execFileSync(process.execPath, ["--check", join(ROOT, f)], { stdio: "pipe" }); }
  catch (e) { err(`syntax error: ${f}\n${String(e.stderr).slice(0, 400)}`); }
}

// Remote code / unsafe patterns (sirf hamara apna code; lib/ aur data/ third-party hain)
const OWN = ["background.js", "content.js", "youtube.js", "settings.js", "popup.js", "dashboard.js", "picker.js", "twitch.js", "i18n.js", "theme.js"];
for (const f of OWN) {
  const s = read(f);
  if (/\beval\s*\(|new\s+Function\s*\(/.test(s)) err(`${f}: eval/new Function (store policy)`);
  if (/https?:\/\/[^"'`\s]+\.js/.test(s)) err(`${f}: remote script URL`);
  if (/\.innerHTML\s*=/.test(s) && f !== "picker.js") warn(`${f}: innerHTML use — XSS check karein`);
}
for (const f of ["popup.html", "dashboard.html"]) {
  const s = read(f);
  if (/<script(?![^>]*\bsrc=)[^>]*>/.test(s)) err(`${f}: inline <script> (MV3 CSP block karega)`);
  if (/<script[^>]+src=["']https?:/.test(s)) err(`${f}: remote script`);
  if (/\son[a-z]+=/.test(s)) err(`${f}: inline event handler`);
}

// Size
let bytes = 0;
const size = (d) => readdirSync(join(ROOT, d), { withFileTypes: true }).forEach((e) => {
  const p = d ? `${d}/${e.name}` : e.name;
  if (e.isDirectory()) { if (!["tools", "dist", ".git", "docs", ".github"].includes(e.name)) size(p); }
  else bytes += statSync(join(ROOT, p)).size;
});
size("");

console.log(`SerenBlock ${m.version}`);
console.log(`  rulesets: ${rr.length} (${enabled.length} on by default), rules: ${totalRules.toLocaleString()} total, ${enabledRules.toLocaleString()} on by default, regex on: ${enabledRegex}`);
console.log(`  languages: ${locales.join(", ")}\n  JS files checked: ${jsFiles.length}, package size: ${(bytes / 1048576).toFixed(1)} MB`);
warns.forEach((w) => console.log("  WARN  " + w));
errors.forEach((e) => console.log("  ERROR " + e));
console.log(errors.length ? `\nFAIL: ${errors.length} error(s)` : "\nPASS");
process.exit(errors.length ? 1 : 0);
