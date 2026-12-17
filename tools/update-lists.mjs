// Filter lists ko taaza karna: AdGuard ke @adguard/dnr-rulesets npm package se.
//   node tools/update-lists.mjs            naya package download karke sab kuch dobara banao
//   node tools/update-lists.mjs --bump     saath me manifest ka version bhi badhao (2.3.0 -> 2.3.1)
//   node tools/update-lists.mjs --from DIR pehle se khola hua package use karo
//   node tools/update-lists.mjs --out DIR  project ke bajaye DIR me likho (jaanch ke liye)
//   --force                                koi list achanak bahut chhoti ho jaye tab bhi likho
//
// Package ka koi bhi code chalaya NAHI jaata: sirf uski data files padhi jaati hain.
// Banata hai: rulesets/*.json, data/cosmetic_* generic_* scriptlets_*, data/scr/*, data/lists.json,
//             data/popup_hosts.json, data/build.json
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, mkdtempSync, readdirSync, cpSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { domainToASCII } from "node:url";
import vm from "node:vm";
import { launch } from "./chrome.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const has = (n) => process.argv.includes(n);
const PKG = "@adguard/dnr-rulesets";

// ---------- package lao ----------
let src = arg("--from"), tmpDl = null;
if (!src) {
  tmpDl = mkdtempSync(join(tmpdir(), "serenblock-lists-"));
  console.log(`Downloading ${PKG}@latest (~75 MB)…`);
  execFileSync("npm", ["pack", `${PKG}@latest`, "--pack-destination", tmpDl, "--silent", "--ignore-scripts"], { stdio: ["ignore", "ignore", "inherit"], cwd: tmpDl });
  const tgz = readdirSync(tmpDl).find((f) => f.endsWith(".tgz"));
  execFileSync("tar", ["xzf", join(tmpDl, tgz), "-C", tmpDl]);
  src = join(tmpDl, "package");
}
const pkgVersion = JSON.parse(readFileSync(join(src, "package.json"), "utf8")).version;
const DECL = join(src, "dist/filters/chromium-mv3/declarative");

// ---------- store policy ----------
// Chrome Web Store: "Do not facilitate unauthorized access to content on websites, such as circumventing paywalls".
// Kuch lists me paywall chhupane/rokne wale rules hote hain: unhe package me mat daalo. Sirf naam ka zikr karne
// wale ad/tracker rules (jaise .paywallAds) bhi nikal jaate hain, wo nuksaan chhota hai.
const PAYWALL = /pay-?_?wall|reg-?_?wall|registration-?wall|poool\.fr|metered_assets|leaky-?paywall|subscriptions-display|amp-access|tinypass\.min\.js|\/xbuilder\/|\|\|(cdn\.|api\.|buy\.|www\.)?(tinypass\.com|piano\.io)\^?(\$|$)/i;
let paywallDropped = 0;
const isPaywall = (s) => PAYWALL.test(s) && ++paywallDropped > 0;

