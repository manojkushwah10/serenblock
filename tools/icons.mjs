// icons/*.png banana (ek hi SVG se).   node tools/icons.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./chrome.mjs";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "../icons");
// 128 wale me store ke niyam ke hisaab se 16px khaali kinara; chhote icon poori jagah lete hain
const svg = (size, off) => {
  const box = size === 128 ? "-21 -21 170 170" : "0 0 128 128";
  const [a, b, c] = off ? ["#6b6966", "#8d8a86", "#6b6966"] : ["#b9622f", "#e8925a", "#c96c38"];
  const wave = size <= 16 ? 12 : 9;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="128" height="128" rx="32" fill="url(#g)"/><path d="M64 20 100 32v31c0 22-15 39-36 47-21-8-36-25-36-47V32z" fill="#fff"/><path d="M45 67c6-10 13-10 19-3s13 7 19-3" fill="none" stroke="${c}" stroke-width="${wave}" stroke-linecap="round"/></svg>`;
};
const c = await launch();
try {
  const { sessionId: s } = await c.attach();
  for (const size of [16, 32, 48, 128]) for (const off of [false, true]) {
    await c.send("Emulation.setDeviceMetricsOverride", { width: size, height: size, deviceScaleFactor: 1, mobile: false }, s);
    await c.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } }, s);
    await c.evalIn(s, `document.documentElement.innerHTML = ${JSON.stringify(`<body style="margin:0;line-height:0">${svg(size, off)}`)}; 1`);
    writeFileSync(join(DIR, `icon${size}${off ? "_off" : ""}.png`), Buffer.from((await c.send("Page.captureScreenshot", {}, s)).data, "base64"));
  }
} finally { await c.close(); }
