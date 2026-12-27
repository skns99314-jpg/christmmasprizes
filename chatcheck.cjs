const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const ROOT = "C:/Users/pc/Downloads/NitroChristmas";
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
  await new Promise((r) => server.listen(8791, "127.0.0.1", r));
  const profileDir = path.join(ROOT, ".temp", "chrome-profile-chat");
  fs.rmSync(profileDir, { recursive: true, force: true });
  const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", ["--headless=new", "--remote-debugging-port=9337", "--user-data-dir=" + profileDir, "--no-first-run", "--disable-gpu", "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
  let targets = null;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch("http://127.0.0.1:9337/json/list")).json(); if (targets.some((t) => t.type === "page")) break; } catch (e) {} await sleep(250); }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map(); let msgId = 0; const events = [];
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } else if (m.method) events.push(m); };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: "http://127.0.0.1:8791/index.html" });
  await sleep(1500);
  const read = () => evaluate(`(() => {
    const rows = [...document.querySelectorAll("#messages div")];
    return { count: rows.length, names: [...new Set(rows.map((r) => (r.querySelector("u") || {}).textContent).filter(Boolean))], texts: rows.map((r) => r.textContent) };
  })()`);
  const a = await read();
  console.log("initial rows:", a.count, "distinct names:", a.names.length);
  console.log("names:", a.names.join(", "));
  await sleep(14000);
  const b = await read();
  console.log("after 15s rows:", b.count, "distinct names:", b.names.length);
  const say = b.texts.filter((t) => /legit|tysm|claimed|gg|best site|trust site|w site|vouch/i.test(t));
  console.log("style lines seen:", say.length);
  console.log("claimed lines:", b.texts.filter((t) => /just claimed/.test(t)).length, "of", b.count);
  console.log("turkish chars in chat:", b.texts.filter((t) => /[???????]/.test(t)).length);
  console.log(say.slice(0, 14).join("\n"));
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(200);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(ROOT, ".temp", "shots", "11-chat-names.png"), Buffer.from(shot.data, "base64"));
  const errs = events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Log.entryAdded" && e.params.entry.level === "error"));
  console.log("errors:", errs.length);
  ws.close(); chrome.kill(); server.close();
  console.log("DONE-CHAT");
  process.exit(0);
}
main().catch((e) => { console.error("CHATCHECK FAILED", e); process.exit(1); });
