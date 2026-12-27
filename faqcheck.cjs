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
  await new Promise((r) => server.listen(8790, "127.0.0.1", r));
  const profileDir = path.join(ROOT, ".temp", "chrome-profile-faq");
  fs.rmSync(profileDir, { recursive: true, force: true });
  const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", ["--headless=new", "--remote-debugging-port=9336", "--user-data-dir=" + profileDir, "--no-first-run", "--disable-gpu", "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
  let targets = null;
  for (let i = 0; i < 40; i++) { try { targets = await (await fetch("http://127.0.0.1:9336/json/list")).json(); if (targets.some((t) => t.type === "page")) break; } catch (e) {} await sleep(250); }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map(); let msgId = 0;
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++msgId; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: "http://127.0.0.1:8790/index.html" });
  await sleep(2200);

  const initial = await evaluate(`(() => ({
    count: document.querySelectorAll("#faq details").length,
    open: [...document.querySelectorAll("#faq details")].map((d) => d.open),
    items: [...document.querySelectorAll("#faq details")].map((d) => ({ q: d.querySelector("summary").textContent, a: d.querySelector("div").textContent }))
  }))()`);
  console.log("FAQ count:", initial.count, "open:", JSON.stringify(initial.open));
  initial.items.forEach((it, i) => console.log(" " + (i + 1) + ") " + it.q + " => " + it.a));

  // open items 2, 3 and 5 by clicking summaries; multiple should stay open together
  await evaluate(`(() => {
    const list = [...document.querySelectorAll("#faq details")];
    [1, 2, 4].forEach((i) => list[i].querySelector("summary").click());
  })()`);
  await sleep(300);
  const after = await evaluate(`(() => ({ open: [...document.querySelectorAll("#faq details")].map((d) => d.open), boxScroll: document.querySelector("#faq").scrollHeight, boxClient: document.querySelector("#faq").clientHeight }))()`);
  console.log("after clicking 2,3,5 -> open:", JSON.stringify(after.open), "scroll:", after.boxScroll, "/", after.boxClient);

  // collapse first, scroll boxes to match screenshots
  await evaluate(`document.querySelectorAll("#faq details")[0].open = false`);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(ROOT, ".temp", "shots", "08-faq-open.png"), Buffer.from(shot.data, "base64"));
  const faqShot = await evaluate(`(() => {
    const box = document.querySelector("#faq");
    box.scrollTop = 0;
    const r = box.getBoundingClientRect();
    return { x: Math.floor(r.left), y: Math.floor(r.top), w: Math.ceil(r.width), h: Math.ceil(r.height) };
  })()`);
  const clip = await send("Page.captureScreenshot", { format: "png", clip: { x: faqShot.x - 20, y: faqShot.y - 60, width: faqShot.w + 40, height: faqShot.h + 80, scale: 1 } });
  fs.writeFileSync(path.join(ROOT, ".temp", "shots", "09-faq-panel.png"), Buffer.from(clip.data, "base64"));
  await evaluate(`document.querySelector("#faq").scrollTop = 150`);
  await sleep(150);
  const clip2 = await send("Page.captureScreenshot", { format: "png", clip: { x: faqShot.x - 20, y: faqShot.y - 60, width: faqShot.w + 40, height: faqShot.h + 80, scale: 1 } });
  fs.writeFileSync(path.join(ROOT, ".temp", "shots", "10-faq-panel-scrolled.png"), Buffer.from(clip2.data, "base64"));

  ws.close(); chrome.kill(); server.close();
  console.log("DONE-FAQ");
  process.exit(0);
}
main().catch((e) => { console.error("FAQCHECK FAILED", e); process.exit(1); });
