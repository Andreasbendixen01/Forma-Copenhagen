/* ==========================================================
   FORMA — FOR YOU PAGE
   Renders the personal edit from window.Forma.forYou
   ========================================================== */

(() => {
  "use strict";

  const root = document.querySelector("[data-forma-for-you]");
  if (!root || !window.Forma?.forYou) return;

  const Forma = window.Forma;
  const PAGE_SIZE = 12;

  let edit = null;
  let moreShown = PAGE_SIZE;
  let ignoreSignalsUntil = 0;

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

  const currency = window.Shopify?.currency?.active || "DKK";
  const locale = document.documentElement.lang || "da";
  let priceFormat;
  try {
    priceFormat = new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
  } catch (error) {
    priceFormat = { format: (value) => `${Math.round(value)} kr.` };
  }
  const formatPrice = (value) => (value ? priceFormat.format(value) : "");

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }

  const isSaved = (product) => {
    try {
      return Boolean(Forma.savedProducts?.isSaved?.(product.id));
    } catch (error) {
      return false;
    }
  };

  function find(handle) {
    if (!edit) return null;
    const { todaysEdit, because, newFromFollowed, discoverAgain, newBrands, more } = edit.rails;
    return [
      ...todaysEdit,
      ...(because ? [because.anchor, ...because.products] : []),
      ...newFromFollowed,
      ...discoverAgain,
      ...newBrands,
      ...more
    ].find((product) => product.handle === handle);
  }

  const HEART = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true"><path d="M12 20.3s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.5 2.6c0 5.5-7.5 10.1-7.5 10.1Z" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  const CLOSE = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

  /* ========================================================
     CARDS
     ======================================================== */

  function card(product, { rail, size = "md", index = 0, showMatch = true } = {}) {
    const info = product.forYou || {};
    const saved = isSaved(product);
    const width = size === "lg" ? 1000 : 600;
    const onSale = product.compareAt > product.price;

    const badges = [
      info.isNewSinceVisit ? "New since your visit" : info.isFresh ? "New" : "",
      onSale ? "Reduced" : ""
    ].filter(Boolean);

    return `
      <article class="fy-card fy-card--${size}" data-fy-card="${escapeHTML(product.handle)}" style="--fy-index:${index}">
        <a class="fy-card__media${product.image2 ? " fy-card__media--swap" : ""}" href="/products/${encodeURIComponent(product.handle)}" data-fy-link data-fy-rail="${escapeHTML(rail)}">
          ${product.image ? `<img class="fy-card__img" src="${sizedImage(product.image, width)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
          ${product.image2 ? `<img class="fy-card__img fy-card__img--hover" src="${sizedImage(product.image2, width)}" alt="" loading="lazy" aria-hidden="true">` : ""}
          ${badges.length ? `<span class="fy-card__badges">${badges.map((badge) => `<span>${escapeHTML(badge)}</span>`).join("")}</span>` : ""}
        </a>

        <button class="fy-card__save${saved ? " is-saved" : ""}" type="button" data-fy-save aria-pressed="${saved}" aria-label="${saved ? "Remove from saved" : "Save to Your Forma"}">${HEART}</button>
        ${rail !== "discover-again" ? `<button class="fy-card__dismiss" type="button" data-fy-dismiss aria-label="Not for me">${CLOSE}</button>` : ""}

        <div class="fy-card__body">
          <div class="fy-card__top">
            <p class="fy-card__brand">${escapeHTML(product.vendor)}</p>
            ${showMatch && info.match ? `<p class="fy-card__match" title="How well this matches your Forma profile">${info.match}%</p>` : ""}
          </div>
          <h3 class="fy-card__title"><a href="/products/${encodeURIComponent(product.handle)}" data-fy-link data-fy-rail="${escapeHTML(rail)}">${escapeHTML(product.title)}</a></h3>
          <p class="fy-card__price">
            ${onSale ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}
          </p>
          ${info.reason ? `<p class="fy-card__reason">${escapeHTML(info.reason)}</p>` : ""}
        </div>
      </article>`;
  }

  function rail({ id, eyebrow, title, description, products, link }) {
    if (!products?.length) return "";
    return `
      <section class="fy-rail" data-fy-rail-section="${id}">
        <header class="fy-section-head">
          <div>
            <p class="fy-eyebrow">${eyebrow}</p>
            <h2 class="fy-section-title">${title}</h2>
            ${description ? `<p class="fy-section-text">${description}</p>` : ""}
          </div>
          <div class="fy-rail__controls">
            ${link ? `<a class="fy-link" href="${link.href}">${link.label}<span aria-hidden="true">→</span></a>` : ""}
            <button class="fy-arrow" type="button" data-fy-scroll="-1" aria-label="Previous">←</button>
            <button class="fy-arrow" type="button" data-fy-scroll="1" aria-label="Next">→</button>
          </div>
        </header>
        <div class="fy-rail__track" data-fy-track>
          ${products.map((product, index) => card(product, { rail: id, index })).join("")}
        </div>
      </section>`;
  }

  /* ========================================================
     SECTIONS
     ======================================================== */

  function renderTaste(taste) {
    const target = root.querySelector("[data-fy-taste]");
    if (!target) return;

    if (taste.isNew) {
      target.innerHTML = `
        <p class="fy-eyebrow">Your taste profile</p>
        <p class="fy-taste__empty">Your edit learns from what you save, follow and explore. The more you use Forma, the more personal it becomes.</p>
        <div class="fy-taste__meter" aria-hidden="true"><span style="width:4%"></span></div>
        <a class="fy-link" href="/pages/brands">Start by following brands<span aria-hidden="true">→</span></a>`;
      return;
    }

    const range = taste.priceRange
      ? taste.priceRange[0] === taste.priceRange[1]
        ? formatPrice(taste.priceRange[0])
        : `${formatPrice(taste.priceRange[0])} – ${formatPrice(taste.priceRange[1])}`
      : "";

    const rows = [
      taste.brands.length && ["Brands", taste.brands.join(", ")],
      taste.types.length && ["Categories", taste.types.join(", ")],
      range && ["Price range", range]
    ].filter(Boolean);

    const signals = [
      taste.signals.saved && `${taste.signals.saved} saved`,
      taste.signals.collections && `${taste.signals.collections} in collections`,
      taste.signals.followed && `${taste.signals.followed} brands followed`,
      taste.signals.viewed && `${taste.signals.viewed} viewed`
    ].filter(Boolean);

    target.innerHTML = `
      <div class="fy-taste__head">
        <p class="fy-eyebrow">Your taste profile</p>
        <p class="fy-taste__strength">${taste.strength}%</p>
      </div>
      <div class="fy-taste__meter" aria-hidden="true"><span style="width:${Math.max(taste.strength, 4)}%"></span></div>
      <dl class="fy-taste__rows">
        ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}
      </dl>
      <p class="fy-taste__signals">Built from ${signals.join(" · ")}</p>`;
  }

  function renderTodaysEdit(products) {
    const target = root.querySelector("[data-fy-today]");
    if (!target) return;
    if (!products.length) {
      target.hidden = true;
      return;
    }

    const [featured, ...rest] = products;
    const date = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

    target.hidden = false;
    target.innerHTML = `
      <header class="fy-section-head">
        <div>
          <p class="fy-eyebrow">${escapeHTML(date)}</p>
          <h2 class="fy-section-title">Today’s Edit</h2>
          <p class="fy-section-text">Five pieces chosen for you today. A new edit every morning.</p>
        </div>
        <button class="fy-link fy-link--button" type="button" data-fy-refresh>Refresh my edit<span aria-hidden="true">↻</span></button>
      </header>
      <div class="fy-today__grid">
        ${card(featured, { rail: "todays-edit", size: "lg" })}
        <div class="fy-today__rest">
          ${rest.map((product, index) => card(product, { rail: "todays-edit", index: index + 1 })).join("")}
        </div>
      </div>`;
  }

  function renderRails(rails, taste) {
    const target = root.querySelector("[data-fy-rails]");
    if (!target) return;

    const parts = [];

    if (rails.because) {
      const { anchor, verb, products } = rails.because;
      parts.push(rail({
        id: "because",
        eyebrow: `Because you ${verb}`,
        title: escapeHTML(anchor.title),
        description: "Pieces that share its shape, details and price.",
        products
      }));
    }

    parts.push(rail({
      id: "new-from-followed",
      eyebrow: "Your brands",
      title: "New from brands you follow",
      description: "The latest arrivals from the brands you follow, newest first.",
      products: rails.newFromFollowed,
      link: { href: "/pages/brands", label: "Follow more brands" }
    }));

    parts.push(rail({
      id: "discover-again",
      eyebrow: "Worth another look",
      title: "Discover again",
      description: "Pieces you keep coming back to, but have not saved yet.",
      products: rails.discoverAgain
    }));

    parts.push(rail({
      id: "new-brands",
      eyebrow: taste.isNew ? "Brands on Forma" : "Expand your Forma",
      title: taste.isNew ? "Brands to discover" : "New brands for you",
      description: taste.isNew
        ? "A first look at the brands on Forma."
        : "Brands you have not met yet, chosen from what you already like.",
      products: rails.newBrands,
      link: { href: "/pages/brands", label: "All brands" }
    }));

    target.innerHTML = parts.join("");
  }

  function renderMore(products) {
    const target = root.querySelector("[data-fy-more]");
    if (!target) return;
    if (!products.length) {
      target.hidden = true;
      return;
    }

    const visible = products.slice(0, moreShown);
    target.hidden = false;
    target.innerHTML = `
      <header class="fy-section-head">
        <div>
          <p class="fy-eyebrow">Your full edit</p>
          <h2 class="fy-section-title">More for you</h2>
          <p class="fy-section-text">Everything on Forma, ranked by how well it matches you.</p>
        </div>
        <p class="fy-count">${products.length} pieces</p>
      </header>
      <div class="fy-grid">
        ${visible.map((product, index) => card(product, { rail: "more", index: index % PAGE_SIZE })).join("")}
      </div>
      ${moreShown < products.length ? `<div class="fy-more__actions"><button class="fy-button" type="button" data-fy-load-more>Show more <span>${Math.min(PAGE_SIZE, products.length - moreShown)} of ${products.length - moreShown}</span></button></div>` : ""}`;
  }

  function render() {
    root.classList.remove("is-loading");
    root.querySelector("[data-fy-skeleton]")?.remove();

    const { taste, rails } = edit;
    renderTaste(taste);
    renderTodaysEdit(rails.todaysEdit);
    renderRails(rails, taste);
    renderMore(rails.more);
    updateArrows();

    const empty = root.querySelector("[data-fy-empty]");
    if (empty) {
      empty.hidden = Boolean(rails.todaysEdit.length || rails.more.length);
    }
  }

  async function load({ force = false } = {}) {
    try {
      edit = await Forma.forYou.build({ force });
      moreShown = PAGE_SIZE;
      render();
    } catch (error) {
      console.error("[Forma For You] Could not build the edit.", error);
      root.classList.remove("is-loading");
      root.querySelector("[data-fy-skeleton]")?.remove();
      const empty = root.querySelector("[data-fy-empty]");
      if (empty) empty.hidden = false;
    }
  }

  /* ========================================================
     INTERACTIONS
     ======================================================== */

  function updateArrows() {
    root.querySelectorAll("[data-fy-rail-section]").forEach((section) => {
      const track = section.querySelector("[data-fy-track]");
      const [previous, next] = section.querySelectorAll("[data-fy-scroll]");
      if (!track || !previous || !next) return;
      const overflow = track.scrollWidth > track.clientWidth + 4;
      previous.hidden = next.hidden = !overflow;
      previous.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
    });
  }

  function toggleSave(button) {
    const product = find(button.closest("[data-fy-card]")?.dataset.fyCard);
    if (!product || !Forma.savedProducts?.toggle) return;

    ignoreSignalsUntil = Date.now() + 1500;
    const saved = Forma.savedProducts.toggle(product.id, product.handle);

    root.querySelectorAll(`[data-fy-card="${CSS.escape(product.handle)}"] [data-fy-save]`).forEach((node) => {
      node.classList.toggle("is-saved", saved);
      node.setAttribute("aria-pressed", String(saved));
      node.setAttribute("aria-label", saved ? "Remove from saved" : "Save to Your Forma");
    });

    if (saved) {
      Forma.activity?.add?.("product_saved", {
        entityType: "product",
        entityId: product.id,
        handle: product.handle,
        source: "for-you",
        metadata: { title: product.title, brand: product.vendor }
      });
    }

    Forma.toast?.[saved ? "success" : "info"]?.(saved ? "Saved to Your Forma" : "Removed from Your Forma");
  }

  function dismissCard(button) {
    const cardNode = button.closest("[data-fy-card]");
    const product = find(cardNode?.dataset.fyCard);
    if (!product) return;

    Forma.forYou.dismiss(product);

    const height = cardNode.offsetHeight;
    cardNode.classList.add("is-dismissed");
    cardNode.style.minHeight = `${height}px`;
    cardNode.innerHTML = `
      <div class="fy-card__dismissed">
        <p>Got it. We will show you less like this.</p>
        <button class="fy-link fy-link--button" type="button" data-fy-undo="${escapeHTML(product.handle)}">Undo</button>
      </div>`;
  }

  function undoDismiss(button) {
    const product = find(button.dataset.fyUndo);
    if (!product) return;
    Forma.forYou.undoDismiss(product);

    const cardNode = button.closest("[data-fy-card]");
    const rail = cardNode.closest("[data-fy-rail-section]")?.dataset.fyRailSection || "more";
    const size = cardNode.classList.contains("fy-card--lg") ? "lg" : "md";
    const wrapper = document.createElement("div");
    wrapper.innerHTML = card(product, { rail, size }).trim();
    cardNode.replaceWith(wrapper.firstElementChild);
  }

  function trackClick(link) {
    const product = find(link.closest("[data-fy-card]")?.dataset.fyCard);
    if (!product) return;
    Forma.activity?.add?.("recommendation_clicked", {
      entityType: "product",
      entityId: product.id,
      handle: product.handle,
      source: `for-you:${link.dataset.fyRail || ""}`,
      metadata: { title: product.title, brand: product.vendor, match: product.forYou?.match }
    });
  }

  root.addEventListener("click", (event) => {
    const target = event.target;

    const save = target.closest("[data-fy-save]");
    if (save) {
      event.preventDefault();
      toggleSave(save);
      return;
    }

    const dismiss = target.closest("[data-fy-dismiss]");
    if (dismiss) {
      event.preventDefault();
      dismissCard(dismiss);
      return;
    }

    const undo = target.closest("[data-fy-undo]");
    if (undo) {
      undoDismiss(undo);
      return;
    }

    const scroll = target.closest("[data-fy-scroll]");
    if (scroll) {
      const track = scroll.closest("[data-fy-rail-section]")?.querySelector("[data-fy-track]");
      if (track) {
        track.scrollBy({ left: Number(scroll.dataset.fyScroll) * track.clientWidth * 0.85, behavior: "smooth" });
      }
      return;
    }

    if (target.closest("[data-fy-load-more]")) {
      moreShown += PAGE_SIZE;
      renderMore(edit.rails.more);
      return;
    }

    if (target.closest("[data-fy-refresh]")) {
      root.classList.add("is-refreshing");
      load({ force: true }).finally(() => root.classList.remove("is-refreshing"));
      return;
    }

    const link = target.closest("[data-fy-link]");
    if (link) trackClick(link);
  });

  root.addEventListener("scroll", (event) => {
    if (event.target.matches?.("[data-fy-track]")) updateArrows();
  }, true);

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(updateArrows, 150);
  });

  /* Re-build when the member's taste changes somewhere else (another tab, the header, etc.) */
  let signalTimer;
  const onSignal = () => {
    if (Date.now() < ignoreSignalsUntil) return;
    clearTimeout(signalTimer);
    signalTimer = setTimeout(() => load(), 400);
  };

  [
    "forma:followed-brands-updated",
    "forma:profile-updated",
    "forma:onboarding-completed"
  ].forEach((name) => {
    document.addEventListener(name, onSignal);
    window.addEventListener(name, onSignal);
  });
  window.addEventListener("forma:wishlists-updated", onSignal);

  window.addEventListener("storage", (event) => {
    if (event.key && /forma_(saved|followed|recently|wish)/.test(event.key)) onSignal();
  });

  load();
})();
