// SerenBlock: asli Chrome me end-to-end test (temporary profile; aapka Chrome profile nahi chhua jaata).
// Chalayein:  node tools/browser-test.mjs  [path-to-chrome]
// Zaroorat: Chrome 126+ (CDP Extensions.loadUnpacked), openssl (fake YouTube ke liye https).
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import https from "node:https";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.argv[2] || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const tmp = mkdtempSync(join(tmpdir(), "serenblock-test-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, info = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${info ? "  — " + info : ""}`); };

// ---------- test pages ----------
const PAGES = {
  "/nag.html": `<!doctype html><title>nag</title><body style="height:3000px">
    <article><h1>Real article</h1><p>Some normal content that must stay.</p></article>
    <script>
      setTimeout(() => {
        const o = document.createElement("div");
        o.id = "nag";
        o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:99999";
        o.innerHTML = '<div style="background:#fff;margin:100px auto;width:300px;padding:20px"><h2>AdBlock Detected!</h2><p>Please disable your ad blocker to continue.</p></div>';
        document.body.append(o);
        document.body.style.overflow = "hidden";
      }, 300);
    </script></body>`,
  "/gpt.html": `<!doctype html><title>gpt</title>
    <script src="https://securepubads.g.doubleclick.net/tag/js/gpt.js"></script>
    <script>window.__gptOk = !!(window.googletag && window.googletag.apiReady);</script>`,
  "/blocked.html": `<!doctype html><title>blocked</title>
    <img src="https://googleads.g.doubleclick.net/pagead/viewthroughconversion/123/?x=1">
    <img src="https://pagead2.googlesyndication.com/pagead/imgad?id=1">`,
  // Chat app: poori app fixed wrapper me, message me "use an ad blocker" likha hai
  "/chat.html": `<!doctype html><title>chat</title><body>
    <div id="app" style="position:fixed;inset:0"><div class="msgs"><p id="m1">You should use an ad blocker for that site</p></div><textarea></textarea></div></body>`,
  "/forum.html": `<!doctype html><title>forum</title><body>
    <div class="post"><p id="c1">I am using an ad blocker and it is great</p></div>
    <article><p id="c2">The site says: please disable your ad blocker.</p></article>
    <div id="inline">Please disable your AdBlock to continue</div></body>`,
  "/boxes.html": `<!doctype html><title>boxes</title><body>
    <div class="ad-slot" id="empty" style="height:250px;width:300px"></div>
    <div class="ad-banner" id="label" style="height:120px;width:300px"><span>Advertisement</span></div>
    <div class="header load-more" id="notad" style="height:100px;width:300px"></div>
    <div class="ad-box" id="real" style="height:100px;width:300px">Our own offer text</div>
    <div class="ad ads adsbox" id="bait" style="position:absolute;left:-9999px;height:100px;width:300px"></div></body>`,
  "/stream": `<!doctype html><title>fake twitch</title><body><div class="video-player__container" style="position:relative;width:640px;height:360px">
    <div><video id="v" style="width:640px;height:360px"></video></div><span id="lab" data-a-target="video-ad-label" style="display:none">Ad 1 of 2</span></div></body>`,
  "/pop.html": `<!doctype html><title>pop</title><body>pop</body>`,
  "/watch": `<!doctype html><title>fake youtube</title><body>
    <div id="movie_player" class="html5-video-player ad-showing">
      <video src="data:," muted></video>
      <button class="ytp-skip-ad-button" onclick="window.__skipped=true">Skip</button>
    </div>
    <script>window.__pruned = JSON.parse('{"playerResponse":{"adPlacements":[1],"adSlots":[1],"streamingData":{"serverAbrStreamingUrl":"x"}}}').playerResponse.adPlacements === undefined;</script>
    <ytd-watch-metadata><ytd-video-owner-renderer><a href="/@GoodCreator"></a><a href="/channel/UCabcdefghijklmnopqrstuv">Good Creator</a></ytd-video-owner-renderer></ytd-watch-metadata>
    <ytd-ad-slot-renderer id="feedAd">feed ad</ytd-ad-slot-renderer>
    <tp-yt-paper-dialog id="dlg"><ytd-enforcement-message-view-model>Ad blockers are not allowed on YouTube</ytd-enforcement-message-view-model></tp-yt-paper-dialog>
    </body>`
};
const handler = (req, res) => {
  const body = PAGES[req.url.split("?")[0]];
  res.writeHead(body ? 200 : 404, { "content-type": "text/html" });
  res.end(body || "not found");
};
const server = http.createServer(handler).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const PORT = server.address().port;

execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=www.youtube.com",
  "-keyout", join(tmp, "k.pem"), "-out", join(tmp, "c.pem")], { stdio: "ignore" });
