// Chrome Web Store ki images banana: docs/store/*.png (asli UI ke screenshots + ek line ka heading)
//   node tools/store-images.mjs
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import http from "node:http";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./chrome.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "docs/store");
mkdirSync(OUT, { recursive: true });
// Element picker dikhane ke liye apna namoona page (kisi asli site ka content nahi)
const DEMO = `<!doctype html><meta charset=utf8><title>Garden Notes</title><style>body{margin:0;font:17px/1.6 Georgia,serif;color:#222;background:#fff}header{padding:22px 48px;border-bottom:1px solid #ddd;font-size:26px;font-weight:700}main{display:grid;grid-template-columns:1fr 280px;gap:40px;padding:30px 48px}h1{margin:0 0 10px;font-size:34px;line-height:1.2}aside{background:#ffe9b8;border:1px solid #e3c26b;padding:24px;height:250px;font:600 20px system-ui;text-align:center}</style><header>Garden Notes</header><main><div><h1>Five herbs that grow well on a balcony</h1><p>Mint, basil, coriander, thyme and chives all do well in small pots. Give them morning sun, and water when the top of the soil feels dry.</p><p>Start with young plants instead of seeds if this is your first time. They settle in faster, and you can pick leaves within two weeks.</p><p>Keep mint in a pot of its own. It spreads quickly and will crowd out everything around it.</p></div><aside id="promo">Join our newsletter!<br><br>Sign up today</aside></main>`;
const srv = http.createServer((q, r) => { r.setHeader("content-type", "text/html"); r.end(DEMO); }).listen(0, "127.0.0.1");
await new Promise((r) => srv.once("listening", r));

