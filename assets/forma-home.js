/* ==========================================================
   FORMA — YOUR FORMA (overview)
   The member's personal front page: four boxes, each a door
   to one chapter, filled with what is theirs right now.

     For You       today's top pick, and how many picks are new
     My Desires    the latest saved pieces and what changed
     Collections   the latest collection and gifts to buy
     Passport      the member card: name, level, points, number
   Then two quiet rows: Activity and Membership.

   Built on the For You engine (assets/forma-for-you-engine.js).
   The weekly Style Edition lives on For You
   (assets/forma-style-edition.js).
   ========================================================== */

(function () {
  "use strict";

  const root = document.querySelector("[data-forma-home]");
  if (!root) return;

  const Forma = (window.Forma = window.Forma || {});
  const MEMORY_KEY = "forma_home_memory_v1";
  /* A new "visit" starts after this long away, so news stays put while browsing */
  const SESSION_GAP = 3 * 60 * 60 * 1000;

  /* ========================================================
     HELPERS
     ======================================================== */

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const asArray = (value) => (Array.isArray(value) ? value : []);
  const safe = (fn, fallback) => {
    try {
      const value = fn();
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };

  const readJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch (error) {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* storage full: the page still works, it just forgets */
    }
  };

  const formatNumber = (value) => new Intl.NumberFormat("en-GB").format(Math.round(value));

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }

  const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  const countWord = (n) => words[n] || formatNumber(n);

  const image = (src, width, alt = "") =>
    src ? `<img class="fho-img" src="${escapeHTML(sizedImage(src, width))}" alt="${escapeHTML(alt)}" loading="lazy">` : "";

  /* ========================================================
     MEMBER
     ======================================================== */

  function member() {
    const profile = safe(() => Forma.profile?.get?.(), {}) || {};
    const identity = profile.identity || {};
    return {
      firstName: String(identity.firstName || root.dataset.firstName || "").trim(),
      saved: asArray(safe(() => Forma.savedProducts?.getAll?.(), [])),
      collections: asArray(safe(() => Forma.wishlists?.getAll?.(), []))
    };
  }

  /* Points and level from the customer account (see forma-passport-sync.js) */
  const TIERS = [
    { id: "member", name: "Forma Member", points: 0 },
    { id: "plus", name: "Forma Plus", points: 1000 },
    { id: "prive", name: "Forma Privé", points: 3000 }
  ];

  function passport() {
    const state = safe(() => Forma.passportSync?.state?.(), null);
    if (state && Number.isFinite(Number(state.points))) return state;

    const raw = String(root.dataset.points ?? "").trim();
    const points = Number(raw);
    if (!raw || !Number.isFinite(points)) return null;

    const tierId = root.dataset.tier || "member";
    const index = Math.max(0, TIERS.findIndex((tier) => tier.id === tierId));
    return { points, tier: TIERS[index], next: TIERS[index + 1] || null, tiers: TIERS };
  }

  function memberNumber(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    return digits ? `FMA ${digits.replace(/(\d{4})(?=\d)/g, "$1 ")}` : "";
  }

  /* ========================================================
     MEMORY: what things looked like at the last visit
     ======================================================== */

  function loadMemory() {
    const memory = readJSON(MEMORY_KEY, {});
    if (memory.latest && Date.now() - (memory.lastSeen || 0) > SESSION_GAP) {
      memory.baseline = memory.latest;
    }
    return memory;
  }

  function saveMemory(memory, snapshot) {
    memory.latest = snapshot;
    memory.lastSeen = Date.now();
    writeJSON(MEMORY_KEY, memory);
  }

  /* ========================================================
     GREETING: the page title follows the time of day
     ======================================================== */

  function renderGreeting(person) {
    const title = document.querySelector("[data-yf-frame] .yff-title__text");
    if (!title) return;
    const hour = new Date().getHours();
    const part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    title.textContent = `${part}${person.firstName ? `, ${person.firstName}` : ""}.`;
  }

  /* ========================================================
     THE BOXES
     ======================================================== */

  let edit = null;
  let desires = [];
  let memory = {};
  let gifts = null;

  const fill = (key, html) => {
    const node = root.querySelector(`[data-fho="${key}"]`);
    if (node) node.innerHTML = html;
  };

  /* For You: today's top pick carries the box */
  function renderForYou() {
    const picks = asArray(edit?.rails?.todaysEdit);
    const top = picks[0];
    const line = !edit
      ? "Your edit is<br>on its way"
      : picks.length
        ? `${countWord(picks.length)} new ${picks.length === 1 ? "pick" : "picks"}<br>for you today`
        : "Your edit,<br>chosen for you";
    fill(
      "for-you",
      `
      <span class="fho-media fho-media--hero">${top ? image(top.image, 1000, top.title) : ""}</span>
      <span class="fho-foot">
        <span class="fho-big">${line}</span>
        <span class="fho-go"><span class="fho-go__text">See your edit</span> <span aria-hidden="true">→</span></span>
      </span>`
    );
  }

  /* My Desires: the latest two pieces, and the one thing worth knowing */
  function desiresLine(live) {
    const before = memory.baseline?.desires || {};
    const dropped = live.filter((product) => before[product.handle] && product.price && product.price < before[product.handle].price);
    if (dropped.length) return `${countWord(dropped.length)} dropped in price`;
    const back = live.filter((product) => product.available !== false && before[product.handle]?.available === false);
    if (back.length) return `${countWord(back.length)} back in stock`;
    const reduced = live.filter((product) => product.compareAt > product.price).length;
    if (reduced) return `${countWord(reduced)} ${reduced === 1 ? "is" : "are"} reduced`;
    const soldOut = live.filter((product) => product.available === false).length;
    if (soldOut) return `${countWord(soldOut)} sold out`;
    return "Live prices, all in one place";
  }

  function renderDesires(person) {
    const live = desires.filter((product) => !product.missing);
    const shown = live.filter((product) => product.image).slice(0, 2);
    const count = person.saved.length;

    if (!count) {
      fill(
        "desires",
        `
        <span class="fho-thumbs fho-thumbs--empty" aria-hidden="true"><span>♡</span></span>
        <span class="fho-text"><span class="fho-name">Nothing saved yet</span><span class="fho-line">Tap ♡ on what you love</span></span>`
      );
      return;
    }

    fill(
      "desires",
      `
      <span class="fho-thumbs">${[0, 1]
        .map((index) => `<span class="fho-thumb">${shown[index] ? image(shown[index].image, 400) : ""}</span>`)
        .join("")}</span>
      <span class="fho-text"><span class="fho-name">${formatNumber(count)} saved</span><span class="fho-line">${escapeHTML(desiresLine(live))}</span></span>`
    );
  }

  /* Collections: the latest one, and the gifts the member promised */
  const updated = (collection) => Date.parse(collection?.updatedAt || collection?.createdAt) || 0;

  function coverOf(collection) {
    if (collection.coverImage) return collection.coverImage;
    const first = asArray(collection.products).find((product) => product?.image || product?.featuredImage);
    return first ? first.image || first.featuredImage : "";
  }

  function renderCollections(person) {
    const list = person.collections.slice().sort((a, b) => updated(b) - updated(a));
    const latest = list[0];
    const giftLine = gifts ? `${countWord(gifts)} ${gifts === 1 ? "gift" : "gifts"} to buy` : "";

    if (!latest) {
      fill(
        "collections",
        `
        <span class="fho-media fho-media--empty" aria-hidden="true"><span>+</span></span>
        <span class="fho-text"><span class="fho-name">Your first collection</span><span class="fho-line">${escapeHTML(giftLine || "A trip, a season, a wish list")}</span></span>`
      );
      return;
    }

    const more = list.length - 1;
    const pieces = asArray(latest.products).length;
    const line =
      [more ? `+${formatNumber(more)} more` : "", giftLine].filter(Boolean).join(" · ") ||
      `${formatNumber(pieces)} ${pieces === 1 ? "piece" : "pieces"}`;
    fill(
      "collections",
      `
      <span class="fho-media">${image(coverOf(latest), 600)}</span>
      <span class="fho-text"><span class="fho-name">${escapeHTML(latest.title || "Your collection")}</span><span class="fho-line">${escapeHTML(line)}</span></span>`
    );
  }

  /* Passport: the member card */
  function renderPassport(person) {
    const pass = passport();
    const number = memberNumber(root.dataset.number);
    const name = person.firstName || "Your Passport";
    const level = pass?.tier?.name ? String(pass.tier.name).replace(/^Forma /, "") : "Member";

    let progress = `<span class="fho-card__line">Open your Passport to see your points</span>`;
    if (pass && pass.next) {
      const from = Number(pass.tier?.points) || 0;
      const span = Math.max(1, Number(pass.next.points) - from);
      const share = Math.max(2, Math.min(100, ((Number(pass.points) - from) / span) * 100));
      progress = `
        <span class="fho-bar" aria-hidden="true"><span style="width:${share.toFixed(1)}%"></span></span>
        <span class="fho-card__line">${formatNumber(Math.max(0, pass.next.points - pass.points))} points to ${escapeHTML(pass.next.name)}</span>`;
    } else if (pass) {
      progress = `
        <span class="fho-bar" aria-hidden="true"><span style="width:100%"></span></span>
        <span class="fho-card__line">The highest level of Forma</span>`;
    }

    fill(
      "passport",
      `
      <span class="fho-card__ring" aria-hidden="true"></span>
      <span class="fho-card__top"><span class="fho-label fho-label--gold">Passport</span><span class="fho-card__mark" aria-hidden="true">FORMA</span></span>
      <span class="fho-card__body">
        <span class="fho-card__name">${escapeHTML(name)}</span>
        <span class="fho-card__meta"><span>${escapeHTML(level)}${pass ? ` · ${formatNumber(pass.points)} points` : ""}</span>${number ? `<span>${escapeHTML(number)}</span>` : ""}</span>
        ${progress}
      </span>`
    );
  }

  /* Activity: how much happened this week */
  function renderRows() {
    const node = root.querySelector("[data-fho-activity]");
    if (!node) return;
    const today = new Date();
    const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7)).getTime();
    const count = asArray(safe(() => Forma.activity?.get?.(), [])).filter((entry) => (Date.parse(entry?.createdAt) || 0) >= monday).length;
    node.textContent = count ? `${formatNumber(count)} this week` : "Your timeline";
  }

  function renderAll(person = member()) {
    renderGreeting(person);
    renderForYou();
    renderDesires(person);
    renderCollections(person);
    renderPassport(person);
    renderRows();
  }

  /* ========================================================
     LOAD
     ======================================================== */

  async function loadGifts() {
    try {
      const response = await fetch("/apps/forma/promises", { headers: { Accept: "application/json" } });
      if (!response.ok) return null;
      const body = await response.json();
      return asArray(body.lists)
        .flatMap((list) => asArray(list?.items))
        .filter((item) => item && item.status !== "bought").length;
    } catch (error) {
      return null;
    }
  }

  async function load() {
    const person = member();
    const engine = Forma.forYou;
    memory = loadMemory();

    if (!engine) {
      renderAll(person);
      root.classList.remove("is-loading");
      return;
    }

    const saved = person.saved.slice().reverse();
    const [built, resolved] = await Promise.all([
      engine.build().catch(() => null),
      saved.length ? engine.resolve(saved).catch(() => []) : Promise.resolve([])
    ]);
    edit = built;
    desires = asArray(resolved);

    renderAll(person);
    root.classList.remove("is-loading");

    /* Remember how things look now, for the next visit */
    const pass = passport();
    saveMemory(memory, {
      at: Date.now(),
      tier: pass?.tier?.id || null,
      desires: Object.fromEntries(
        desires
          .filter((product) => !product.missing)
          .map((product) => [product.handle, { price: product.price, available: product.available !== false }])
      )
    });
  }

  let timer = null;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch(() => renderAll()), 250);
  };

  document.addEventListener("forma:saved-products-updated", later);
  document.addEventListener("forma:followed-brands-updated", later);
  document.addEventListener("forma:profile-updated", () => renderAll());
  document.addEventListener("forma:passport-updated", () => renderAll());
  window.addEventListener("forma:wishlists-updated", () => renderAll());

  renderAll();
  loadGifts().then((count) => {
    gifts = count;
    renderCollections(member());
  });
  load().catch((error) => {
    console.warn("[Forma Home] Could not load", error);
    root.classList.remove("is-loading");
    renderAll();
  });
})();
