// Extra checks: not-found error path, No/back navigation, file:// double-click flow.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = "C:/Users/pc/Downloads/NitroChristmas";
const OUT = path.join(ROOT, ".temp", "shots");
fs.mkdirSync(OUT, { recursive: true });
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".webp": "image/webp", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".ico": "image/x-icon" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split("?")[0]);
  const file = path.join(ROOT, p === "/" ? "index.html" : p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await new Promise((r) => server.listen(8789, "127.0.0.1", r));
  const profileDir = path.join(ROOT, ".temp", "chrome-profile-2");
  fs.rmSync(profileDir, { recursive: true, force: true });
  const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
    "--headless=new", "--remote-debugging-port=9334", "--user-data-dir=" + profileDir,
    "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "--window-size=1440,900", "about:blank"
  ], { stdio: "ignore" });

  let targets = null;
  for (let i = 0; i < 40; i++) {
    try { targets = await (await fetch("http://127.0.0.1:9334/json/list")).json(); if (targets.some((t) => t.type === "page")) break; } catch (e) {}
    await sleep(250);
  }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map(); const events = []; let msgId = 0;
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.reject(new Error(JSON.stringify(msg.error))) : p.resolve(msg.result); }
    else if (msg.method) events.push(msg);
  };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  await send("Page.navigate", { url: "http://127.0.0.1:8789/index.html" });
  await sleep(2000);

  // --- not found path ---
  await evaluate(`document.querySelector('[data-reward="robux"]').click()`);
  await evaluate(`(() => { const i = document.querySelector("#username"); i.value = "zzqqxxnosuchuser993"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await evaluate(`document.querySelector("#next").click()`);
  let state = null;
  for (let i = 0; i < 12; i++) {
    await sleep(1000);
    state = await evaluate(`(() => ({ cls: document.querySelector("#profile-view").className, err: document.querySelector("#pf-error").textContent, errHidden: document.querySelector("#pf-error").hidden, backHidden: document.querySelector("#pf-back").hidden }))()`);
    if (!state.errHidden) break;
  }
  console.log("NOTFOUND state:", JSON.stringify(state));
  const shotA = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(OUT, "07-profile-notfound.png"), Buffer.from(shotA.data, "base64"));

  await evaluate(`document.querySelector("#pf-back").click()`);
  await sleep(300);
  console.log("BACK state:", JSON.stringify(await evaluate(`(() => ({ rewardHidden: document.querySelector("#reward-view").hidden, profileHidden: document.querySelector("#profile-view").hidden, mascot: document.querySelector("#mascot").getAttribute("src"), bodyClass: document.body.className }))()`)));

  // --- valid name then No ---
  await evaluate(`(() => { const i = document.querySelector("#username"); i.value = "Roblox"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await evaluate(`document.querySelector("#next").click()`);
  for (let i = 0; i < 12; i++) { await sleep(800); const ok = await evaluate(`!document.querySelector("#pf-yes").disabled`); if (ok) break; }
  await evaluate(`document.querySelector("#pf-no").click()`);
  await sleep(300);
  console.log("NO state:", JSON.stringify(await evaluate(`(() => ({ rewardHidden: document.querySelector("#reward-view").hidden, profileHidden: document.querySelector("#profile-view").hidden, mascot: document.querySelector("#mascot").getAttribute("src"), bodyClass: document.body.className }))()`)));

  // --- file:// flow ---
  events.length = 0;
  await send("Page.navigate", { url: "file:///C:/Users/pc/Downloads/NitroChristmas/index.html" });
  await sleep(2500);
  console.log("FILE initial:", JSON.stringify(await evaluate(`(() => ({ title: document.title, placeholder: document.querySelector("#username").placeholder, css: getComputedStyle(document.querySelector("article")).borderRadius, chatLines: document.querySelectorAll("#messages div").length }))()`)));
  await sleep(1500);
  const feedResp = events.filter((e) => e.method === "Network.responseReceived" && e.params.response.url.includes("feed.php")).map((e) => e.params.response.status);
  console.log("FILE feed statuses:", feedResp);
  await evaluate(`(() => { document.querySelector('[data-reward="robux"]').click(); const i = document.querySelector("#username"); i.value = "Roblox"; i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  await evaluate(`document.querySelector("#next").click()`);
  let fileProfile = null;
  for (let i = 0; i < 14; i++) { await sleep(1000); fileProfile = await evaluate(`(() => ({ display: document.querySelector("#pf-display").textContent, user: document.querySelector("#pf-user").textContent, nameHidden: document.querySelector("#pf-name").hidden, err: document.querySelector("#pf-error").textContent }))()`); if (!fileProfile.nameHidden || fileProfile.err) break; }
  console.log("FILE profile:", JSON.stringify(fileProfile));
  await evaluate(`document.querySelector("#pf-yes").click()`);
  await sleep(1200);
  console.log("FILE quests:", JSON.stringify(await evaluate(`(() => ({ questHidden: document.querySelector("#quest-view").hidden, buttons: [...document.querySelectorAll("#quest-list .quest-btn")].map((a) => a.textContent).length, reward: document.querySelector("#quest-reward").textContent }))()`)));

  const problems = events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error")).map((e) => JSON.stringify(e.params).slice(0, 300));
  console.log("FILE problems:", problems.length, problems.slice(0, 5));

  ws.close(); chrome.kill(); server.close();
  console.log("DONE2");
  process.exit(0);
}
main().catch((err) => { console.error("E2E2 FAILED:", err); process.exit(1); });