const c = await launch(["--force-color-profile=srgb"]);
try {
  const { id } = await c.send("Extensions.loadUnpacked", { path: ROOT }); await sleep(9000);
  const sw = (await c.send("Target.attachToTarget", { targetId: (await c.send("Target.getTargets")).targetInfos.find((t) => t.type === "service_worker" && t.url.includes(id)).targetId, flatten: true })).sessionId;
  const shot = async (s) => (await c.send("Page.captureScreenshot", {}, s)).data;
  const page = async (url, width, height, scale = 2) => {
    const p = await c.attach(url);
    await c.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false }, p.sessionId);
    await c.send("Page.bringToFront", {}, p.sessionId); await sleep(1500);
    return p.sessionId;
  };
  const ext = (p) => `chrome-extension://${id}/${p}`;

  const pop = await page(ext("popup.html"), 360, 640);
  const popup = async (host, js = "") => { await c.evalIn(pop, `host=${JSON.stringify(host)}; render(); ${js}`); await sleep(500);
    const h = await c.evalIn(pop, "Math.ceil(document.body.getBoundingClientRect().height)");
    await c.send("Emulation.setDeviceMetricsOverride", { width: 360, height: h, deviceScaleFactor: 2, mobile: false }, pop); await sleep(300); return shot(pop); };
  const main = await popup("example.com", "document.querySelector('.stats').style.display='none'; 0");
  const channel = await popup("youtube.com", "document.querySelector('.stats').style.display='none'; document.getElementById('channelRow').hidden=false; document.getElementById('channelName').textContent='Your favourite creator'; document.getElementById('channelToggle').checked=true; 0");
  const dash = await page(ext("dashboard.html#protection"), 1000, 640), protection = await shot(dash);
  const ls = await page(ext("dashboard.html#lists"), 1000, 640), lists = await shot(ls);
  const demo = await page(`http://127.0.0.1:${srv.address().port}/`, 1000, 560);
  await c.evalIn(sw, "chrome.tabs.query({url:'http://127.0.0.1/*'}).then(async ([t]) => { await chrome.scripting.insertCSS({target:{tabId:t.id}, files:['picker.css']}).catch(()=>{}); await chrome.scripting.executeScript({target:{tabId:t.id}, files:['picker.js']}); })");
  await sleep(600);
  const at = await c.evalIn(demo, "(() => { const r = document.getElementById('promo').getBoundingClientRect(); return [r.x + r.width / 2, r.bottom - 20]; })()");
  await c.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] }, demo); await sleep(500);
  for (const type of ["mousePressed", "mouseReleased"]) await c.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 }, demo);
  await sleep(700);
  const picker = await shot(demo);

  const icon = readFileSync(join(ROOT, "icons/icon128.png")).toString("base64");
  const src = (b) => `data:image/png;base64,${b}`;
  const font = (f) => readFileSync(join(ROOT, "fonts", f)).toString("base64");
  const css = `@font-face{font-family:J;src:url(data:font/woff2;base64,${font("jakarta-latin.woff2")});font-weight:200 800}*{box-sizing:border-box}body{margin:0;font-family:J,system-ui,sans-serif;color:#f4f2ef;background:radial-gradient(55% 75% at 50% 0%,#d97a4259,transparent 72%),#0b0b0d;width:100vw;height:100vh;overflow:hidden}h1{margin:0;font-weight:300;letter-spacing:-.03em;word-spacing:.06em;line-height:1.12}p{margin:0;color:#a3a09b;line-height:1.5}img.ui{border-radius:16px;box-shadow:0 30px 80px #000a,0 0 0 1px #ffffff24;display:block}`;
  const side = (h, p, img) => `<div style="display:flex;height:100%;align-items:center;justify-content:space-between;padding:0 110px 0 90px"><div style="width:600px"><img src="${src(icon)}" width=64 height=64><h1 style="font-size:62px;margin:28px 0 20px">${h}</h1><p style="font-size:24px">${p}</p></div><img class=ui src="${src(img)}" style="max-height:700px;max-width:410px"></div>`;
  const wide = (h, p, img) => `<div style="padding:44px 0 0;text-align:center"><h1 style="font-size:48px">${h}</h1><p style="font-size:21px;margin:10px 0 28px">${p}</p><img class=ui src="${src(img)}" style="width:940px;margin:auto"></div>`;
  const render = async (name, w, h, html) => {
    const s = await page("about:blank", w, h, 1);
    await c.evalIn(s, `document.documentElement.innerHTML = ${JSON.stringify(`<head><style>${css}</style></head><body>${html}</body>`)}; Promise.all([...document.images].map((i) => i.decode()))`.replace(/; Promise/, ";0;Promise").concat(".then(()=>1)"));
    await sleep(300); writeFileSync(join(OUT, name), Buffer.from(await shot(s), "base64")); console.log("docs/store/" + name);
  };
  await render("1-popup.png", 1280, 800, side("Browse without the noise", "Ads, trackers and pop-ups are blocked from the moment you install. Nothing to set up.", main));
  await render("2-channel.png", 1280, 800, side("Support the creators you like", "Allow ads on the YouTube channels you choose. Everything else stays quiet.", channel));
  await render("3-protection.png", 1280, 800, wide("You decide how strict it is", "Three levels, and a switch for every extra", protection));
  await render("4-lists.png", 1280, 800, wide("Community filter lists, built in", "Including lists for Indian, German, Japanese and other sites", lists));
  await render("5-picker.png", 1280, 800, wide("Click anything to hide it", "Whatever is left on a page, remove it yourself", picker));
  const tile = (n, z) => `<div style="display:flex;height:100%;align-items:center;justify-content:center;gap:${22 * z}px"><img src="${src(icon)}" width=${88 * z} height=${88 * z}><div><h1 style="font-size:${46 * z}px">SerenBlock</h1><p style="font-size:${19 * z}px;margin-top:${6 * z}px">Calm, ad-free browsing</p></div></div>`;
  await render("promo-small-440x280.png", 440, 280, tile("", 1));
  await render("promo-marquee-1400x560.png", 1400, 560, tile("", 2));
} finally { await c.close(); srv.close(); }
