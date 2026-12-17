// Chrome ko temporary profile me CDP pipe se chalana (browser-test, live-test aur update-lists ke liye).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium"].find(existsSync);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch(extraArgs = [], path = CHROME) {
  if (!path) throw new Error("Chrome nahi mila. CHROME=/path/to/chrome dein.");
  const tmp = mkdtempSync(join(tmpdir(), "serenblock-chrome-"));
  const child = spawn(path, ["--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
    `--user-data-dir=${tmp}`, "--no-first-run", "--no-default-browser-check", ...(process.env.CI ? ["--no-sandbox"] : []), ...extraArgs, "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  let buf = "", nextId = 1;
  const pending = new Map(), listeners = [];
  child.stdio[4].setEncoding("utf8").on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\0")) >= 0) {
      const msg = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
      const p = pending.get(msg.id);
      if (p) { pending.delete(msg.id); msg.error ? p.rej(new Error(JSON.stringify(msg.error))) : p.res(msg.result); }
      else listeners.forEach((l) => l(msg));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = nextId++; pending.set(id, { res, rej });
    child.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
  });
  const evalIn = async (sessionId, expression, userGesture = false) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const attach = async (url = "about:blank") => {
    const { targetId } = await send("Target.createTarget", { url });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    return { targetId, sessionId };
  };
  const close = async () => {
    const gone = new Promise((r) => child.once("exit", r));
    child.kill();
    await Promise.race([gone, sleep(4000)]);
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  };
  return { send, evalIn, attach, listeners, close };
}
