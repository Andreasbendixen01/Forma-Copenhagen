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
  let activeFilter = null; // { kind: "brand" | "type", value }

  const norm = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9æøåäöü]+/g, "-")
      .replace(/^-+|-+$/g, "");

  /* Brand collections rendered by Liquid: { handle, title, url, image } */
  const brandDirectory = (() => {
    try {
      const node = document.querySelector("[data-fy-brand-directory]");
      return node ? JSON.parse(node.textContent) : [];
    } catch (error) {
      return [];
    }
  })();

  function findBrand(key, name) {
    const wanted = [norm(key), norm(name)];
    return brandDirectory.find((brand) => wanted.includes(norm(brand.handle)) || wanted.includes(norm(brand.title))) || null;
  }

  const isFollowing = (handle) => {
    try {
      return Boolean(Forma.followedBrands?.isFollowing?.(handle));
    } catch (error) {
      return false;
    }
  };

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
  const formatPrice = (value) => (window.Forma?.formatPrice ? window.Forma.formatPrice(value) : value ? priceFormat.format(value) : "");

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
      ...more,
      ...(edit.ranked || [])
    ].find((product) => product.handle === handle);
  }

  /* The same heart as on collection pages (snippets/forma-save-button.liquid).
     Clicks are handled by the global forma-saved-products-ui.js. */
  const saveButton = (product, saved) => `
    <button class="forma-save-button forma-save-button--card" type="button" data-forma-save
      data-product-id="${escapeHTML(product.id)}" data-product-handle="${escapeHTML(product.handle)}"
      data-product-title="${escapeHTML(product.title)}" data-product-brand="${escapeHTML(product.vendor)}"
      aria-pressed="${saved}" aria-label="${saved ? "Remove from Your Forma" : "Save to Your Forma"}">
      <span class="forma-save-button__icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-4.35-9.5-8C.5 9.5 2.4 5 6.8 5c2.1 0 3.5 1.2 5.2 3 1.7-1.8 3.1-3 5.2-3C21.6 5 23.5 9.5 21.5 13 19 16.65 12 21 12 21z"/></svg>
      </span>
    </button>`;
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
      showMatch && info.match ? `${info.match}%` : "",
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

        ${saveButton(product, saved)}
        ${rail !== "discover-again" ? `<button class="fy-card__dismiss" type="button" data-fy-dismiss aria-label="Not for me">${CLOSE}</button>` : ""}

        <div class="fy-card__body">
          <p class="fy-card__brand">${escapeHTML(product.vendor)}</p>
          <h3 class="fy-card__title"><a href="/products/${encodeURIComponent(product.handle)}" data-fy-link data-fy-rail="${escapeHTML(rail)}">${escapeHTML(product.title)}</a></h3>
          <p class="fy-card__price">
            ${onSale ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}
          </p>
          ${info.reason ? `<p class="fy-card__reason">${escapeHTML(info.reason)}</p>` : ""}
        </div>
      </article>`;
  }

  function brandCard(brand, index) {
    const directory = findBrand(brand.key, brand.name);
    const handle = directory?.handle || brand.key;
    const url = directory?.url || `/collections/vendors?q=${encodeURIComponent(brand.name)}`;
    const image = directory?.image || brand.image;
    const following = isFollowing(handle);

    return `
      <article class="fy-brand" data-fy-brand="${escapeHTML(handle)}" data-fy-brand-name="${escapeHTML(brand.name)}" style="--fy-index:${index}">
        <a class="fy-brand__media" href="${url}" data-fy-brand-link>
          ${image ? `<img src="${directory?.image ? image : sizedImage(image, 900)}" alt="${escapeHTML(brand.name)}" loading="lazy">` : ""}
          <span class="fy-brand__shade" aria-hidden="true"></span>
          <span class="fy-brand__overlay">
            ${brand.match ? `<span class="fy-brand__match">${brand.match}% match</span>` : ""}
            <span class="fy-brand__name">${escapeHTML(brand.name)}</span>
            <span class="fy-brand__meta">${brand.count} ${brand.count === 1 ? "piece" : "pieces"}${brand.minPrice ? ` · from ${formatPrice(brand.minPrice)}` : ""}</span>
            <span class="fy-brand__cta">Explore the brand <span aria-hidden="true">→</span></span>
          </span>
        </a>
        <div class="fy-brand__foot">
          <p class="fy-brand__reason">${escapeHTML(brand.reason)}</p>
          <button class="fy-brand__follow${following ? " is-following" : ""}" type="button" data-fy-follow aria-pressed="${following}">${following ? "Following" : "+ Follow"}</button>
        </div>
        ${brand.products.length ? `
          <div class="fy-brand__picks">
            ${brand.products.map((product) => `
              <a class="fy-brand__pick" href="/products/${encodeURIComponent(product.handle)}" data-fy-link data-fy-rail="new-brands" title="${escapeHTML(product.title)}">
                ${product.image ? `<img src="${sizedImage(product.image, 300)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
              </a>`).join("")}
          </div>` : ""}
      </article>`;
  }

  /* ========================================================
     WHAT FORMA KNOWS YOU LOVE (in the champagne box)
     Each word is a filter: tap it and the edit below narrows.
     ======================================================== */

  function word(kind, value) {
    const active = activeFilter && activeFilter.kind === kind && norm(activeFilter.value) === norm(value);
    return `<button class="fyx-word${active ? " is-active" : ""}" type="button" data-fy-filter="${kind}" data-fy-value="${escapeHTML(value)}" aria-pressed="${active}">${escapeHTML(value)}</button>`;
  }

  let tuneOpen = false;

  function renderTaste(taste) {
    const target = root.querySelector("[data-fy-taste]");
    if (!target) return;

    if (taste.isNew) {
      target.innerHTML = `
        <p class="fse-label">What Forma knows you love</p>
        <p class="fyx-taste__words fyx-taste__words--soft">Still learning. Save pieces and follow brands, and this fills in.</p>
        <div class="fse-actions">
          <a class="fse-link" href="/pages/brands">Follow your first brands <span aria-hidden="true">→</span></a>
        </div>`;
      return;
    }

    const range = taste.priceRange
      ? taste.priceRange[0] === taste.priceRange[1]
        ? formatPrice(taste.priceRange[0])
        : `${formatPrice(taste.priceRange[0])}–${formatPrice(taste.priceRange[1])}`
      : "";

    const signals = [
      taste.signals.saved && `${taste.signals.saved} saved`,
      taste.signals.collections && `${taste.signals.collections} in collections`,
      taste.signals.followed && `${taste.signals.followed} brands followed`,
      taste.signals.viewed && `${taste.signals.viewed} viewed`
    ].filter(Boolean);

    const label =
      taste.strength >= 80 ? "finely tuned" : taste.strength >= 50 ? "well defined" : taste.strength >= 25 ? "taking shape" : "still learning";

    const words = [
      ...taste.types.slice(0, 2).map((type) => word("type", type)),
      ...taste.brands.slice(0, 2).map((brand) => word("brand", brand))
    ];

    target.innerHTML = `
      <p class="fse-label">What Forma knows you love</p>
      <p class="fyx-taste__words">${words.map((item) => `${item}.`).join(" ")}${range ? ` <span class="fyx-taste__price">${escapeHTML(range)}.</span>` : ""}</p>
      <div class="fyx-tune" data-fy-tune-panel ${tuneOpen ? "" : "hidden"}>
        <p>Your taste is ${label}. Built from ${escapeHTML(signals.join(", ") || "what you do on Forma")}. Recent actions count more, and “Not for me” teaches the edit what to leave out. Tap a word above to shape your edit.</p>
        <a class="fse-link" href="/pages/your-membership">Edit your preferences <span aria-hidden="true">→</span></a>
      </div>
      <div class="fse-actions fyx-taste__actions">
        <button class="fse-link fse-link--quiet" type="button" data-fy-tune aria-expanded="${tuneOpen}">${tuneOpen ? "Close" : "Tune"}</button>
      </div>`;
  }

  /* ========================================================
     TODAY'S EDIT: one piece at a time, in a big box
     ======================================================== */

  let heroIndex = 0;

  function heroProducts() {
    return edit?.rails?.todaysEdit || [];
  }

  function renderTodaysEdit() {
    const target = root.querySelector("[data-fy-today]");
    if (!target) return;
    const products = heroProducts();
    if (!products.length) {
      target.hidden = true;
      return;
    }
    target.hidden = false;
    heroIndex = Math.max(0, Math.min(products.length - 1, heroIndex));
    const product = products[heroIndex];
    const info = product.forYou || {};
    const onSale = product.compareAt > product.price;
    const url = `/products/${encodeURIComponent(product.handle)}`;

    target.innerHTML = `
      <article class="fyx-hero__piece" data-fy-card="${escapeHTML(product.handle)}">
        <div class="fyx-hero__stage">
          <p class="fyx-hero__count">Today’s edit · ${heroIndex + 1} of ${products.length}</p>
          <a class="fyx-hero__media" href="${url}" data-fy-link data-fy-rail="todays-edit" tabindex="-1" aria-hidden="true">
            ${product.image ? `<img class="fyx-hero__img" src="${sizedImage(product.image, 1200)}" alt="" loading="lazy">` : ""}
          </a>
          ${saveButton(product, isSaved(product))}
          ${products.length > 1 ? `
          <div class="fyx-hero__thumbs" role="group" aria-label="Today’s edit">
            ${products.map((item, index) => `
              <button class="fyx-hero__thumb${index === heroIndex ? " is-current" : ""}" type="button" data-fy-hero-pick="${index}" aria-label="Show ${escapeHTML(item.title)}" aria-pressed="${index === heroIndex}">
                ${item.image ? `<img src="${sizedImage(item.image, 160)}" alt="" loading="lazy">` : ""}
              </button>`).join("")}
          </div>` : ""}
        </div>
        <div class="fyx-hero__info">
          <div>
            <p class="fyx-hero__brand">${escapeHTML(product.vendor)}</p>
            <h2 class="fyx-hero__title"><a href="${url}" data-fy-link data-fy-rail="todays-edit">${escapeHTML(product.title)}</a></h2>
            <p class="fyx-hero__price">${onSale ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}</p>
          </div>
          <div>
            ${info.match ? `<p class="fyx-hero__match">${info.match}% match</p>` : ""}
            ${info.reason ? `<p class="fyx-hero__reason">${escapeHTML(info.reason)}</p>` : ""}
            <div class="fyx-hero__actions">
              ${products.length > 1 ? `
              <button class="fyx-round" type="button" data-fy-hero-step="-1" aria-label="Previous pick">←</button>
              <button class="fyx-round" type="button" data-fy-hero-step="1" aria-label="Next pick">→</button>` : ""}
              <a class="fyx-cta" href="${url}" data-fy-link data-fy-rail="todays-edit">View the piece</a>
            </div>
            <div class="fyx-hero__quiet">
              <button type="button" data-fy-hero-dismiss>Not for me</button>
              <button type="button" data-fy-refresh>Refresh my edit <span aria-hidden="true">↻</span></button>
            </div>
          </div>
        </div>
      </article>`;
  }

  function showHero(index) {
    const products = heroProducts();
    if (!products.length) return;
    heroIndex = (index + products.length) % products.length;
    const focused = document.activeElement?.closest?.("[data-fy-today]") ? document.activeElement : null;
    const keep = focused?.dataset.fyHeroStep ? `[data-fy-hero-step="${focused.dataset.fyHeroStep}"]` : focused?.dataset.fyHeroPick ? `[data-fy-hero-pick="${heroIndex}"]` : null;
    renderTodaysEdit();
    if (keep) root.querySelector(`[data-fy-today] ${keep}`)?.focus();
  }

  function dismissHero() {
    const product = heroProducts()[heroIndex];
    if (!product) return;
    Forma.forYou.dismiss(product);
    Forma.toast?.info?.("Got it. We will show you less like this.");
    ignoreSignalsUntil = Date.now() + 1500;
    load();
  }

  /* ========================================================
     THE VIEWS: one pill bar, one grid
     ======================================================== */

  let view = null;

  function views() {
    const { rails, taste } = edit;
    return [
      { id: "new-from-followed", label: "From your brands", products: rails.newFromFollowed },
      rails.because && {
        id: "because",
        label: `Because you ${rails.because.verb}`,
        products: rails.because.products,
        note: `Like the ${rails.because.anchor.title}`
      },
      { id: "new-brands", label: taste.isNew ? "Brands to discover" : "New brands", brands: rails.newBrands },
      { id: "discover-again", label: "Discover again", products: rails.discoverAgain },
      { id: "more", label: "More for you", products: rails.more, always: true }
    ].filter((item) => item && (item.always || item.products?.length || item.brands?.length));
  }

  function renderTabs() {
    const bar = root.querySelector("[data-fy-bar]");
    const tabs = root.querySelector("[data-fy-tabs]");
    if (!bar || !tabs) return;
    const list = views();
    if (!list.some((item) => item.id === view)) view = list[0]?.id || "more";
    bar.hidden = false;
    tabs.innerHTML = list
      .map(
        (item) => `<button class="yfb-pill${item.id === view ? " is-active" : ""}" type="button" data-fy-tab="${item.id}" aria-pressed="${item.id === view}">${escapeHTML(item.label)}</button>`
      )
      .join("");
  }

  function filteredProducts() {
    if (!activeFilter) return edit.rails.more;
    const wanted = norm(activeFilter.value);
    return edit.ranked.filter((product) =>
      norm(activeFilter.kind === "brand" ? product.vendor : product.type) === wanted
    );
  }

  function renderView() {
    const target = root.querySelector("[data-fy-view]");
    const count = root.querySelector("[data-fy-count]");
    if (!target) return;
    const current = views().find((item) => item.id === view);
    if (!current) {
      target.innerHTML = "";
      return;
    }

    if (current.brands) {
      if (count) count.textContent = `${current.brands.length} ${current.brands.length === 1 ? "brand" : "brands"}`;
      target.innerHTML = `<div class="fyx-brands">${current.brands.map((brand, index) => brandCard(brand, index)).join("")}</div>
        <p class="fyx-view__foot"><a class="fy-link" href="/pages/brands">All brands<span aria-hidden="true">→</span></a></p>`;
      return;
    }

    const products = current.id === "more" ? filteredProducts() : current.products;
    const visible = current.id === "more" ? products.slice(0, moreShown) : products;
    const pieces = `${products.length} ${products.length === 1 ? "piece" : "pieces"}`;
    if (count) count.textContent = current.note ? `${current.note} · ${pieces}` : pieces;

    const filter = current.id === "more" && activeFilter
      ? `<div class="fyx-filter"><span>${escapeHTML(activeFilter.kind === "type" ? activeFilter.value : `From ${activeFilter.value}`)}, ranked for you</span><button class="yfb-pill is-active" type="button" data-fy-clear-filter>Clear <span aria-hidden="true">×</span></button></div>`
      : "";

    target.innerHTML = `
      ${filter}
      ${products.length ? `<div class="fy-grid">
        ${visible.map((product, index) => card(product, { rail: current.id === "more" && activeFilter ? `more:${activeFilter.kind}` : current.id, index: index % PAGE_SIZE })).join("")}
      </div>` : `<p class="fy-section-text">Nothing new here right now. You have already saved everything that matches.</p>`}
      ${current.id === "more" && moreShown < products.length ? `<div class="fy-more__actions"><button class="fy-button" type="button" data-fy-load-more>Show more <span>${Math.min(PAGE_SIZE, products.length - moreShown)} of ${products.length - moreShown}</span></button></div>` : ""}`;
  }

  function setView(id) {
    if (id === view) return;
    view = id;
    moreShown = PAGE_SIZE;
    renderTabs();
    renderView();
  }

  function setFilter(kind, value) {
    const same = activeFilter && activeFilter.kind === kind && norm(activeFilter.value) === norm(value);
    activeFilter = same || !kind ? null : { kind, value };
    moreShown = PAGE_SIZE;

    root.querySelectorAll("[data-fy-filter]").forEach((node) => {
      const active = Boolean(activeFilter) && node.dataset.fyFilter === activeFilter.kind && norm(node.dataset.fyValue) === norm(activeFilter.value);
      node.classList.toggle("is-active", active);
      node.setAttribute("aria-pressed", String(active));
    });

    if (activeFilter) view = "more";
    renderTabs();
    renderView();
    if (activeFilter) {
      Forma.activity?.add?.("taste_filter_used", { entityType: kind, entityId: norm(value), source: "for-you", metadata: { value } });
      root.querySelector("[data-fy-bar]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function render() {
    root.classList.remove("is-loading");
    root.querySelector("[data-fy-skeleton]")?.remove();

    renderTaste(edit.taste);
    renderTodaysEdit();
    renderTabs();
    renderView();

    const empty = root.querySelector("[data-fy-empty]");
    if (empty) {
      empty.hidden = Boolean(edit.rails.todaysEdit.length || edit.rails.more.length);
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
      root.querySelector("[data-fy-today]")?.setAttribute("hidden", "");
      const empty = root.querySelector("[data-fy-empty]");
      if (empty) empty.hidden = false;
    }
  }

  /* ========================================================
     INTERACTIONS
     ======================================================== */

  /* Saving is handled globally; here we only keep the page still and log where it happened */
  let lastSaveClick = "";
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-forma-save]");
    if (!button) return;
    ignoreSignalsUntil = Date.now() + 1500;
    lastSaveClick = button.dataset.productHandle || "";
  }, true);

  document.addEventListener("forma:saved-product-toggled", (event) => {
    const { handle, saved } = event.detail || {};
    if (!saved || !handle || handle !== lastSaveClick) return;
    lastSaveClick = "";
    const product = find(norm(handle));
    Forma.activity?.add?.("product_saved", {
      entityType: "product",
      entityId: product?.id,
      handle: norm(handle),
      source: "for-you",
      metadata: { title: product?.title, brand: product?.vendor }
    });
  });

  function toggleFollow(button) {
    const brandNode = button.closest("[data-fy-brand]");
    if (!brandNode || !Forma.followedBrands?.toggle) return;

    const name = brandNode.dataset.fyBrandName;
    ignoreSignalsUntil = Date.now() + 1500; // keep the page still; the edit updates on the next visit
    const following = Forma.followedBrands.toggle({
      name,
      handle: brandNode.dataset.fyBrand,
      url: brandNode.querySelector("[data-fy-brand-link]")?.getAttribute("href"),
      source: "for-you"
    });

    button.classList.toggle("is-following", following);
    button.setAttribute("aria-pressed", String(following));
    button.textContent = following ? "Following" : "+ Follow";
    Forma.toast?.[following ? "success" : "info"]?.(following ? `You are now following ${name}` : `You unfollowed ${name}`);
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
    const rail = view || "more";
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

    const filter = target.closest("[data-fy-filter]");
    if (filter) {
      setFilter(filter.dataset.fyFilter, filter.dataset.fyValue);
      return;
    }

    if (target.closest("[data-fy-clear-filter]")) {
      setFilter(null);
      return;
    }

    const follow = target.closest("[data-fy-follow]");
    if (follow) {
      toggleFollow(follow);
      return;
    }

    const brandLink = target.closest("[data-fy-brand-link]");
    if (brandLink) {
      const brandNode = brandLink.closest("[data-fy-brand]");
      Forma.activity?.add?.("recommendation_clicked", {
        entityType: "brand",
        entityId: brandNode?.dataset.fyBrand,
        handle: brandNode?.dataset.fyBrand,
        source: "for-you:new-brands",
        metadata: { name: brandNode?.dataset.fyBrandName }
      });
      return;
    }

    const tab = target.closest("[data-fy-tab]");
    if (tab) {
      setView(tab.dataset.fyTab);
      return;
    }

    const step = target.closest("[data-fy-hero-step]");
    if (step) {
      showHero(heroIndex + Number(step.dataset.fyHeroStep));
      return;
    }

    const thumb = target.closest("[data-fy-hero-pick]");
    if (thumb) {
      showHero(Number(thumb.dataset.fyHeroPick));
      return;
    }

    if (target.closest("[data-fy-hero-dismiss]")) {
      dismissHero();
      return;
    }

    const tune = target.closest("[data-fy-tune]");
    if (tune) {
      tuneOpen = !tuneOpen;
      renderTaste(edit.taste);
      root.querySelector("[data-fy-tune]")?.focus();
      return;
    }

    if (target.closest("[data-fy-load-more]")) {
      moreShown += PAGE_SIZE;
      renderView();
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
