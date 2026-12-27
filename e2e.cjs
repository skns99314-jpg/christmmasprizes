// Local static server + headless Chrome CDP smoke test for NitroChristmas
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = "C:/Users/pc/Downloads/NitroChristmas";
const OUT = path.join(ROOT, ".temp", "shots");
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json"
};

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  let file = path.join(ROOT, urlPath === "/" ? "index.html" : urlPath);
  if (!file.startsWith(path.normalize(ROOT))) { res.writeHead(403); res.end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end("not found"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(data);
  });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await new Promise((r) => server.listen(8788, "127.0.0.1", r));
  const profileDir = path.join(ROOT, ".temp", "chrome-profile");
  fs.rmSync(profileDir, { recursive: true, force: true });

  const chrome = spawn("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", [
    "--headless=new",
    "--remote-debugging-port=9333",
    "--user-data-dir=" + profileDir,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--hide-scrollbars",
    "--window-size=1440,900",
    "about:blank"
  ], { stdio: "ignore" });

  let targets = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch("http://127.0.0.1:9333/json/list");
      targets = await res.json();
      if (targets.some((t) => t.type === "page")) break;
    } catch (e) {}
    await sleep(250);
  }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);

  const pending = new Map();
  const events = [];
  let msgId = 0;

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method) {
      events.push(msg);
    }
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval failed: " + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  };

  const shot = async (name) => {
    const r = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(OUT, name + ".png"), Buffer.from(r.data, "base64"));
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Log.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const nav = async (url) => {
    events.length = 0;
    await send("Page.navigate", { url });
    await sleep(2500);
  };

  const requests = () => events
    .filter((e) => e.method === "Network.requestWillBeSent")
    .map((e) => e.params.request.url);

  await nav("http://127.0.0.1:8788/index.html");

  const step1 = await evaluate(`(() => ({
    title: document.title,
    placeholder: document.querySelector("#username").placeholder,
    nitroPressed: document.querySelector('[data-reward="nitro"]').getAttribute("aria-pressed"),
    robuxPressed: document.querySelector('[data-reward="robux"]').getAttribute("aria-pressed"),
    nextDisabled: document.querySelector("#next").disabled,
    faqCount: document.querySelectorAll("#faq details").length,
    chatLines: document.querySelectorAll("#messages div").length,
    clock: document.querySelector("#clock").textContent,
    snowCount: document.querySelectorAll("#snow span").length,
    questHidden: document.querySelector("#quest-view").hidden,
    refreshShown: getComputedStyle(document.querySelector("#quest-refresh")).display,
    chatDisabled: document.querySelector("#chatText").disabled,
    chatPlaceholder: document.querySelector("#chatText").placeholder,
    sendButton: !!document.querySelector("#send"),
    lockIcons: document.querySelectorAll(".locked-icon, .locked-lock").length,
    hasAdBlue: typeof window.AdBlueMedia === "object"
  }))()`);
  console.log("STEP1 reward view:", JSON.stringify(step1));
  console.log("STEP1 feed requests:", requests().filter((u) => u.includes("offers/feed.php")));
  await shot("01-reward-nitro");

  // switch to Roblox card
  await evaluate(`document.querySelector('[data-reward="robux"]').click()`);
  const step2 = await evaluate(`(() => ({
    placeholder: document.querySelector("#username").placeholder,
    robuxPressed: document.querySelector('[data-reward="robux"]').getAttribute("aria-pressed"),
    nitroPressed: document.querySelector('[data-reward="nitro"]').getAttribute("aria-pressed"),
    bodyClass: document.body.className,
    mascot: document.querySelector("#mascot").getAttribute("src")
  }))()`);
  console.log("STEP2 robux selected:", JSON.stringify(step2));

  // type Roblox username
  await evaluate(`(() => {
    const i = document.querySelector("#username");
    i.value = "Roblox";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const step3 = await evaluate(`(() => ({
    tick: document.querySelector("#username").closest("label").className,
    nextDisabled: document.querySelector("#next").disabled
  }))()`);
  console.log("STEP3 typed Roblox:", JSON.stringify(step3));

  // wait for profile prefetch through relay
  await sleep(4500);
  await shot("02-typed-robux");

  await evaluate(`document.querySelector("#next").click()`);
  await sleep(800);
  let profile = await evaluate(`(() => ({
    screen: document.querySelector("#profile-view").hidden ? "other" : "profile",
    loading: document.querySelector("#pf-loading").hidden,
    display: document.querySelector("#pf-display").textContent,
    user: document.querySelector("#pf-user").textContent,
    nameHidden: document.querySelector("#pf-name").hidden,
    yesDisabled: document.querySelector("#pf-yes").disabled,
    errorText: document.querySelector("#pf-error").textContent,
    errorHidden: document.querySelector("#pf-error").hidden,
    mascot: document.querySelector("#mascot").getAttribute("src")
  }))()`);
  if (profile.nameHidden) {
    await sleep(4000);
    profile = await evaluate(`(() => ({
      screen: document.querySelector("#profile-view").hidden ? "other" : "profile",
      loading: document.querySelector("#pf-loading").hidden,
      display: document.querySelector("#pf-display").textContent,
      user: document.querySelector("#pf-user").textContent,
      nameHidden: document.querySelector("#pf-name").hidden,
      yesDisabled: document.querySelector("#pf-yes").disabled,
      errorText: document.querySelector("#pf-error").textContent,
      errorHidden: document.querySelector("#pf-error").hidden,
      mascot: document.querySelector("#mascot").getAttribute("src")
    }))()`);
  }
  console.log("STEP4 profile view:", JSON.stringify(profile));
  console.log("STEP4 relay requests:", requests().filter((u) => u.includes("roblox") || u.includes("jina") || u.includes("corsfix")).slice(0, 6));
  await shot("03-profile-confirm");

  // yes -> quest wall
  await evaluate(`document.querySelector("#pf-yes").click()`);
  await sleep(1200);
  const quests = await evaluate(`(() => ({
    questHidden: document.querySelector("#quest-view").hidden,
    title: document.querySelector(".qv-title").textContent,
    sub: document.querySelector(".qv-sub").textContent,
    reward: document.querySelector("#quest-reward").textContent,
    buttons: [...document.querySelectorAll("#quest-list .quest-btn")].map((a) => ({ text: a.textContent, href: a.href.slice(0, 60) })),
    emptyMsg: (document.querySelector(".quest-empty") || {}).textContent || null,
    refreshShown: getComputedStyle(document.querySelector("#quest-refresh")).display,
    timerShown: getComputedStyle(document.querySelector(".timer")).display,
    bodyClass: document.body.className
  }))()`);
  console.log("STEP5 quests (robux):", JSON.stringify(quests, null, 1));
  await shot("04-quests-robux");

  // reload: Nitro flow (default card) -> Discord username placeholder -> Next -> quests directly
  await nav("http://127.0.0.1:8788/index.html");
  const nitro1 = await evaluate(`(() => ({ placeholder: document.querySelector("#username").placeholder, pressed: document.querySelector('[data-reward="nitro"]').getAttribute("aria-pressed") }))()`);
  await evaluate(`(() => {
    const i = document.querySelector("#username");
    i.value = "nitro_enjoyer";
    i.dispatchEvent(new Event("input", { bubbles: true }));
  })()`);
  const nitro2 = await evaluate(`(() => ({ tick: document.querySelector("#username").closest("label").className, nextDisabled: document.querySelector("#next").disabled }))()`);
  await evaluate(`document.querySelector("#next").click()`);
  await sleep(700);
  const nitro3 = await evaluate(`(() => ({
    questHidden: document.querySelector("#quest-view").hidden,
    profileHidden: document.querySelector("#profile-view").hidden,
    reward: document.querySelector("#quest-reward").textContent,
    mascot: document.querySelector("#mascot").getAttribute("src"),
    chatDisabled: document.querySelector("#chatText").disabled, chatPlaceholder: document.querySelector("#chatText").placeholder, lockedPlaceholder: document.querySelector("#chatText").placeholder,
    buttons: [...document.querySelectorAll("#quest-list .quest-btn")].map((a) => a.textContent),
    skeletons: document.querySelectorAll("#quest-list .quest-skeleton").length
  }))()`);
  await sleep(1500);
  const nitro4 = await evaluate(`(() => ({ buttons: [...document.querySelectorAll("#quest-list .quest-btn")].map((a) => ({ text: a.textContent, href: a.href })), empty: (document.querySelector(".quest-empty") || {}).textContent || null }))()`);
  console.log("STEP6 nitro defaults:", JSON.stringify(nitro1), JSON.stringify(nitro2), JSON.stringify(nitro3));
  console.log("STEP6 nitro offers:", JSON.stringify(nitro4, null, 1));
  await shot("05-quests-nitro");

  // refresh button
  await evaluate(`document.querySelector("#quest-refresh").click()`);
  await sleep(1500);
  const refreshed = await evaluate(`(() => ({ buttons: document.querySelectorAll("#quest-list .quest-btn").length, spinning: document.querySelector("#quest-refresh").classList.contains("spinning") }))()`);
  console.log("STEP7 refresh:", JSON.stringify(refreshed));

  // console + exceptions + failed requests
  const consoleMsgs = events.filter((e) => e.method === "Runtime.consoleAPICalled" || e.method === "Runtime.exceptionThrown" || e.method === "Log.entryAdded")
    .map((e) => JSON.stringify(e.params).slice(0, 300));
  console.log("CONSOLE/EXC count:", consoleMsgs.length);
  consoleMsgs.slice(0, 12).forEach((m) => console.log("  ", m));
  const feedResp = events.filter((e) => e.method === "Network.responseReceived" && e.params.response.url.includes("feed.php"))
    .map((e) => e.params.response.status + " " + e.params.response.url.slice(0, 130));
  console.log("FEED responses:", feedResp);

  // mobile viewport check
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(400);
  await shot("06-mobile-quests-nitro");

  ws.close();
  chrome.kill();
  server.close();
  console.log("DONE");
  process.exit(0);
}

main().catch((err) => { console.error("E2E FAILED:", err); process.exit(1); });