const tls = https.createServer({ key: readFileSync(join(tmp, "k.pem")), cert: readFileSync(join(tmp, "c.pem")) }, handler).listen(0, "127.0.0.1");
await new Promise((r) => tls.once("listening", r));
const TLS_PORT = tls.address().port;

// ---------- Chrome over CDP pipe ----------
const chrome = spawn(CHROME, [
  "--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
  `--user-data-dir=${join(tmp, "profile")}`, "--no-first-run", "--no-default-browser-check",
  "--disable-background-networking", "--ignore-certificate-errors",
  ...(process.env.CI ? ["--no-sandbox"] : []),
  "--host-resolver-rules=MAP www.youtube.com 127.0.0.1, MAP www.twitch.tv 127.0.0.1, MAP localhost 127.0.0.1", "about:blank"
], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"] });
const out = chrome.stdio[3], inp = chrome.stdio[4];
let buf = "", nextId = 1;
const pending = new Map(), listeners = [];
inp.on("data", (d) => {
  buf += d.toString();
  let i;
  while ((i = buf.indexOf("\0")) >= 0) {
    const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result); }
    else listeners.forEach((l) => l(msg));
  }
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = nextId++; pending.set(id, { res, rej });
  out.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
});

async function evalIn(sessionId, expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}

async function openPage(url) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  const failed = [], redirected = [];
  listeners.push((m) => {
    if (m.sessionId !== sessionId) return;
    if (m.method === "Network.loadingFailed") failed.push(m.params);
    // Extension ne ad URL ko apni stub file par bheja (redirect)
    if (m.method === "Network.requestWillBeSent" && m.params.redirectResponse && /^chrome-extension:/.test(m.params.request.url)) redirected.push(m.params.redirectResponse.url);
  });
  await send("Network.enable", {}, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);
  await send("Page.navigate", { url }, sessionId);
  await sleep(2500);
  const neutralized = () => failed.filter((f) => /BLOCKED_BY_CLIENT/.test(f.errorText)).length + redirected.length;
  return { sessionId, targetId, failed, redirected, neutralized };
}

