const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const ROOT = "C:/Users/pc/Downloads/NitroChristmas";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const profileDir = path.join(ROOT, ".temp", "chrome-profile-3");
  fs.rmSync(profileDir, { recursive: true, force: true });
  const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", ["--headless=new", "--remote-debugging-port=9335", "--user-data-dir=" + profileDir, "--no-first-run", "--disable-gpu", "about:blank"], { stdio: "ignore" });
  let targets = null;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch("http://127.0.0.1:9335/json/list")).json(); if (targets.some((t) => t.type === "page")) break; } catch (e) {} await sleep(250); }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map(); let msgId = 0;
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  await send("Page.enable"); await send("Runtime.enable");
  await send("Page.navigate", { url: "file:///C:/Users/pc/Downloads/NitroChristmas/index.html" });
  await sleep(3000);
  console.log("file:// fonts:", JSON.stringify(await evaluate(`(async () => {
    await document.fonts.ready;
    const loaded = [...document.fonts].map((f) => f.family + ":" + f.status + ":" + f.weight);
    return { check: document.fonts.check('14px Rubik'), status: document.fonts.status, loaded, bodyFont: getComputedStyle(document.body).fontFamily, sampleWidth: (() => { const c = document.createElement('canvas').getContext('2d'); c.font = '14px Rubik'; const a = c.measureText('Choose Your Reward').width; c.font = '14px Arial'; const b = c.measureText('Choose Your Reward').width; return [a, b]; })() };
  })()`)));
  ws.close(); chrome.kill();
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
