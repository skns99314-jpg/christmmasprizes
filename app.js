/* Bloxgifts — reward picker, instant Roblox profile confirm, AdBlueMedia quest wall,
 * simulated live chat, countdown timer and snow. English/Turkish strings are
 * switched by the `tr` flag. */
(function () {
  "use strict";

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  /* ---------------- config ---------------- */
  const REWARDS = {
    nitro: {
      reward: "Discord Nitro",
      placeholder: "Your Discord Username..",
      placeholderTr: "Discord kullanıcı adın..",
      kind: "discord",
      mascot: "assets/wumpus-character.png"
    },
    robux: {
      reward: "5,000 Robux",
      placeholder: "Your Roblox Username..",
      placeholderTr: "Roblox kullanıcı adın..",
      kind: "roblox",
      mascot: "assets/robux-character.webp"
    }
  };
  const ROBLOX_NAME = /^[A-Za-z0-9_]{3,20}$/;
  const LS_KEY = "nrprof:v1:";

  const flow = { reward: "nitro", username: "", screen: "reward" };
  let tr = false;

  /* ---------------- dom ---------------- */
  const input = $("#username");
  const inputLabel = input.closest("label");
  const nextBtn = $("#next");
  const cards = $$(".reward-card");
  const mascot = $("#mascot");

  /* ---------------- reward picker ---------------- */
  function usernameValue() {
    return input.value.trim();
  }

  function isValidValue(value) {
    if (flow.reward === "robux") {
      return ROBLOX_NAME.test(value);
    }
    return value.length >= 2 && value.length <= 32;
  }

  function updatePlaceholder() {
    const conf = REWARDS[flow.reward];
    input.placeholder = tr ? conf.placeholderTr : conf.placeholder;
  }

  function prefetchOffers(slug) {
    if (!window.AdBlueMedia || !window.AdBlueMedia.prefetch) {
      return;
    }
    window.AdBlueMedia.prefetch(slug, "");
  }

  function selectReward(slug) {
    const conf = REWARDS[slug];
    if (!conf) {
      return;
    }
    flow.reward = slug;
    document.body.classList.toggle("reward-mode-roblox", slug === "robux");
    cards.forEach((card) => {
      card.setAttribute("aria-pressed", String(card.dataset.reward === slug));
    });
    mascot.src = conf.mascot;
    updatePlaceholder();
    syncInput();
    prefetchOffers(slug);
  }

  function syncInput() {
    const value = usernameValue();
    const ok = isValidValue(value);
    inputLabel.classList.toggle("ok", ok);
    nextBtn.disabled = !ok;
    clearTimeout(prefetchTimer);

    if (flow.reward === "robux" && ROBLOX_NAME.test(value)) {
      if (profileCache.has(value.toLowerCase())) {
        lookupProfile(value);
      } else {
        prefetchTimer = setTimeout(() => lookupProfile(value), 110);
      }
    }
  }

  /* ---------------- screens ---------------- */
  function showScreen(name) {
    flow.screen = name;
    $("#reward-view").hidden = name !== "reward";
    $("#profile-view").hidden = name !== "profile";
    $("#quest-view").hidden = name !== "quests";
    document.body.classList.toggle("profile-mode", name === "profile");
    document.body.classList.toggle("quest-mode", name === "quests");
  }

  function goNext() {
    const value = usernameValue();
    if (!isValidValue(value)) {
      return;
    }
    flow.username = value;

    if (REWARDS[flow.reward].kind === "discord") {
      goQuests();
      return;
    }
    openProfile(value);
  }

  /* ---------------- quest wall (AdBlueMedia) ---------------- */
  function mountQuests(force) {
    const refreshBtn = $("#quest-refresh");
    if (!window.AdBlueMedia || !window.AdBlueMedia.mount) {
      return Promise.resolve();
    }
    if (force) {
      refreshBtn.classList.add("spinning");
    }
    return Promise.resolve(window.AdBlueMedia.mount($("#quest-list"), {
      s1: flow.reward,
      s2: "",
      force: Boolean(force)
    })).finally(() => refreshBtn.classList.remove("spinning"));
  }

  function goQuests() {
    $("#quest-reward").textContent = REWARDS[flow.reward].reward;
    mascot.src = REWARDS[flow.reward].mascot;
    showScreen("quests");
    mountQuests(false);
  }

  /* ---------------- Roblox profile lookup ---------------- */
  const profileCache = new Map();
  const avatarCache = new Map();
  let prefetchTimer = 0;
  let requestSeq = 0;
  let activeProfile = null;

  const pf = {
    view: $("#profile-view"),
    avatar: $("#pf-avatar"),
    loading: $("#pf-loading"),
    initial: $("#pf-initial"),
    name: $("#pf-name"),
    display: $("#pf-display"),
    user: $("#pf-user"),
    no: $("#pf-no"),
    yes: $("#pf-yes"),
    error: $("#pf-error"),
    back: $("#pf-back")
  };

  async function relayJson(url) {
    const urls = ["https://r.jina.ai/" + url];
    if (location.protocol === "http:" || location.protocol === "https:") {
      urls.push("https://proxy.corsfix.com/?" + url);
    }
    let lastError;
    for (const entry of urls) {
      try {
        const response = await fetch(entry, { cache: "no-store" });
        if (!response.ok) {
          throw new Error("http " + response.status);
        }
        let text = await response.text();
        const marker = text.indexOf("Markdown Content:");
        if (marker >= 0) {
          text = text.slice(marker + 17);
        }
        const first = text.indexOf("{");
        const end = text.lastIndexOf("}");
        if (first < 0 || end < first) {
          throw new Error("bad response");
        }
        return JSON.parse(text.slice(first, end + 1));
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError || new Error("relay failed");
  }

  function avatarSrc(url) {
    return "https://wsrv.nl/?url=" + encodeURIComponent(url) + "&w=150&h=150&output=png";
  }

  function preloadAvatar(id) {
    const key = String(id);
    if (avatarCache.has(key)) {
      return avatarCache.get(key);
    }
    const pending = (async () => {
      try {
        const data = await relayJson("https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=" + encodeURIComponent(key) + "&size=150x150&format=Png&isCircular=true");
        const row = data && Array.isArray(data.data) ? data.data[0] : null;
        if (!row || !row.imageUrl) {
          return null;
        }
        const src = avatarSrc(row.imageUrl);
        const probe = new Image();
        probe.src = src;
        return src;
      } catch (error) {
        return null;
      }
    })();
    avatarCache.set(key, pending);
    return pending;
  }

  function lsRead(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY + key) || "null");
      if (saved && saved.ok && saved.id && Date.now() - (saved.t || 0) < 21600000) {
        return saved;
      }
    } catch (error) {
      // Private mode or corrupted entry: fall through to a fresh lookup.
    }
    return null;
  }

  function lsWrite(key, result) {
    try {
      localStorage.setItem(LS_KEY + key, JSON.stringify(result));
    } catch (error) {
      // Storage full or disabled: cache is optional.
    }
  }

  function lookupProfile(name) {
    const key = name.toLowerCase();
    if (profileCache.has(key)) {
      return profileCache.get(key);
    }

    const saved = lsRead(key);
    if (saved) {
      const cached = { ok: true, id: saved.id, name: saved.name, displayName: saved.displayName };
      if (saved.avatar) {
        avatarCache.set(String(saved.id), Promise.resolve(saved.avatar));
        const warm = new Image();
        warm.src = saved.avatar;
      }
      const done = Promise.resolve(cached);
      profileCache.set(key, done);
      return done;
    }

    const pending = (async () => {
      try {
        const data = await relayJson("https://users.roblox.com/v1/users/search?keyword=" + encodeURIComponent(name) + "&limit=10");
        const rows = data && Array.isArray(data.data) ? data.data : [];
        const hit = rows.find((user) => String(user.name || "").toLowerCase() === key);
        if (!hit) {
          return { ok: false, error: "not_found" };
        }
        return { ok: true, id: hit.id, name: hit.name, displayName: hit.displayName || hit.name };
      } catch (error) {
        return { ok: false, error: "network" };
      }
    })();
    profileCache.set(key, pending);

    pending.then((result) => {
      if (!result || !result.ok) {
        profileCache.delete(key);
        return;
      }
      lsWrite(key, { ok: true, id: result.id, name: result.name, displayName: result.displayName, t: Date.now() });
      preloadAvatar(result.id).then((src) => {
        if (src) {
          lsWrite(key, { ok: true, id: result.id, name: result.name, displayName: result.displayName, avatar: src, t: Date.now() });
        }
      });
    });
    return pending;
  }

  function resetProfile() {
    pf.view.classList.remove("loaded", "failed");
    pf.view.classList.add("loading");
    pf.avatar.onload = null;
    pf.avatar.onerror = null;
    pf.avatar.hidden = true;
    pf.avatar.removeAttribute("src");
    pf.loading.hidden = false;
    pf.initial.hidden = true;
    pf.name.hidden = true;
    pf.user.hidden = true;
    pf.user.textContent = "";
    pf.error.hidden = true;
    pf.error.textContent = "";
    pf.back.hidden = true;
    pf.no.hidden = false;
    pf.yes.hidden = false;
    pf.yes.disabled = true;
  }

  function showProfile(result) {
    activeProfile = result;
    pf.view.classList.remove("loading", "failed");
    pf.view.classList.add("loaded");
    pf.error.hidden = true;
    pf.back.hidden = true;
    pf.display.textContent = result.displayName || result.name;
    pf.name.href = "https://www.roblox.com/users/" + result.id + "/profile";
    pf.name.hidden = false;
    pf.user.textContent = "@" + result.name;
    pf.user.hidden = false;
    pf.no.hidden = false;
    pf.yes.hidden = false;
    pf.yes.disabled = false;
    pf.initial.textContent = (result.displayName || result.name || "?").slice(0, 1);

    const img = pf.avatar;
    pf.loading.hidden = false;
    pf.initial.hidden = true;
    img.hidden = true;

    preloadAvatar(result.id).then((src) => {
      if (activeProfile !== result) {
        return;
      }
      if (!src) {
        pf.loading.hidden = true;
        pf.initial.hidden = false;
        return;
      }
      img.onload = () => {
        if (activeProfile !== result) {
          return;
        }
        img.hidden = false;
        pf.loading.hidden = true;
        pf.initial.hidden = true;
      };
      img.onerror = () => {
        if (activeProfile !== result) {
          return;
        }
        img.hidden = true;
        pf.loading.hidden = true;
        pf.initial.hidden = false;
      };
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        img.hidden = false;
        pf.loading.hidden = true;
        pf.initial.hidden = true;
      }
    });
  }

  function showProfileError(code) {
    pf.view.classList.remove("loading", "loaded");
    pf.view.classList.add("failed");
    pf.loading.hidden = true;
    pf.avatar.hidden = true;
    pf.name.hidden = true;
    pf.user.hidden = true;
    pf.error.hidden = false;
    pf.error.textContent = code === "not_found"
      ? (tr ? "Bu Roblox hesabı bulunamadı. Kullanıcı adını kontrol edip tekrar dene." : "We could not find that Roblox account. Check the username and try again.")
      : code === "invalid"
        ? (tr ? "Bu bir Roblox kullanıcı adı gibi görünmüyor. 3-20 harf, sayı veya alt çizgi kullan." : "That does not look like a Roblox username. Use 3-20 letters, numbers, or underscores.")
        : (tr ? "Roblox'a şu an ulaşılamadı. İnternetini kontrol edip tekrar dene." : "Could not reach Roblox right now. Check your connection and try again.");
    pf.back.hidden = false;
  }

  function backToReward() {
    requestSeq += 1;
    activeProfile = null;
    mascot.src = REWARDS[flow.reward].mascot;
    showScreen("reward");
    input.focus();
  }

  function openProfile(name) {
    requestSeq += 1;
    const seq = requestSeq;
    mascot.src = "assets/moderator-character.webp";
    showScreen("profile");
    resetProfile();

    if (!ROBLOX_NAME.test(name)) {
      showProfileError("invalid");
      return;
    }
    lookupProfile(name).then((result) => {
      if (seq !== requestSeq) {
        return;
      }
      if (!result || !result.ok) {
        showProfileError(result && result.error);
        return;
      }
      showProfile(result);
    });
  }

  /* ---------------- help box ---------------- */
  const HELP = [
    [
      "How do I use this?",
      "Select a reward, enter your Roblox username, and complete one of the quests.",
      "Nasıl kullanırım?",
      "Bir ödül seç, Roblox kullanıcı adını yaz ve görevlerden birini tamamla."
    ],
    [
      "How do I receive my prize?",
      "Your prize will be delivered to you via a Nitro gift link or a Roblox Giftcard.",
      "Ödülümü nasıl alırım?",
      "Ödülün sana bir Nitro hediye bağlantısı ya da Roblox hediye kartı olarak teslim edilir."
    ],
    [
      "What if I can't complete a quest?",
      "If you're having trouble with a quest, please disable your AdBlocker if you have one as they block our quest links. If that doesn't help, try another quest (you only need to complete 1). If none work, visit the site on another device (phone/tablet/PC/laptop) to get different quests, or try again tomorrow.",
      "Bir görevi tamamlayamazsam ne olur?",
      "Bir görevde sorun yaşıyorsan, varsa reklam engelleyicini (AdBlocker) kapat; görev bağlantılarını engelliyorlar. Bu işe yaramazsa başka bir görevi dene (sadece 1 tanesini tamamlaman yeterli). Hiçbiri çalışmazsa farklı görevler almak için siteye başka bir cihazdan (telefon/tablet/PC/dizüstü) gir ya da yarın tekrar dene."
    ],
    [
      "Why do I have to do a quest?",
      "Our site is funded by our partners - by completing their quests, you help us afford to give free rewards to everyone!",
      "Neden görev yapmam gerekiyor?",
      "Sitemiz iş ortaklarımız tarafından finanse ediliyor - onların görevlerini tamamlayarak herkese ücretsiz ödüller verebilmemize yardımcı oluyorsun!"
    ],
    [
      "Can I claim more than once?",
      "Yes, you can claim as many times as you want! However, keep in mind that a quest might not work again if you've done it already.",
      "Birden fazla alabilir miyim?",
      "Evet, istediğin kadar alabilirsin! Ancak unutma, daha önce tamamladığın bir görev tekrar çalışmayabilir."
    ],
    [
      "Is this an official Discord/Roblox website?",
      "No - we are not affiliated with or sponsored by Discord or Roblox. We are a group of developers, content creators, and enthusiasts working to make Discord and Roblox users happy!",
      "Resmî bir Discord/Roblox sitesi mi?",
      "Hayır - Discord veya Roblox ile bağlantılı ya da onlar tarafından desteklenen bir site değiliz. Discord ve Roblox kullanıcılarını mutlu etmek için çalışan bir grup geliştirici, içerik üreticisi ve tutkundan oluşuyoruz!"
    ]
  ];

  function buildHelp() {
    const faq = $("#faq");
    faq.replaceChildren();
    HELP.forEach((row, index) => {
      const details = document.createElement("details");
      details.open = index === 0;

      const summary = document.createElement("summary");
      summary.textContent = row[tr ? 2 : 0];

      const body = document.createElement("div");
      body.textContent = row[tr ? 3 : 1];

      details.append(summary, body);
      faq.appendChild(details);
    });
  }

  /* ---------------- simulated live chat ---------------- */
  const online = false;
  const chat = $("#messages");
  const field = $("#chatText");
  const onlineEl = $("em");
  const people = [
    "PineFox", "FrostByte", "MintyStar", "snow_owl", "BlueFlake", "GiftBox", "Luna_08", "PixelPine", "NovaSnow", "red_scarf",
    "gingerbread", "WinterSky", "SnowCat", "RiverIce", "Holly", "ChocoMint", "Frosty", "Bells",
    "Zx_Storm", "JettMain", "BloxyBoi", "LilGoat_YT", "n0va_x", "CookieKing", "XxSniperxX", "SnowQueen", "Flexer99", "IceCreamCat",
    "RoboRex", "Jxden", "Spookz_YT", "VortexPlayz", "CrystalLeaf", "FireDrake", "moonlight_x", "TurboTank", "xBrockx", "Toxic_Rose",
    "selene_1905", "Kaiden_99", "not_aiden", "PlayerOne", "w_Luna", "PixelWizard", "shadow_kid", "BloxerKing", "Ace_Dz", "snowbunny",
    "TurboEli", "Kxng_Echo", "M4x_47", "NoScopeKyle", "GhostRider", "NeonWolf"
  ];

  const threads = [
    ["just claimed nitro tysm 🙏", "same, got mine instantly", "no way it's real lol"],
    ["claimed 5k robux ty so much", "it worked for me too", "tysm bro 🙏"],
    ["how long did it take?", "like 2 mins, claimed mine", "tysm it worked"],
    ["legit, just got nitro", "tysm 🙏"],
    ["got the 5k robux, tysm", "bought the new avatar already lol", "nice, enjoy"],
    ["anyone else get theirs?", "yeah just claimed nitro", "tysm works 100%"],
    ["tysm just got 5k", "mine took a sec but got it", "gg"],
    ["wait it actually sends??", "yep claimed mine", "tysm legend"],
    ["thank you so much 🙏🙏", "np, enjoy the nitro", "will do tysm"],
    ["first time i actually got something from these lol", "tysm fr", "congrats"],
    ["claimed nitro on my second try", "tysm for sharing this", "np enjoy"],
    ["my robux came through, tysm", "same, got the 5k", "nice 🙏"],
    ["anyone still waiting?", "mine just landed, tysm", "dw it comes"],
    ["tysm just hit 5k", "gg wp"],
    ["is the nitro the 1 month one?", "yeah got mine, tysm", "sick"],
    ["thank u so much got the nitro 🎉", "tysm 🙏"],
    ["just received 5,000 robux 😭 tysm", "legit ✅", "tysm"],
    ["w mans, claimed mine too", "tysm bro"],
    ["w site fr", "legit", "tysm"],
    ["best site honestly", "claimed nitro, tysm", "gg"],
    ["trust site, vouch", "legittt", "w"],
    ["legit legit legit", "tysm, got mine", "gg wp"],
    ["w site", "best site fr", "tysm bro"],
    ["trust site 100%", "claimed 5k robux tysm", "gg"],
    ["first time claiming and it worked", "legit", "w site"],
    ["tysm just claimed nitro", "best site on here", "gg"],
    ["w mans", "trust site", "claimed mine tysm"],
    ["this site is legit fr", "tysm", "w"],
    ["claimed robux, tysm", "legittt site", "best site"],
    ["gg everyone", "tysm got my nitro", "w site fr"],
    ["trusted site, no scam", "claimed mine in 2 mins", "tysm"],
    ["best site i've used", "legit vouch", "gg"],
    ["w", "tysm for the 5k", "claimed gg"],
    ["is this site legit?", "yeah trust site", "tysm got mine"],
    ["claimed nitro, w site", "best site ever", "gg"],
    ["legittt", "tysm best site", "claimed gg"],
    ["trust site fr", "w site", "tysm"],
    ["got my 5k, tysm", "claimed gg", "best site no cap"],
    ["yo this actually works", "legit, claimed nitro", "tysm"],
    ["w site, vouch", "claimed mine", "gg tysm"],
    ["just claimed, tysm", "gg", "w site"],
    ["claimed mine too, legit", "tysm bro", "gg"]
  ];

  const queue = [];
  const deck = [];
  const rows = [];
  let active = 0;
  let number = 0;
  let last = "";
  let synced = false;
  const tabId = Array.from(crypto.getRandomValues(new Uint8Array(12)), (value) => value.toString(16).padStart(2, "0")).join("");
  let onlineN = 168 + Math.floor(Math.random() * 18);

  function shuffle(list) {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = list[i];
      list[i] = list[j];
      list[j] = swap;
    }
    return list;
  }

  function sample() {
    if (!queue.length) {
      if (!deck.length) {
        deck.push(...shuffle(threads.slice()));
      }
      const names = shuffle(people.slice());
      /* Claim lines: one per thread, plus a second one about half the time. */
      queue.push({ name: names[3], reward: Math.random() < 0.5 ? "Nitro" : "5,000 Robux" });
      if (Math.random() < 0.55) {
        queue.push({ name: names[4], reward: Math.random() < 0.5 ? "Nitro" : "5,000 Robux" });
      }
      const thread = deck.pop();
      thread.forEach((text, index) => {
        queue.push({ name: names[index % 3], text: text });
      });
    }
    rows.push(queue.shift());
    if (rows.length > 75) {
      rows.shift();
    }
  }

  function schedule() {
    setTimeout(() => {
      if (!document.hidden && chat.scrollHeight - chat.clientHeight - chat.scrollTop < 28) {
        sample();
        drawChat();
      }
      schedule();
    }, queue.length ? 700 + Math.random() * 1150 : 1600 + Math.random() * 1900);
  }

  function stateLine() {
    return onlineN + (tr ? " çevrimiçi" : " online");
  }

  function driftOnline() {
    const step = 4 + Math.floor(Math.random() * 9);
    onlineN = Math.max(150, Math.min(210, onlineN + (Math.random() < 0.58 ? step : -step)));
    onlineEl.textContent = stateLine();
    setTimeout(driftOnline, 1700 + Math.random() * 2300);
  }

  function drawChat(reset) {
    const follow = reset || chat.scrollHeight - chat.scrollTop - chat.clientHeight < 28;
    const old = chat.scrollTop;
    onlineEl.textContent = stateLine();
    /* The chat box stays locked for good: nobody can type in it. */
    const ready = online ? synced : false;
    field.disabled = !ready;
    field.placeholder = ready
      ? (tr ? "Mesaj yaz..." : "Type a message...")
      : (online
        ? (tr ? "Bağlanıyor…" : "Connecting…")
        : (tr ? "Sohbet için ödülünü al..." : "Claim any prize to chat..."));
    chat.replaceChildren();

    if (!rows.length) {
      chat.textContent = tr ? "İlk mesajı sen yaz!" : "Start the conversation!";
    }
    for (const item of rows) {
      const line = document.createElement("div");
      const name = document.createElement("u");
      name.textContent = item.name;
      name.style.color = ["#087f78", "#8054b3", "#2f679a", "#a15040", "#28684e"][item.name.charCodeAt(item.name.length - 1) % 5];
      line.append(name);
      if (item.reward) {
        const reward = document.createElement("b");
        reward.textContent = item.reward;
        line.append(tr ? " az önce " : " just claimed ", reward, tr ? " aldı!" : "!");
      } else {
        line.className = "talk";
        line.append(": " + item.text);
      }
      chat.append(line);
    }
    chat.scrollTop = follow ? chat.scrollHeight : old;
  }

  async function sync(text) {
    if (!online) {
      return;
    }
    try {
      const response = await fetch("/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: tabId, text: text || "" }),
        cache: "no-store"
      });
      if (!response.ok) {
        throw new Error("chat HTTP " + response.status);
      }
      const result = await response.json();
      if (text && result.sent) {
        field.value = "";
      }
      active = result.active;
      synced = true;
      const key = JSON.stringify(result);
      if (key !== last) {
        last = key;
        rows.splice(0, rows.length, ...result.rows);
        drawChat(Boolean(text));
      }
    } catch (error) {
      synced = false;
      last = "";
      drawChat();
    }
  }

  function startChat() {
    if (online) {
      document.title = "Christmas • Live Chat";
      sync();
      setInterval(() => sync(), 1500);
    } else {
      for (let i = 0; i < 25; i += 1) {
        sample();
      }
      schedule();
    }
  }

  /* ---------------- snow ---------------- */
  function spawnSnow() {
    const layer = $("#snow");
    for (let i = 0; i < 85; i += 1) {
      const flake = document.createElement("span");
      flake.style.cssText =
        "left:" + (Math.random() * 100) + "%;" +
        "width:" + (1 + Math.random() * 4) + "px;" +
        "animation-duration:" + (8 + Math.random() * 14) + "s;" +
        "animation-delay:-" + (Math.random() * 22) + "s;" +
        "opacity:" + (0.3 + Math.random() * 0.65);
      layer.appendChild(flake);
    }
  }

  /* ---------------- countdown ---------------- */
  const countdownEnd = Date.now() + 185427000;

  function tickClock() {
    const secondsLeft = Math.max(0, Math.ceil((countdownEnd - Date.now()) / 1000));
    const parts = [
      Math.floor(secondsLeft / 86400),
      Math.floor(secondsLeft / 3600) % 24,
      Math.floor(secondsLeft / 60) % 60,
      secondsLeft % 60
    ];
    const units = tr ? ["g", "s", "dk", "sn"] : ["d", "h", "m", "s"];
    $("#clock").textContent = parts
      .map((value, index) => String(value).padStart(2, "0") + units[index])
      .join(" ");
  }

  /* ---------------- render + wire ---------------- */
  function render() {
    const lang = tr ? "tr" : "en";
    document.documentElement.lang = lang;
    $$("[data-en]").forEach((node) => {
      node.textContent = node.dataset[lang];
    });
    buildHelp();
    updatePlaceholder();
    drawChat(true);
  }

  function init() {
    input.addEventListener("input", syncInput);
    input.addEventListener("focus", () => document.body.classList.add("username-input-active"));
    input.addEventListener("blur", () => document.body.classList.remove("username-input-active"));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        nextBtn.click();
      }
    });
    nextBtn.addEventListener("click", goNext);

    cards.forEach((card) => {
      card.addEventListener("click", () => selectReward(card.dataset.reward));
    });

    pf.no.addEventListener("click", backToReward);
    pf.back.addEventListener("click", backToReward);
    pf.yes.addEventListener("click", goQuests);

    $("#quest-refresh").addEventListener("click", () => mountQuests(true));

    spawnSnow();
    startChat();
    render();
    selectReward(flow.reward);
    tickClock();
    setInterval(tickClock, 1000);
    driftOnline();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
