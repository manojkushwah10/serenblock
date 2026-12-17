// Asli websites par jaanch, extension ke BINA aur SAATH (temporary Chrome profile, koi login nahi).
//   node tools/live-test.mjs            SHOTS=<folder> dene par screenshots bhi
// Ye pass/fail suite nahi hai: sites aur unke ads roz badalte hain. Pakki jaanch browser-test.mjs hai.
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./chrome.mjs";

const EXT = join(dirname(fileURLToPath(import.meta.url)), "..");
const VIDEOS = (process.env.VIDEOS || "dQw4w9WgXcQ,kJQP7kiw5Fk,9bZkp7q19f0,JGwWNGJdvx8,RgKAFK5djSk").split(",");
const SITES = (process.env.SITES || "https://www.speedtest.net/,https://www.cnet.com/,https://timesofindia.indiatimes.com/,https://www.independent.co.uk/,https://www.ndtv.com/").split(",");
const AD_HOST = /doubleclick\.net|googlesyndication|adnxs|amazon-adsystem|criteo|taboola|outbrain|pubmatic|rubiconproject|openx\.net|casalemedia|adsrvr|teads|smartadserver|3lift/;

async function run(withExt) {
  const c = await launch(["--window-size=1400,900", "--autoplay-policy=no-user-gesture-required", "--mute-audio"]);
  const ua = (await c.send("Browser.getVersion")).userAgent.replace("Headless", "");
  const out = {};
  try {
    if (withExt) { await c.send("Extensions.loadUnpacked", { path: EXT }); await sleep(10000); }
    const open = async (url) => {
      const p = await c.attach(), s = p.sessionId, net = { ok: 0, blocked: 0 }, errs = [];
      const reqs = new Map();
      c.listeners.push((m) => {
        if (m.sessionId !== s) return;
        if (m.method === "Network.requestWillBeSent") reqs.set(m.params.requestId, m.params.request.url);
        if (m.method === "Network.responseReceived" && AD_HOST.test(new URL(m.params.response.url).hostname)) net.ok++;
        if (m.method === "Network.loadingFailed" && m.params.blockedReason) net.blocked++;
        if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0] || "");
      });
      for (const d of ["Network", "Page", "Runtime"]) await c.send(d + ".enable", {}, s);
      await c.send("Network.setUserAgentOverride", { userAgent: ua }, s);
      await c.send("Page.navigate", { url }, s);
      const ev = (e) => Promise.race([c.evalIn(s, e), sleep(15000).then(() => { throw new Error("timeout"); })]).catch((x) => "ERR " + x.message.slice(0, 80));
      const shot = async (n) => process.env.SHOTS && writeFileSync(join(process.env.SHOTS, `${n}-${withExt ? "with" : "without"}.png`), Buffer.from((await c.send("Page.captureScreenshot", {}, s)).data, "base64"));
      return { ...p, ev, shot, net, errs, close: () => c.send("Target.closeTarget", { targetId: p.targetId }) };
    };

    for (const v of VIDEOS) {
      const p = await open(`https://www.youtube.com/watch?v=${v}`);
      let ad = 0, t = 0;
      for (let i = 0; i < 36; i++) {                      // 18 second tak har aadhe second dekho
        await sleep(500);
        if (await p.ev("!!document.querySelector('#movie_player.ad-showing')") === true) ad++;
      }
      t = await p.ev("document.querySelector('#movie_player video')?.currentTime || 0");
      out["YouTube " + v] = { adSeconds: ad / 2, adData: await p.ev("!!window.ytInitialPlayerResponse?.adPlacements"), playedTo: Math.round(t),
        warning: await p.ev("!!document.querySelector('ytd-enforcement-message-view-model')"), error: await p.ev("document.querySelector('.ytp-error')?.innerText?.slice(0,80) || null") };
      if (v === VIDEOS[0]) await p.shot("youtube");
      await p.close();
    }
    // YouTube ke andar ek video se doosre par (bina page reload)
    {
      const p = await open(`https://www.youtube.com/watch?v=${VIDEOS[0]}`); await sleep(8000);
      await p.ev("document.querySelector('a[href^=\"/watch?v=\"]:not([href*=\"" + VIDEOS[0] + "\"])')?.click()");
      let ad = 0; for (let i = 0; i < 30; i++) { await sleep(500); if (await p.ev("!!document.querySelector('#movie_player.ad-showing')") === true) ad++; }
      out["YouTube next video"] = { adSeconds: ad / 2, playedTo: Math.round(await p.ev("document.querySelector('#movie_player video')?.currentTime || 0")), moved: await p.ev(`!location.href.includes("${VIDEOS[0]}")`) };
      await p.close();
    }
    {
      const p = await open("https://www.twitch.tv/directory/all?sort=VIEWER_COUNT"); await sleep(8000);
      const ch = await p.ev("[...document.querySelectorAll('a[data-a-target=\"preview-card-image-link\"]')].slice(0,4).map(a=>a.getAttribute('href'))");
      await p.close();
      for (const h of Array.isArray(ch) ? ch : []) {
        const w = await open("https://www.twitch.tv" + h); let ad = 0, cover = 0, mutedAd = 0;
        for (let i = 0; i < 40; i++) { await sleep(500);
          const r = await w.ev("[!!document.querySelector('[data-a-target=\"video-ad-label\"],[data-a-target=\"video-ad-countdown\"]'), !!document.getElementById('serenblock-twitch-cover'), !!document.querySelector('video')?.muted]");
          if (r[0]) { ad++; if (r[1]) cover++; if (r[2]) mutedAd++; } }
        out["Twitch " + h] = { adSeconds: ad / 2, covered: cover / 2, muted: mutedAd / 2, playedTo: Math.round(await w.ev("document.querySelector('video')?.currentTime || 0")) };
        await w.shot("twitch"); await w.close();
      }
    }
    {
      const p = await open("https://open.spotify.com/"); await sleep(10000);
      out["Spotify (no login)"] = { text: (await p.ev("document.body.innerText.length")), cards: await p.ev("document.querySelectorAll('[data-testid*=card], [data-encore-id=card]').length"), errors: p.errs.length, adRequests: p.net.ok, blocked: p.net.blocked };
      await p.shot("spotify"); await p.close();
    }
    for (const u of SITES) {
      const p = await open(u); await sleep(9000); await p.ev("scrollTo(0, 2500)"); await sleep(4000);
      out[new URL(u).hostname] = { adRequests: p.net.ok, blocked: p.net.blocked, text: await p.ev("document.body.innerText.length"),
        adFrames: await p.ev("[...document.querySelectorAll('iframe')].filter(f => /google_ads|doubleclick|safeframe|taboola/i.test(f.id + f.src) && f.offsetHeight > 30).length"),
        warning: await p.ev("/(disable|turn off|pause).{0,30}ad.?block/i.test(document.body.innerText)") };
      await p.shot(new URL(u).hostname); await p.close();
    }
  } finally { await c.close(); }
  return out;
}
const [without, withE] = await Promise.all([run(false), run(true)]);
for (const k of new Set([...Object.keys(without), ...Object.keys(withE)])) {
  console.log(k);
  console.log("   without:", JSON.stringify(without[k] ?? null));
  console.log("   with:   ", JSON.stringify(withE[k] ?? null));
}
