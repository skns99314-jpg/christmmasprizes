/* AdBlueMedia offer feed client.
 * feed.php returns JSON with Access-Control-Allow-Origin: *, so a plain fetch works
 * straight from the page. Offers are cached per (s1, s2) and in-flight requests are
 * shared, so a prefetch fired on reward selection is reused when the quest wall opens.
 */
(function () {
  "use strict";

  const CFG = {
    userId: 780011,
    apiKey: "fdddf31f8614d85007956a8a91c6c333",
    endpoint: "https://d3r33tlb373kwk.cloudfront.net/public/offers/feed.php",
    ttl: 5 * 60 * 1000,
    limit: 10
  };

  const cache = new Map();     // "s1|s2" -> { at, offers }
  const inflight = new Map();  // "s1|s2" -> Promise<offers[]>
  const seen = new Set(loadSeen());

  /* ---------------- impression log ---------------- */
  function loadSeen() {
    try {
      return JSON.parse(sessionStorage.getItem("abm_seen") || "[]");
    } catch (error) {
      return [];
    }
  }

  function saveSeen() {
    try {
      sessionStorage.setItem("abm_seen", JSON.stringify(Array.from(seen)));
    } catch (error) {
      // Storage can be disabled (private mode); impressions still fire per page view.
    }
  }

  /* ---------------- request ---------------- */
  function buildUrl(s1, s2) {
    const url = new URL(CFG.endpoint);
    url.searchParams.set("user_id", String(CFG.userId));
    url.searchParams.set("api_key", CFG.apiKey);
    url.searchParams.set("s1", s1 || "");
    url.searchParams.set("s2", s2 || "");
    return url.toString();
  }

  function cacheKey(s1, s2) {
    return (s1 || "") + "|" + (s2 || "");
  }

  function normalizeOffers(payload) {
    let list = [];
    if (Array.isArray(payload)) {
      list = payload;
    } else if (payload && Array.isArray(payload.offers)) {
      list = payload.offers;
    } else if (payload && Array.isArray(payload.data)) {
      list = payload.data;
    }
    return list
      .filter((offer) => offer && offer.url && (offer.anchor || offer.name || offer.conversion))
      .slice(0, CFG.limit);
  }

  async function requestOffers(s1, s2) {
    const response = await fetch(buildUrl(s1, s2), {
      cache: "no-store",
      credentials: "omit"
    });
    if (!response.ok) {
      throw new Error("feed HTTP " + response.status);
    }
    const payload = await response.json();
    return normalizeOffers(payload);
  }

  function fetchOffers(s1, s2, force) {
    const key = cacheKey(s1, s2);
    const hit = cache.get(key);
    if (!force && hit && Date.now() - hit.at < CFG.ttl) {
      return Promise.resolve(hit.offers);
    }
    if (!force && inflight.has(key)) {
      return inflight.get(key);
    }
    const request = requestOffers(s1, s2)
      .then((offers) => {
        cache.set(key, { at: Date.now(), offers });
        return offers;
      })
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, request);
    return request;
  }

  function prefetch(s1, s2) {
    return fetchOffers(s1, s2, false).catch(() => []);
  }

  /* ---------------- rendering ---------------- */
  function decodeEntities(value) {
    if (!value) {
      return "";
    }
    const area = document.createElement("textarea");
    area.innerHTML = value;
    return area.value.replace(/\s+/g, " ").trim();
  }

  function sendImpression(offer) {
    const key = offer.id || offer.impression_url;
    if (!offer.impression_url || seen.has(key)) {
      return;
    }
    seen.add(key);
    saveSeen();
    const pixel = new Image(1, 1);
    pixel.referrerPolicy = "no-referrer-when-downgrade";
    pixel.src = offer.impression_url;
  }

  function questButton(offer) {
    const link = document.createElement("a");
    link.className = "quest-btn";
    link.href = offer.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer sponsored";
    link.textContent = decodeEntities(offer.anchor || offer.name || offer.conversion);
    link.addEventListener("click", () => sendImpression(offer));
    return link;
  }

  function skeleton() {
    const bar = document.createElement("div");
    bar.className = "quest-skeleton";
    return bar;
  }

  function showMessage(container, text) {
    const note = document.createElement("p");
    note.className = "quest-empty";
    note.textContent = text;
    container.replaceChildren(note);
  }

  async function mount(container, options) {
    const opts = options || {};
    container.replaceChildren(skeleton(), skeleton(), skeleton());

    let offers;
    try {
      offers = await fetchOffers(opts.s1, opts.s2, opts.force);
    } catch (error) {
      console.warn("[AdBlueMedia] feed failed:", error && error.message);
      showMessage(container, "Quests could not be loaded right now. Tap the refresh button to try again.");
      return [];
    }

    if (!offers.length) {
      showMessage(container, "No quests are available right now. Tap the refresh button to try again.");
      return [];
    }

    container.replaceChildren();
    offers.forEach((offer) => {
      container.appendChild(questButton(offer));
      sendImpression(offer);
    });
    return offers;
  }

  window.AdBlueMedia = {
    config: CFG,
    buildUrl: buildUrl,
    prefetch: prefetch,
    fetchOffers: fetchOffers,
    mount: mount
  };
})();
