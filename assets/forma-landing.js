/* ==========================================================
   FORMA — LANDING PAGE
   - Hero: images and the last word of the headline change together
   - Product tabs (The Forma Edit, New arrivals)
   - Members: welcome notes, For You row, "Your brands" tab
     (all from the member's own data on this device and account;
     nothing is shown that is not real)
   ========================================================== */

(() => {
  "use strict";

  if (window.FormaLanding) return;
  window.FormaLanding = true;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
    })[char]);

  const asArray = (value) => (Array.isArray(value) ? value : []);
  const safe = (fn, fallback) => {
    try { return fn(); } catch (error) { return fallback; }
  };

  const currency = window.Shopify?.currency?.active || "DKK";
  const locale = document.documentElement.lang || "da";
  let priceFormat;
  try {
    priceFormat = new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
  } catch (error) {
    priceFormat = { format: (value) => `${Math.round(value)} kr.` };
  }
  const formatPrice = (value) =>
    window.Forma?.formatPrice ? window.Forma.formatPrice(value) : value ? priceFormat.format(value) : "";
  const formatNumber = (value) => {
    try { return new Intl.NumberFormat(locale).format(value); } catch (error) { return String(value); }
  };

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }

  /* Wait for the For You engine (loaded deferred by the member sections) */
  function whenEngine(callback, tries = 0) {
    if (window.Forma?.forYou?.build) return callback(window.Forma.forYou);
    if (tries > 60) return undefined;
    setTimeout(() => whenEngine(callback, tries + 1), 100);
    return undefined;
  }

  /* One shared build per page view */
  let editPromise = null;
  const getEdit = (engine) => {
    if (!editPromise) editPromise = engine.build().catch(() => null);
    return editPromise;
  };

  /* ========================================================
     HERO
     ======================================================== */

  function initHero(root) {
    if (root.dataset.flpReady) return;
    root.dataset.flpReady = "1";

    const slides = [...root.querySelectorAll("[data-flp-slide]")];
    const words = [...root.querySelectorAll("[data-flp-word]")];
    const count = Math.max(slides.length, words.length);
    if (count < 2 || reduceMotion) return;

    const interval = Math.max(2500, Number(root.dataset.interval) || 4000);
    let index = 0;
    let timer = null;

    const show = (next) => {
      index = next % count;
      slides.forEach((slide, i) => slide.classList.toggle("is-active", i === index % slides.length));
      words.forEach((word, i) => {
        const active = i === index % words.length;
        word.classList.toggle("is-active", active);
        if (active) word.removeAttribute("aria-hidden");
        else word.setAttribute("aria-hidden", "true");
      });
    };

    const start = () => {
      if (!timer) timer = setInterval(() => show(index + 1), interval);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };

    /* Only run while the hero is on screen and the tab is visible */
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        entries.forEach((entry) => (entry.isIntersecting ? start() : stop()));
      }).observe(root);
    } else {
      start();
    }
    document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

    /* In the theme editor, show the slide that is selected */
    document.addEventListener("shopify:block:select", (event) => {
      const i = slides.findIndex((slide) => slide === event.target || slide.contains(event.target));
      if (i >= 0) {
        stop();
        show(i);
      }
    });
    document.addEventListener("shopify:block:deselect", start);
  }

  /* ========================================================
     TABS
     ======================================================== */

  function selectTab(root, id) {
    root.querySelectorAll("[data-flp-tab]").forEach((tab) => {
      tab.setAttribute("aria-pressed", String(tab.dataset.flpTab === id));
    });
    root.querySelectorAll("[data-flp-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.flpPanel !== id;
    });
  }

  function initTabs(root) {
    if (root.dataset.flpReady) return;
    root.dataset.flpReady = "1";
    root.addEventListener("click", (event) => {
      const tab = event.target.closest("[data-flp-tab]");
      if (tab && root.contains(tab)) selectTab(root, tab.dataset.flpTab);
    });
  }

  /* ========================================================
     MEMBER CARDS (same look as the product cards, with the heart)
     ======================================================== */

  const saveButton = (product) => {
    const saved = Boolean(safe(() => window.Forma.savedProducts.isSaved(product.id), false));
    return `
      <button class="forma-save-button forma-save-button--card flp-pcard__save" type="button" data-forma-save
        data-product-id="${escapeHTML(product.id)}" data-product-handle="${escapeHTML(product.handle)}"
        data-product-title="${escapeHTML(product.title)}" data-product-brand="${escapeHTML(product.vendor)}"
        aria-pressed="${saved}" aria-label="${saved ? "Remove from Your Forma" : "Save to Your Forma"}">
        <span class="forma-save-button__icon">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-4.35-9.5-8C.5 9.5 2.4 5 6.8 5c2.1 0 3.5 1.2 5.2 3 1.7-1.8 3.1-3 5.2-3C21.6 5 23.5 9.5 21.5 13 19 16.65 12 21 12 21z"/></svg>
        </span>
      </button>`;
  };

  function card(product, badge) {
    const url = `/products/${encodeURIComponent(product.handle)}`;
    const reduced = product.compareAt > product.price;
    const reason = product.forYou?.reason || "";
    return `
      <article class="flp-pcard">
        <a class="flp-pcard__media" href="${url}">
          ${product.image ? `<img src="${sizedImage(product.image, 700)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
          ${badge ? `<span class="flp-pcard__badge">${escapeHTML(badge)}</span>` : ""}
        </a>
        ${saveButton(product)}
        <div class="flp-pcard__body">
          <p class="flp-pcard__brand">${escapeHTML(product.vendor)}</p>
          <h3 class="flp-pcard__title"><a href="${url}">${escapeHTML(product.title)}</a></h3>
          <p class="flp-pcard__price">${reduced ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}</p>
          ${reason ? `<p class="flp-pcard__reason">${escapeHTML(reason)}</p>` : ""}
        </div>
      </article>`;
  }

  /* ========================================================
     FOR YOU ROW
     ======================================================== */

  function initForYou(root) {
    if (root.dataset.flpReady) return;
    root.dataset.flpReady = "1";
    const grid = root.querySelector("[data-flp-for-you-grid]");
    const limit = Number(root.dataset.limit) || 4;

    whenEngine(async (engine) => {
      const edit = await getEdit(engine);
      if (!edit) return;
      const seen = new Set();
      const picks = [...asArray(edit.rails?.todaysEdit), ...asArray(edit.rails?.more)]
        .filter((product) => product?.handle && !seen.has(product.handle) && seen.add(product.handle))
        .slice(0, limit);
      if (picks.length < Math.min(3, limit)) return;
      grid.innerHTML = picks.map((product) => card(product)).join("");
      root.hidden = false;
    });
  }

  /* ========================================================
     "YOUR BRANDS" TAB
     ======================================================== */

  function initFollowed(panel) {
    if (panel.dataset.flpReady) return;
    panel.dataset.flpReady = "1";
    const root = panel.closest("[data-flp-tabs]");
    const tab = root?.querySelector('[data-flp-tab="followed"]');
    const grid = panel.querySelector("[data-flp-followed-grid]");
    const limit = Number(panel.dataset.limit) || 4;

    const followed = asArray(safe(() => window.Forma.followedBrands.getAll(), []));
    if (!followed.length || !tab) return;

    whenEngine(async (engine) => {
      const edit = await getEdit(engine);
      const products = asArray(edit?.rails?.newFromFollowed).slice(0, limit);
      if (!products.length) return;
      grid.innerHTML = products.map((product) => card({ ...product, forYou: null }, product.forYou?.isFresh ? "New" : "")).join("");
      const count = tab.querySelector("[data-flp-followed-count]");
      if (count) count.textContent = String(products.length);
      tab.hidden = false;
      selectTab(root, "followed");
    });
  }

  /* ========================================================
     WELCOME NOTES
     ======================================================== */

  const TIERS = [
    { id: "member", name: "Member", points: 0 },
    { id: "plus", name: "Plus", points: 1000 },
    { id: "prive", name: "Privé", points: 3000 }
  ];

  function passport(root) {
    const state = safe(() => window.Forma.passportSync?.state?.(), null);
    if (state && Number.isFinite(Number(state.points))) {
      const name = String(state.tier?.name || "").replace(/^Forma /, "");
      const next = state.next ? { name: String(state.next.name || "").replace(/^Forma /, ""), points: Number(state.next.points) } : null;
      return { points: Number(state.points), name: name || "Member", next };
    }
    const raw = String(root.dataset.points ?? "").trim();
    const points = Number(raw);
    if (!raw || !Number.isFinite(points)) return null;
    const index = Math.max(0, TIERS.findIndex((tier) => tier.id === (root.dataset.tier || "member")));
    return { points, name: TIERS[index].name, next: TIERS[index + 1] || null };
  }

  function initWelcome(root) {
    if (root.dataset.flpReady) return;
    root.dataset.flpReady = "1";

    const passLine = root.querySelector("[data-flp-passport-line]");
    const pass = passport(root);
    if (pass && passLine) {
      const toNext = pass.next ? Math.max(0, pass.next.points - pass.points) : 0;
      passLine.innerHTML = `${escapeHTML(pass.name)} · ${formatNumber(pass.points)} points${
        pass.next ? ` <span class="flp-welcome__muted">· ${formatNumber(toNext)} to ${escapeHTML(pass.next.name)}</span>` : ""
      }`;
    }

    const line = root.querySelector("[data-flp-desires-line]");
    const thumb = root.querySelector("[data-flp-desires-thumb]");
    const saved = asArray(safe(() => window.Forma.savedProducts.getAll(), []));
    if (!line || !saved.length) return;
    line.textContent = `${saved.length} ${saved.length === 1 ? "piece" : "pieces"} saved`;

    whenEngine(async (engine) => {
      const products = await engine.resolve(saved.slice(0, 40)).catch(() => []);
      const reduced = products.find((product) => !product.missing && product.available !== false && product.compareAt > product.price);
      if (!reduced) return;
      line.innerHTML = `${escapeHTML(reduced.vendor)} ${escapeHTML(reduced.title)} is now <span class="flp-welcome__price">${formatPrice(reduced.price)}</span> <s>${formatPrice(reduced.compareAt)}</s>`;
      root.querySelector("[data-flp-desires] .fdx-label").textContent = "Reduced in My Desires";
      if (thumb && reduced.image) {
        thumb.innerHTML = `<img src="${sizedImage(reduced.image, 160)}" alt="" loading="lazy">`;
        thumb.hidden = false;
      }
    });
  }

  /* ========================================================
     START
     ======================================================== */

  function init(scope = document) {
    scope.querySelectorAll("[data-flp-hero]").forEach(initHero);
    scope.querySelectorAll("[data-flp-tabs]").forEach(initTabs);
    scope.querySelectorAll("[data-flp-for-you]").forEach(initForYou);
    scope.querySelectorAll("[data-flp-followed]").forEach(initFollowed);
    scope.querySelectorAll("[data-flp-welcome]").forEach(initWelcome);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init());
  } else {
    init();
  }
  document.addEventListener("shopify:section:load", (event) => init(event.target));
})();
