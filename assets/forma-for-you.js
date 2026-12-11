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

  function rail({ id, eyebrow, title, description, products, link, brands }) {
    if (!products?.length && !brands?.length) return "";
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
          ${brands
            ? brands.map((brand, index) => brandCard(brand, index)).join("")
            : products.map((product, index) => card(product, { rail: id, index })).join("")}
        </div>
      </section>`;
  }

  /* ========================================================
     SECTIONS
     ======================================================== */

  function ring(percent) {
    const radius = 26;
    const circumference = 2 * Math.PI * radius;
    const filled = circumference * Math.max(percent, 3) / 100;
    return `
      <svg class="fy-ring" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="${radius}" class="fy-ring__track"/>
        <circle cx="32" cy="32" r="${radius}" class="fy-ring__value" stroke-dasharray="${filled} ${circumference}"/>
      </svg>`;
  }

  function chip(kind, value) {
    const active = activeFilter && activeFilter.kind === kind && norm(activeFilter.value) === norm(value);
    return `<button class="fy-chip${active ? " is-active" : ""}" type="button" data-fy-filter="${kind}" data-fy-value="${escapeHTML(value)}" aria-pressed="${active}">${escapeHTML(value)}</button>`;
  }

  function renderTaste(taste) {
    const target = root.querySelector("[data-fy-taste]");
    if (!target) return;

    if (taste.isNew) {
      target.innerHTML = `
        <div class="fy-taste__score">
          ${ring(0)}
          <div>
            <p class="fy-taste__label">Your taste profile</p>
            <p class="fy-taste__value">Just getting started</p>
          </div>
        </div>
        <p class="fy-taste__intro">Save pieces, follow brands and explore. Every action teaches your edit what you love, and it gets sharper with each visit.</p>
        <a class="fy-taste__cta" href="/pages/brands">Follow your first brands<span aria-hidden="true">→</span></a>`;
      return;
    }

    const range = taste.priceRange
      ? taste.priceRange[0] === taste.priceRange[1]
        ? formatPrice(taste.priceRange[0])
        : `${formatPrice(taste.priceRange[0])} – ${formatPrice(taste.priceRange[1])}`
      : "";

    const signals = [
      taste.signals.saved && `${taste.signals.saved} saved`,
      taste.signals.collections && `${taste.signals.collections} in collections`,
      taste.signals.followed && `${taste.signals.followed} brands followed`,
      taste.signals.viewed && `${taste.signals.viewed} viewed`
    ].filter(Boolean);

    const label =
      taste.strength >= 80 ? "Finely tuned" : taste.strength >= 50 ? "Well defined" : taste.strength >= 25 ? "Taking shape" : "Learning";

    target.innerHTML = `
      <div class="fy-taste__score">
        ${ring(taste.strength)}
        <div>
          <p class="fy-taste__label">Your taste profile</p>
          <p class="fy-taste__value">${taste.strength}% · ${label}</p>
        </div>
      </div>

      <div class="fy-taste__groups">
        ${taste.brands.length ? `<div class="fy-taste__group"><p class="fy-taste__label">Brands</p><div class="fy-taste__chips">${taste.brands.map((brand) => chip("brand", brand)).join("")}</div></div>` : ""}
        ${taste.types.length ? `<div class="fy-taste__group"><p class="fy-taste__label">Categories</p><div class="fy-taste__chips">${taste.types.map((type) => chip("type", type)).join("")}</div></div>` : ""}
        ${range ? `<div class="fy-taste__group"><p class="fy-taste__label">Price range</p><p class="fy-taste__price">${range}</p></div>` : ""}
      </div>

      <details class="fy-taste__how">
        <summary>How it works</summary>
        <p>Built from ${signals.join(", ")}. Recent actions count more than old ones, and “Not for me” teaches the edit what to leave out. Tap a brand or category to shape your edit.</p>
      </details>`;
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
          <h2 class="fy-section-title">Today’s edit</h2>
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
      brands: rails.newBrands,
      link: { href: "/pages/brands", label: "All brands" }
    }));

    target.innerHTML = parts.join("");
  }

  function filteredProducts() {
    if (!activeFilter) return edit.rails.more;
    const wanted = norm(activeFilter.value);
    return edit.ranked.filter((product) =>
      norm(activeFilter.kind === "brand" ? product.vendor : product.type) === wanted
    );
  }

  function renderMore() {
    const target = root.querySelector("[data-fy-more]");
    if (!target) return;
    const products = filteredProducts();
    if (!products.length && !activeFilter) {
      target.hidden = true;
      return;
    }

    const visible = products.slice(0, moreShown);
    target.hidden = false;
    target.innerHTML = `
      <header class="fy-section-head">
        <div>
          <p class="fy-eyebrow">${activeFilter ? "Shaped by you" : "Your full edit"}</p>
          <h2 class="fy-section-title">${activeFilter ? `More ${escapeHTML(activeFilter.kind === "type" ? activeFilter.value.toLowerCase() : `from ${activeFilter.value}`)} for you` : "More for you"}</h2>
          <p class="fy-section-text">${activeFilter ? "Ranked by how well each piece matches you." : "Everything on Forma, ranked by how well it matches you."}</p>
        </div>
        <div class="fy-rail__controls">
          ${activeFilter ? `<button class="fy-chip is-active" type="button" data-fy-clear-filter>${escapeHTML(activeFilter.value)} <span aria-hidden="true">×</span></button>` : ""}
          <p class="fy-count">${products.length} ${products.length === 1 ? "piece" : "pieces"}</p>
        </div>
      </header>
      ${products.length ? `<div class="fy-grid">
        ${visible.map((product, index) => card(product, { rail: activeFilter ? `more:${activeFilter.kind}` : "more", index: index % PAGE_SIZE })).join("")}
      </div>` : `<p class="fy-section-text">Nothing new here right now. You have already saved everything that matches.</p>`}
      ${moreShown < products.length ? `<div class="fy-more__actions"><button class="fy-button" type="button" data-fy-load-more>Show more <span>${Math.min(PAGE_SIZE, products.length - moreShown)} of ${products.length - moreShown}</span></button></div>` : ""}`;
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

    renderMore();
    if (activeFilter) {
      Forma.activity?.add?.("taste_filter_used", { entityType: kind, entityId: norm(value), source: "for-you", metadata: { value } });
      root.querySelector("[data-fy-more]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function render() {
    root.classList.remove("is-loading");
    root.querySelector("[data-fy-skeleton]")?.remove();

    const { taste, rails } = edit;
    renderTaste(taste);
    renderTodaysEdit(rails.todaysEdit);
    renderRails(rails, taste);
    renderMore();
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
      renderMore();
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