const swErrors = [];
try {
  const { id: extId } = await send("Extensions.loadUnpacked", { path: EXT });
  check("Extension loads (manifest accepted by Chrome)", !!extId, extId);

  // Service worker
  await send("Target.setDiscoverTargets", { discover: true });
  let sw = null;
  for (let i = 0; i < 40 && !sw; i++) {
    const { targetInfos } = await send("Target.getTargets");
    sw = targetInfos.find((t) => t.type === "service_worker" && t.url.includes(extId));
    if (!sw) await sleep(250);
  }
  check("Service worker starts", !!sw);
  const { sessionId: swS } = await send("Target.attachToTarget", { targetId: sw.targetId, flatten: true });
  listeners.push((m) => {
    if (m.sessionId !== swS) return;
    if (m.method === "Runtime.exceptionThrown") swErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) swErrors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  await send("Runtime.enable", {}, swS);
  await sleep(6000);   // onInstalled: rulesets + scriptlet registration

  const sets = await evalIn(swS, "chrome.declarativeNetRequest.getEnabledRulesets()");
  check("Default filter lists enabled", sets.includes("ad_rules") && sets.includes("f2") && sets.includes("f3"), sets.join(","));
  const failedLists = await evalIn(swS, "chrome.storage.session.get('failedLists').then(r => r.failedLists || [])");
  check("No list failed (rule limit)", failedLists.length === 0, failedLists.join(",") || "none");
  const scr = await evalIn(swS, "chrome.scripting.getRegisteredContentScripts().then(s => s.length)");
  check("Scriptlets registered at document_start", scr > 0, `${scr} scripts`);

  // Network blocking
  const b = await openPage(`http://localhost:${PORT}/blocked.html`);
  check("Ad requests blocked or redirected to stub", b.neutralized() >= 2, `${b.neutralized()} of 2`);

  // Redirect to stub (also proves use_dynamic_url works with DNR redirects)
  const g = await openPage(`http://localhost:${PORT}/gpt.html`);
  check("gpt.js redirected to safe stub (page does not break)", await evalIn(g.sessionId, "window.__gptOk === true"));

  // Anti-adblock nag removal
  const n = await openPage(`http://localhost:${PORT}/nag.html`);
  await sleep(800);
  check("Anti-adblock popup removed", await evalIn(n.sessionId, "!document.getElementById('nag')"));
  check("Page scroll restored", await evalIn(n.sessionId, "getComputedStyle(document.body).overflow !== 'hidden'"));
  check("Normal content kept", await evalIn(n.sessionId, "document.querySelector('article p')?.isConnected === true"));

  // Fake YouTube (https, mapped to localhost)
  const y = await openPage(`https://www.youtube.com:${TLS_PORT}/watch`);
  await sleep(500);
  check("YouTube: skip button clicked", await evalIn(y.sessionId, "window.__skipped === true"));
  check("YouTube: feed ad hidden", await evalIn(y.sessionId, "getComputedStyle(document.getElementById('feedAd')).display === 'none'"));
  check("YouTube: 'Ad blockers are not allowed' dialog removed", await evalIn(y.sessionId, "!document.getElementById('dlg')"));

  // Counters
  await sleep(500);
  const counters = await evalIn(swS, "chrome.storage.local.get({nags:0, blocked:0})");
  check("Counters updated via background (nags, YouTube ads)", counters.nags >= 1 && counters.blocked >= 1, JSON.stringify(counters));

  // Allowlist: pause on localhost -> nothing blocked
  await evalIn(swS, "chrome.storage.local.set({allowlist:['localhost']}).then(() => applyState())");
  await sleep(1500);
  const a = await openPage(`http://localhost:${PORT}/blocked.html`);
  check("Allowlisted site: nothing blocked", a.neutralized() === 0, `${a.neutralized()} blocked`);
  const rules = await evalIn(swS, "chrome.declarativeNetRequest.getDynamicRules().then(r => r.length)");
  check("Allowlist uses a single dynamic rule", rules === 1, `${rules} rule(s)`);

  // Security: privileged messages from a content script are refused
  await evalIn(swS, "chrome.storage.local.set({allowlist:[]}).then(() => applyState())");
  check("Unsafe picker selector refused", await evalIn(swS, "!isSafeSelector('a{} body{display:none}') && isSafeSelector('#ad\\\\:1 > .x')"));

  // UI pages (popup + dashboard) talk to the background
  const d = await openPage(`chrome-extension://${extId}/dashboard.html`);
  // ---- v2.2: user reviews se nikle sudhaar ----
  const c = await openPage(`http://localhost:${PORT}/chat.html`);
  await sleep(3500);
  check("Chat app mentioning ad blockers is NOT removed", await evalIn(c.sessionId, "!!document.getElementById('app') && document.getElementById('m1').offsetHeight > 0"));
  const fo = await openPage(`http://localhost:${PORT}/forum.html`);
  await sleep(1000);
  check("Comments and articles about ad blockers stay visible", await evalIn(fo.sessionId, "document.getElementById('c1').offsetHeight > 0 && document.getElementById('c2').offsetHeight > 0"));
  check("Inline 'please disable AdBlock' bar hidden", await evalIn(fo.sessionId, "document.getElementById('inline').offsetHeight === 0"));
  const bx = await openPage(`http://localhost:${PORT}/boxes.html`);
  await sleep(2000);
  const h = await evalIn(bx.sessionId, "Object.fromEntries([...document.querySelectorAll('div[id]')].map(e => [e.id, e.offsetHeight]))");
  check("Empty ad boxes closed", h.empty === 0 && h.label === 0, JSON.stringify(h));
  check("Non-ad, real-content and bait boxes untouched", h.notad > 0 && h.real > 0 && h.bait > 0);

  // Pop-up tabs
  const po = await openPage(`http://localhost:${PORT}/pop.html`);
  const hostFromList = JSON.parse(readFileSync(join(EXT, "data/popup_hosts.json"), "utf8")).find((x) => /^[a-z]{8,12}\.com$/.test(x));
  const open = (url) => send("Runtime.evaluate", { expression: `void window.open(${JSON.stringify(url)})`, userGesture: true }, po.sessionId);
  const tabUrls = async () => (await evalIn(swS, "chrome.tabs.query({}).then(t => t.map(x => x.pendingUrl || x.url))"));
  const n0 = (await tabUrls()).length;
  await open(`https://${hostFromList}/x`); await sleep(2000);
  check("Pop-up tab from ad host closed", (await tabUrls()).length === n0, hostFromList);
  await open(`http://127.0.0.1:${PORT}/pop.html`); await sleep(1500);
  check("Normal new tab stays open", (await tabUrls()).length === n0 + 1);

  // Per-site mode, sent the same way the popup sends it
  const ui = await openPage(`chrome-extension://${extId}/popup.html`);
  const mode = (level) => evalIn(ui.sessionId, `chrome.runtime.sendMessage({type:'siteLevel', host:'localhost', level:${JSON.stringify(level)}})`);
  const excluded = () => evalIn(swS, "chrome.scripting.getRegisteredContentScripts().then(s => s.every(x => (x.excludeMatches || []).some(m => m.includes('localhost'))))");
  check("'Page looks broken' accepted", (await mode("basic"))?.ok === true);
  check("Gentle mode: scriptlets excluded on that site", await excluded());
  const gentle = await openPage(`http://localhost:${PORT}/boxes.html`); await sleep(2000);
  check("Gentle mode: page content not modified", await evalIn(gentle.sessionId, "document.getElementById('empty').offsetHeight > 0"));
  const gb = await openPage(`http://localhost:${PORT}/blocked.html`);
  check("Gentle mode: ad requests still blocked", gb.neutralized() >= 2);
  check("Bad site-mode values refused", (await evalIn(ui.sessionId, "chrome.runtime.sendMessage({type:'siteLevel', host:'x y', level:'basic'})"))?.ok === false);
  await mode("complete");
  check("'Still seeing ads': strongest mode, scriptlets back", !(await excluded()) && (await evalIn(swS, "getState().then(s => levelFor(s, 'localhost'))")) === "complete");
  await mode(null);
  check("Back to normal mode", (await evalIn(swS, "getState().then(s => levelFor(s, 'localhost'))")) === "optimal");

  // YouTube channel allow
  const yv = `https://www.youtube.com:${TLS_PORT}/watch?v=video1`;
  const yc = await openPage(yv);
  check("YouTube: scriptlet library not visible to the page", await evalIn(yc.sessionId, "typeof window['__sk$L'] === 'undefined'"));
  check("YouTube: ad data removed before the page sees it", await evalIn(yc.sessionId, "window.__pruned === true"));
  await evalIn(swS, "chrome.storage.local.set({ytChannels:[{id:'/channel/UCabcdefghijklmnopqrstuv',handle:'/@GoodCreator',name:'Good Creator'}]})");
  await sleep(6000);
  check("Allowed channel: page reloads and ads are left alone", await evalIn(yc.sessionId, "window.__pruned === false && getComputedStyle(document.getElementById('feedAd')).display !== 'none' && !window.__skipped"));
  check("Allowed channel: only that tab is opened up", await evalIn(swS, "chrome.declarativeNetRequest.getSessionRules().then(r => r.length === 1 && r[0].condition.tabIds.length === 1)"));
  await evalIn(swS, "chrome.storage.local.set({ytChannels:[]})");
  await sleep(6000);
  check("Channel removed: blocking is back", await evalIn(yc.sessionId, "window.__pruned === true && window.__skipped === true") && await evalIn(swS, "chrome.declarativeNetRequest.getSessionRules().then(r => r.length === 0)"));

  // Twitch
  const tw = await openPage(`https://www.twitch.tv:${TLS_PORT}/stream`);
  const twState = () => evalIn(tw.sessionId, "({muted: document.getElementById('v').muted, cover: !!document.getElementById('serenblock-twitch-cover')})");
  const tw0 = await twState();
  await evalIn(tw.sessionId, "document.getElementById('lab').style.display='inline'"); await sleep(1000);
  const tw1 = await twState();
  await evalIn(tw.sessionId, "document.getElementById('lab').style.display='none'"); await sleep(1000);
  const tw2 = await twState();
  check("Twitch: ad muted and covered, then restored", !tw0.muted && !tw0.cover && tw1.muted && tw1.cover && !tw2.muted && !tw2.cover, JSON.stringify([tw0, tw1, tw2]));

  // Cookie banners toggle, jaise user click karega
  await evalIn(ui.sessionId, "document.getElementById('cookieToggle').click()"); await sleep(3000);
  check("Cookie banner toggle enables its list", (await evalIn(swS, "chrome.declarativeNetRequest.getEnabledRulesets()")).includes("f18"));

  // Rule limit: jagah kam ho to ads list pehle (nakli limit)
  const order = await evalIn(swS, `(async () => {
    const dnr = chrome.declarativeNetRequest, real = dnr.updateEnabledRulesets.bind(dnr), { lists } = await getListMeta();
    await real({ disableRulesetIds: await dnr.getEnabledRulesets() });
    dnr.updateEnabledRulesets = async (o) => {
      const used = (await dnr.getEnabledRulesets()).reduce((a, id) => a + (lists[id.slice(1)]?.rules || 0), 0);
      for (const id of o.enableRulesetIds || []) if (used + (lists[id.slice(1)]?.rules || 0) > 120000) throw new Error("limit");
      return real(o);
    };
    await applyState();
    const on = await dnr.getEnabledRulesets(), failed = (await chrome.storage.session.get("failedLists")).failedLists;
    dnr.updateEnabledRulesets = real; await applyState();
    return { on, failed, after: (await chrome.storage.session.get("failedLists")).failedLists };
  })()`);
  check("Rule limit: ad lists win, only tracking list waits", order.on.includes("f2") && order.on.includes("f253") && order.failed.join() === "3", JSON.stringify(order));
  check("Rule limit gone: everything loads again", order.after.length === 0);

  const d2 = await openPage(`chrome-extension://${extId}/dashboard.html#welcome`);
  check("Dashboard cookie switch matches popup", await evalIn(d2.sessionId, "document.getElementById('fCookies').checked"));
  if (process.env.SHOTS) {
    const { writeFileSync } = await import("node:fs");
    await evalIn(ui.sessionId, "host='example.com'; render()"); await sleep(400);
    await send("Emulation.setDeviceMetricsOverride", { width: 340, height: 660, deviceScaleFactor: 2, mobile: false }, ui.sessionId);
    await send("Page.bringToFront", {}, ui.sessionId); await sleep(800);
    for (const [n, x] of [["popup", ui], ["welcome", d2]]) writeFileSync(join(process.env.SHOTS, n + ".png"), Buffer.from((await send("Page.captureScreenshot", {}, x.sessionId)).data, "base64"));
  }
  const line = await evalIn(d.sessionId, "document.getElementById('rulesLine').textContent");
  check("Dashboard renders status", /filter lists active .*Lists from/.test(line) && /\d{3},\d{3}/.test(line), line);
  const p = await openPage(`chrome-extension://${extId}/popup.html`);
  check("Popup renders", (await evalIn(p.sessionId, "document.getElementById('statusTitle').textContent")).length > 0);

  check("No service-worker errors", swErrors.length === 0, swErrors.slice(0, 3).join(" | "));
} catch (e) {
  check("Test run", false, e.message);
} finally {
  chrome.kill();
  server.close(); tls.close();
  await sleep(500);
  rmSync(tmp, { recursive: true, force: true });
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