// ---------- parsing ----------
const libText = readFileSync(join(ROOT, "lib/scriptlets.js"), "utf8");
const knownScriptlets = new Map();
const knows = (n) => {
  if (!knownScriptlets.has(n)) knownScriptlets.set(n, libText.includes(`"${n}":`) || new RegExp(`[{,]${n.replace(/\W/g, "\\$&")}:`).test(libText));
  return knownScriptlets.get(n);
};
const EXT_CSS = /:(contains|has-text|-abp-|matches-(css|attr|property|media|path)|upward|nth-ancestor|xpath|remove\(|if(-not)?\(|min-text-length|watch-attr|others\()|\[-ext-/;
const domainOk = (d) => /^[a-z0-9_-]+(\.[a-z0-9_-]+)*(\.\*)?$/.test(d);

function splitDomains(s) {
  const yes = [], no = [];
  for (let d of s.split(",")) {
    d = d.trim().toLowerCase(); if (!d) continue;
    const neg = d.startsWith("~"); if (neg) d = d.slice(1);
    if (/[^\x00-\x7f]/.test(d)) d = domainToASCII(d);
    d = d.replace(/^www\.(?=.+\..+)/, (m) => m);
    if (!domainOk(d)) return null;                 // regex domain waghairah: support nahi
    (neg ? no : yes).push(d);
  }
  return { yes, no };
}

// //scriptlet('name', "arg", ...) -> ["name", "arg", ...]
function parseScriptlet(body) {
  const m = /^\/\/scriptlet\(([\s\S]*)\)\s*;?\s*$/.exec(body);
  if (!m) return null;
  const out = []; const s = m[1]; let i = 0;
  while (i < s.length) {
    if (/[\s,]/.test(s[i])) { i++; continue; }
    const q = s[i]; if (q !== "'" && q !== '"' && q !== "`") return null;
    let v = ""; i++;
    for (; i < s.length && s[i] !== q; i++) {
      if (s[i] === "\\" && s[i + 1] === q) { v += q; i++; }
      else if (s[i] === "\\" && s[i + 1] === "\\") { v += "\\\\"; i++; }
      else v += s[i];
    }
    if (i >= s.length) return null;
    i++; out.push(v);
  }
  if (!out.length) return null;
  out[0] = out[0].replace(/\.js$/, "");
  return out;
}

const push = (map, k, v) => { (map[k] ??= []).push(v); };
const uniq = (map) => { for (const k of Object.keys(map)) { const seen = new Set(); map[k] = map[k].filter((x) => { const s = JSON.stringify(x); return seen.has(s) ? false : seen.add(s); }); } return map; };
const balanced = (s) => (s.match(/\{/g) || []).length === (s.match(/\}/g) || []).length;

function convert(text) {
  const r = { specific: {}, exceptions: {}, css: {}, generic: [], noGeneric: [], noCosmetic: [], rules: {}, exc: {}, js: {}, jsExc: {}, skipped: {} };
  const skip = (why) => { r.skipped[why] = (r.skipped[why] || 0) + 1; };
  const globalExc = new Set();
  for (let line of text.split("\n")) {
    line = line.trim();
    if (!line || line.startsWith("!") || /^\[Adblock/i.test(line)) continue;
    if (line.startsWith("@@")) {
      const g = /^@@(\|\|([a-z0-9.-]+)\^?|\*)?\$(.+)$/i.exec(line);
      if (g) {
        const opts = g[3].split(",");
        const to = opts.some((o) => o === "elemhide" || o === "ehide") ? r.noCosmetic : opts.some((o) => o === "generichide" || o === "ghide") ? r.noGeneric : null;
        if (to) {
          const dom = opts.find((o) => o.startsWith("domain="));
          if (g[2] && !dom) to.push(g[2].toLowerCase());
          else if (!g[2] && dom) dom.slice(7).split("|").forEach((d) => { if (!d.startsWith("~") && domainOk(d)) to.push(d); });
        }
      }
      continue;
    }
    if (!/#@/.test(line) && isPaywall(line.replace(/^[^#]*(?=#)/, ""))) { skip("paywall"); continue; }
    if (line.startsWith("[$")) { skip("path/regex-domain rule"); continue; }
    const m = /^([^#]*?)#(@?)(\$\?|\$|\?|%|)#(.+)$/.exec(line);
    if (!m || /[\/$|^]/.test(m[1])) continue;        // network rule: rulesets/ me hai
    const [, domText, at, kind, body] = m;
    const dom = splitDomains(domText);
    if (!dom) { skip("unsupported domain"); continue; }
    const except = at === "@";

    if (kind === "%") {
      const call = parseScriptlet(body);
      if (call) {
        if (!knows(call[0])) { skip("unknown scriptlet " + call[0]); continue; }
        if (except) dom.yes.forEach((d) => push(r.exc, d, call));
        else { if (!dom.yes.length) skip("generic scriptlet"); dom.yes.forEach((d) => push(r.rules, d, call)); dom.no.forEach((d) => push(r.exc, d, call)); }
        continue;
      }
      if (body.startsWith("//")) { skip("bad scriptlet"); continue; }
      if (!dom.yes.length) { skip("generic JS"); continue; }
      try { new vm.Script(`(()=>{${body}\n})`); } catch (e) { skip("JS syntax"); continue; }   // sirf compile, chalata nahi
      if (except) dom.yes.forEach((d) => push(r.jsExc, d, body));
      else { dom.yes.forEach((d) => push(r.js, d, body)); dom.no.forEach((d) => push(r.jsExc, d, body)); }
      continue;
    }
    if (EXT_CSS.test(body)) { skip("procedural CSS"); continue; }
    if (kind === "$" || kind === "$?") {
      if (/\{\s*remove:/.test(body)) { skip("procedural CSS"); continue; }
      if (!balanced(body) || !/\{[\s\S]*\}$/.test(body) || /url\(|@import|expression\(/i.test(body)) { skip("bad CSS"); continue; }
      if (except || !dom.yes.length) { skip("generic CSS"); continue; }
      dom.yes.forEach((d) => push(r.css, d, body));
      continue;
    }
    const sel = body.trim();
    if (/[{}]/.test(sel)) { skip("bad selector"); continue; }
    if (except) { if (dom.yes.length) dom.yes.forEach((d) => push(r.exceptions, d, sel)); else globalExc.add(sel); continue; }
    if (dom.yes.length) dom.yes.forEach((d) => push(r.specific, d, sel)); else r.generic.push(sel);
    dom.no.forEach((d) => push(r.exceptions, d, sel));
  }
  r.generic = [...new Set(r.generic)].filter((s) => !globalExc.has(s));
  for (const k of ["specific", "exceptions", "css", "rules", "exc", "js", "jsExc"]) uniq(r[k]);
  return r;
}

function readRuleset(id) {
  const all = JSON.parse(readFileSync(join(DECL, `ruleset_${id}/ruleset_${id}.json`), "utf8"));
  const meta = all.filter((x) => x.metadata);
  if (!meta.length) throw new Error(`ruleset ${id}: metadata nahi mila — package ka format badal gaya hai`);
  const m = meta[0].metadata.chunk !== undefined ? JSON.parse(meta.map((x) => x.metadata.chunk).join("")) : meta[0].metadata;   // 7.x : 5.x
  if (typeof m.filterContent !== "string") throw new Error(`ruleset ${id}: filterContent nahi mila — package ka format badal gaya hai`);
  const rules = all.filter((x) => !x.metadata && (/^allow/.test(x.action.type) || !isPaywall(x.condition.urlFilter || x.condition.regexFilter || "") && !(x.condition.requestDomains || []).some((d) => isPaywall(`||${d}^`))));
  return { rules, text: m.filterContent };
}

// ---------- scriptlet shards (document_start, MAIN world) ----------
// YouTube: user ne is channel ke ads allow kiye hon (youtube.js ye nishaan lagata hai) to kuch mat chalao.
const LOADER = 'const h=location.hostname.replace(/^www\\./,""),L=h.split(".");' +
  'if(/(^|\\.)youtube\\.com$/.test(h)){try{const a=sessionStorage.getItem("__skYtAllow");if(a&&a===new URLSearchParams(location.search).get("v"))return;}catch(e){}}' +
  'const C=[],X=[],Q=[],Y=[];for(let i=0;i<L.length;i++){const k=L.slice(i).join(".");if(R[k])C.push(...R[k]);if(E[k])X.push(...E[k]);if(J[k])Q.push(...J[k]);if(Z[k])Y.push(...Z[k]);}' +
  'for(const i of new Set(Q)){if(!Y.includes(i))try{F[i]();}catch(e){}}' +
  'if(!C.length||typeof g!=="function")return;' +
  'const xk=new Set(X.map(c=>JSON.stringify(c))),xn=new Set(X.filter(c=>c.length===1).map(c=>c[0])),seen=new Set();' +
  'for(const c of C){const key=JSON.stringify(c);if(seen.has(key)||xk.has(key)||xn.has(c[0]))continue;seen.add(key);const f=g(c[0]);if(typeof f!=="function")continue;const a=c.slice(1);' +
  'try{f({name:c[0],args:a,engine:"serenblock",version:"2",verbose:false,domainName:h,uniqueId:key},a);}catch(e){}}})();\n';
const SHARD_BYTES = 90000;
function shardsFor(c) {
  const related = (a, b) => a === b || a.endsWith("." + b) || b.endsWith("." + a);
  const doms = [...new Set([...Object.keys(c.rules), ...Object.keys(c.js)])].filter((d) => !d.endsWith(".*"));
  const groups = []; let cur = [], size = 0;
  for (const d of doms) {
    const n = JSON.stringify(c.rules[d] || []).length + (c.js[d] || []).join("").length;
    if (cur.length && (size + n > SHARD_BYTES || cur.length >= 720)) { groups.push(cur); cur = []; size = 0; }
    cur.push(d); size += n;
  }
  if (cur.length) groups.push(cur);
  return groups.map((g) => {
    const R = {}, E = {}, J = {}, Z = {}, fns = [];
    const fn = (body) => { let i = fns.indexOf(body); if (i < 0) i = fns.push(body) - 1; return i; };
    for (const d of g) { if (c.rules[d]) R[d] = c.rules[d]; if (c.js[d]) J[d] = c.js[d].map(fn); }
    for (const d of Object.keys(c.exc)) if (g.some((x) => related(x, d))) E[d] = c.exc[d];
    for (const d of Object.keys(c.jsExc)) { const ix = c.jsExc[d].map((b) => fns.indexOf(b)).filter((i) => i >= 0); if (ix.length) Z[d] = ix; }
    const code = `(()=>{const g=self["__sk$L"];const R=${JSON.stringify(R)},E=${JSON.stringify(E)},J=${JSON.stringify(J)},Z=${JSON.stringify(Z)},F=[${fns.map((b) => `()=>{${b}\n}`).join(",")}];${LOADER}`;
    new vm.Script(code);
    return { domains: g, code };
  });
}

// ---------- banao ----------
const lists = JSON.parse(readFileSync(join(ROOT, "data/lists.json"), "utf8"));
const out = {}; const files = new Map();
for (const id of Object.keys(lists)) {
  const { rules, text } = readRuleset(id);
  const seen = new Set();
  for (const r of rules) {
    if (seen.has(r.id)) throw new Error(`ruleset ${id}: duplicate id ${r.id}`);
    seen.add(r.id);
    const p = r.action.redirect?.extensionPath;
    if (p && !existsSync(join(ROOT, p))) throw new Error(`ruleset ${id}: redirect file nahi hai: ${p} (@adguard/scriptlets se laayein)`);
  }
  if (rules.length < lists[id].rules * 0.5 && !has("--force")) throw new Error(`list ${id} (${lists[id].name}) ${lists[id].rules} se ${rules.length} rules par aa gayi. Sahi lage to --force.`);
  out[id] = { rules, c: convert(text), version: /^! Version: (\S+)/m.exec(text)?.[1] || lists[id].version };
}

// Galat selector poore CSS block ko bekaar kar deta hai: har selector asli Chrome se jaancho
const allSel = [...new Set(Object.values(out).flatMap(({ c }) => [...c.generic, ...Object.values(c.specific).flat()]))];
const allCss = [...new Set(Object.values(out).flatMap(({ c }) => Object.values(c.css).flat()))];
console.log(`Checking ${allSel.length.toLocaleString()} selectors in Chrome…`);
const bad = new Set();
const chrome = await launch();
try {
  const { sessionId } = await chrome.attach();
  for (let i = 0; i < allSel.length; i += 4000) {
    const part = allSel.slice(i, i + 4000);
    const ix = await chrome.evalIn(sessionId, `${JSON.stringify(part)}.map((s, i) => { try { document.querySelector(s); const t = new CSSStyleSheet(); t.replaceSync(s + "{display:none}"); return t.cssRules.length === 1 ? -1 : i; } catch (e) { return i; } }).filter((i) => i >= 0)`);
    ix.forEach((k) => bad.add(part[k]));
  }
  const ix = await chrome.evalIn(sessionId, `${JSON.stringify(allCss)}.map((s, i) => { const t = new CSSStyleSheet(); t.replaceSync(s); return t.cssRules.length ? -1 : i; }).filter((i) => i >= 0)`);
  ix.forEach((k) => bad.add(allCss[k]));
} finally { await chrome.close(); }
console.log(`  ${bad.size} invalid, dropped`);

const cssFile = (sels) => { let s = ""; for (let i = 0; i < sels.length; i += 100) s += sels.slice(i, i + 100).join(",\n") + "{display:none!important}\n"; return s; };
const index = {}; const skipped = {};
for (const [id, { rules, c, version }] of Object.entries(out)) {
  const clean = (map) => { for (const k of Object.keys(map)) { map[k] = map[k].filter((s) => !bad.has(s)); if (!map[k].length) delete map[k]; } };
  clean(c.specific); clean(c.css);
  c.generic = c.generic.filter((s) => !bad.has(s));
  files.set(`rulesets/${id}.json`, JSON.stringify(rules));
  files.set(`data/cosmetic_${id}.json`, JSON.stringify({ specific: c.specific, exceptions: c.exceptions, css: c.css, noGeneric: [...new Set(c.noGeneric)], noCosmetic: [...new Set(c.noCosmetic)] }));
  files.set(`data/scriptlets_${id}.json`, JSON.stringify({ rules: c.rules, exc: c.exc }));
  if (c.generic.length) { files.set(`data/generic_${id}.json`, JSON.stringify(c.generic)); files.set(`data/generic_${id}.css`, cssFile(c.generic)); }
  const sh = shardsFor(c);
  if (sh.length) index[id] = sh.map((s, k) => { files.set(`data/scr/${id}_${k}.js`, s.code); return { file: `data/scr/${id}_${k}.js`, domains: s.domains }; });
  const count = (m) => Object.values(m).reduce((a, v) => a + v.length, 0);
  const L = lists[id], before = L.rules;
  Object.assign(L, { rules: rules.length, version, regex: rules.filter((r) => r.condition.regexFilter).length, generic: c.generic.length,
    specific: count(c.specific), scriptlets: count(c.rules) + count(c.js), css: count(c.css), hasGeneric: c.generic.length > 0 });
  console.log(`  ${id.padStart(3)} ${L.name.slice(0, 44).padEnd(44)} ${String(before).padStart(7)} -> ${String(rules.length).padStart(7)} rules, ${L.specific} hide, ${L.scriptlets} scripts`);
  for (const [k, n] of Object.entries(c.skipped)) skipped[k] = (skipped[k] || 0) + n;
}
files.set("data/scr/index.json", JSON.stringify(index));
files.set("data/lists.json", JSON.stringify(lists, null, 1));
const hosts = new Set();
for (const r of out["2"].rules) {
  const m = r.action.type === "block" && Object.keys(r.condition).every((k) => k === "urlFilter") && /^\|\|([a-z0-9-]+(?:\.[a-z0-9-]+)+)\^$/.exec(r.condition.urlFilter || "");
  if (m) hosts.add(m[1]);
}
files.set("data/popup_hosts.json", JSON.stringify([...hosts].sort()));
const stamp = /(\d{4})(\d\d)(\d\d)\d{6}$/.exec(pkgVersion);
files.set("data/build.json", JSON.stringify({ source: `${PKG}@${pkgVersion}`, date: stamp ? `${stamp[1]}-${stamp[2]}-${stamp[3]}` : new Date().toISOString().slice(0, 10) }));

// Sab kuch theek bana tabhi purani files hatao aur likho
const OUT = arg("--out") || ROOT;
for (const d of ["rulesets", "data/scr"]) rmSync(join(OUT, d), { recursive: true, force: true });
if (existsSync(join(OUT, "data"))) for (const f of readdirSync(join(OUT, "data"))) if (/^(cosmetic|generic|scriptlets)_\d+\./.test(f)) rmSync(join(OUT, "data", f));
for (const [f, s] of files) { mkdirSync(dirname(join(OUT, f)), { recursive: true }); writeFileSync(join(OUT, f), s); }
if (tmpDl) rmSync(tmpDl, { recursive: true, force: true });
if (has("--bump")) {
  const p = join(OUT, "manifest.json"), t = readFileSync(p, "utf8");
  const v = JSON.parse(t).version.split(".").map(Number); while (v.length < 3) v.push(0); v[v.length - 1]++;
  writeFileSync(p, t.replace(/"version": "[^"]+"/, `"version": "${v.join(".")}"`));
  console.log("Version -> " + v.join("."));
}
console.log(`Done: ${PKG}@${pkgVersion}, ${Object.values(lists).reduce((a, l) => a + l.rules, 0).toLocaleString()} rules, ${hosts.size.toLocaleString()} pop-up hosts`);
console.log(`Paywall rules left out (store policy): ${paywallDropped}`);
console.log("Not converted:", JSON.stringify(skipped));
