/* ==========================================================
   FORMA — MY DESIRES
   The member's saved products: live prices and stock, filters,
   sorting, collections and pieces inspired by what they saved.
   Uses the catalogue and taste model from forma-for-you-engine.js
   and the shared card styles in forma-for-you.css.
   ========================================================== */

(() => {
  "use strict";

  const root = document.querySelector("[data-forma-my-desires]");
  const Forma = window.Forma;
  if (!root || !Forma?.forYou || !Forma?.savedProducts) return;

  let products = [];          // saved products, newest first
  let filter = null;          // { kind: "brand" | "type" | "status", value }
  let sort = "recent";
  let ignoreSignalsUntil = 0;
  let catalog = [];
  const firstName = root.dataset.firstName || "";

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

  const norm = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9æøåäöü]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const currency = window.Shopify?.currency?.active || "DKK";
  let priceFormat;
  try {
    priceFormat = new Intl.NumberFormat(document.documentElement.lang || "da", {
      style: "currency",
      currency,
      maximumFractionDigits: 0
    });
  } catch (error) {
    priceFormat = { format: (value) => `${Math.round(value)} kr.` };
  }
  const formatPrice = (value) => (value ? priceFormat.format(value) : "");

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }

  /* The same heart as on collection pages (snippets/forma-save-button.liquid).
     Clicks are handled by the global forma-saved-products-ui.js. */
  const saveButton = (product, saved) => `
    <button class="forma-save-button forma-save-button--card" type="button" data-forma-save
      data-product-id="${escapeHTML(product.id)}" data-product-handle="${escapeHTML(product.handle)}"
      data-product-title="${escapeHTML(product.title)}" data-product-brand="${escapeHTML(product.vendor)}"
      aria-pressed="${saved}" aria-label="${saved ? "Remove from My Desires" : "Save to My Desires"}">
      <span class="forma-save-button__icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-4.35-9.5-8C.5 9.5 2.4 5 6.8 5c2.1 0 3.5 1.2 5.2 3 1.7-1.8 3.1-3 5.2-3C21.6 5 23.5 9.5 21.5 13 19 16.65 12 21 12 21z"/></svg>
      </span>
    </button>`;

  const isReduced = (product) => product.compareAt > product.price;
  const isSoldOut = (product) => !product.missing && product.available === false;

  /* ========================================================
     DATA
     ======================================================== */

  async function load() {
    const saved = Forma.savedProducts.getAll().slice().reverse(); // newest first
    if (!saved.length) {
      products = [];
      render();
      return;
    }

    const [resolved, fullCatalog] = await Promise.all([
      Forma.forYou.resolve(saved),
      Forma.forYou.fetchCatalog()
    ]);
    catalog = fullCatalog;
    products = resolved.map((product, index) => ({ ...product, savedIndex: index }));
    render();
    renderInspired();
  }

  function visibleProducts() {
    let list = products.filter((product) => !product.missing);

    if (filter) {
      list = list.filter((product) => {
        if (filter.kind === "brand") return norm(product.vendor) === norm(filter.value);
        if (filter.kind === "type") return norm(product.type) === norm(filter.value);
        if (filter.value === "reduced") return isReduced(product);
        if (filter.value === "sold-out") return isSoldOut(product);
        return true;
      });
    }

    const sorters = {
      recent: (a, b) => a.savedIndex - b.savedIndex,
      "price-asc": (a, b) => a.price - b.price,
      "price-desc": (a, b) => b.price - a.price,
      brand: (a, b) => a.vendor.localeCompare(b.vendor) || a.title.localeCompare(b.title)
    };
    return list.sort(sorters[sort] || sorters.recent);
  }

  function counts(key) {
    const map = new Map();
    products.forEach((product) => {
      const value = product[key];
      if (!value || product.missing) return;
      map.set(value, (map.get(value) || 0) + 1);
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }

  /* ========================================================
     RENDER
     ======================================================== */

  function card(product, index) {
    const reduced = isReduced(product);
    const soldOut = isSoldOut(product);
    const url = `/products/${encodeURIComponent(product.handle)}`;
    const badges = [soldOut ? "Sold out" : "", reduced ? "Reduced" : ""].filter(Boolean);

    return `
      <article class="fy-card${soldOut ? " is-sold-out" : ""}" data-md-card="${escapeHTML(product.handle)}" style="--fy-index:${index % 12}">
        <a class="fy-card__media${product.image2 ? " fy-card__media--swap" : ""}" href="${url}">
          ${product.image ? `<img class="fy-card__img" src="${sizedImage(product.image, 600)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
          ${product.image2 ? `<img class="fy-card__img fy-card__img--hover" src="${sizedImage(product.image2, 600)}" alt="" loading="lazy" aria-hidden="true">` : ""}
          ${badges.length ? `<span class="fy-card__badges">${badges.map((badge) => `<span>${badge}</span>`).join("")}</span>` : ""}
        </a>

        ${saveButton(product, true)}

        <div class="fy-card__body">
          <div class="fy-card__top">
            <p class="fy-card__brand">${escapeHTML(product.vendor)}</p>
          </div>
          <h3 class="fy-card__title"><a href="${url}">${escapeHTML(product.title)}</a></h3>
          <p class="fy-card__price">${reduced ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}</p>
          ${reduced ? `<p class="fy-card__reason">Now ${Math.round((1 - product.price / product.compareAt) * 100)}% off</p>` : ""}
          ${soldOut ? `<button class="md-similar" type="button" data-md-similar>See similar pieces <span aria-hidden="true">→</span></button>` : ""}

          <button
            class="md-collect"
            type="button"
            data-forma-add-collection-open
            data-product-id="${escapeHTML(product.id)}"
            data-product-handle="${escapeHTML(product.handle)}"
            data-product-title="${escapeHTML(product.title)}"
            data-product-vendor="${escapeHTML(product.vendor)}"
            data-product-url="${url}"
            data-product-image="${escapeHTML(sizedImage(product.image, 700))}"
            data-product-price="${product.price}"
          >
            <span class="md-collect__add">+ Add to collection</span>
            <span class="md-collect__done">✓ In a collection</span>
          </button>
        </div>
      </article>`;
  }

  /* Personal insights instead of numbers: what the desires say about the member */
  function insights() {
    const live = products.filter((product) => !product.missing);
    const topBrand = counts("vendor")[0];
    const topType = counts("type")[0];

    const tags = new Map();
    live.forEach((product) =>
      product.tags.forEach((tag) => {
        const key = tag.trim();
        if (key.length > 2 && !key.includes(":")) tags.set(key, (tags.get(key) || 0) + 1);
      })
    );
    const topTag = [...tags.entries()].sort((a, b) => b[1] - a[1]).find(([, count]) => count >= 2);

    /* New pieces from the brands in your desires, last 14 days */
    const desiredBrands = new Set(live.map((product) => norm(product.vendor)));
    const savedHandles = new Set(live.map((product) => product.handle));
    const since = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const fresh = catalog.filter(
      (product) => desiredBrands.has(norm(product.vendor)) && !savedHandles.has(product.handle) && product.available && product.publishedAt > since
    );

    return {
      live,
      topBrand,
      topType,
      topTag,
      fresh,
      reduced: live.filter(isReduced).length,
      soldOut: live.filter(isSoldOut).length
    };
  }

  function headline({ live, topBrand, topType, topTag }) {
    const name = firstName ? `${escapeHTML(firstName)}, ` : "";
    const Name = firstName ? `${escapeHTML(firstName)}, y` : "Y";

    if (live.length < 3) {
      return `${name}${name ? "a" : "A"} beautiful start. Save a few more pieces and we will read your style.`;
    }
    const type = topType && topType[1] >= 2 ? `<em>${escapeHTML(topType[0].toLowerCase())}</em>` : "";
    const brand = topBrand && topBrand[1] >= 2 ? `<em>${escapeHTML(topBrand[0])}</em>` : "";
    const detail = topTag ? ` with a soft spot for <em>${escapeHTML(topTag[0].toLowerCase())}</em>` : "";

    if (type && brand) return `${Name}our desires lean towards ${type} from ${brand}${detail}.`;
    if (type) return `${Name}our desires lean towards ${type}${detail}.`;
    if (brand) return `${Name}ou keep coming back to ${brand}${detail}.`;
    return `${Name}our desires span ${new Set(live.map((product) => norm(product.vendor))).size} brands. You know what you like, and it is not just one thing.`;
  }

  function renderSummary() {
    const target = root.querySelector("[data-md-summary]");
    if (!target) return;

    const data = insights();
    const { topBrand, topType, fresh, reduced, soldOut } = data;

    const tile = ({ label, value, note, filterKind, filterValue, href }) => {
      const active = filterKind && filter && filter.kind === filterKind && norm(filter.value) === norm(filterValue);
      const inner = `
        <span class="md-stat__label">${label}</span>
        <span class="md-stat__value">${value}</span>
        ${note ? `<span class="md-stat__note">${note}</span>` : ""}`;
      if (href) return `<a class="md-stat md-stat--action" href="${href}">${inner}</a>`;
      if (filterKind) {
        return `<button type="button" class="md-stat md-stat--action${active ? " is-active" : ""}" data-md-filter="${filterKind}" data-md-value="${escapeHTML(filterValue)}" aria-pressed="${Boolean(active)}">${inner}</button>`;
      }
      return `<div class="md-stat">${inner}</div>`;
    };

    const updates = [reduced && `${reduced} reduced`, soldOut && `${soldOut} sold out`].filter(Boolean);

    const tiles = [
      topType && tile({
        label: "Your signature",
        value: escapeHTML(topType[0]),
        note: `${topType[1]} of your desires`,
        filterKind: "type",
        filterValue: topType[0]
      }),
      topBrand && tile({
        label: "Most desired brand",
        value: escapeHTML(topBrand[0]),
        note: `${topBrand[1]} ${topBrand[1] === 1 ? "piece" : "pieces"} saved`,
        filterKind: "brand",
        filterValue: topBrand[0]
      }),
      tile({
        label: "We are watching",
        value: updates.length ? updates.join(" · ") : "All available",
        note: updates.length ? "Tap to see which" : "We tell you when something changes",
        filterKind: reduced ? "status" : soldOut ? "status" : "",
        filterValue: reduced ? "reduced" : "sold-out"
      }),
      tile({
        label: "New from your brands",
        value: fresh.length ? `${fresh.length} new ${fresh.length === 1 ? "piece" : "pieces"}` : "Nothing new yet",
        note: fresh.length ? "Added in the last two weeks" : "We will show it here first",
        href: fresh.length ? "/pages/your-forma-for-you" : ""
      })
    ].filter(Boolean);

    target.innerHTML = `
      <p class="md-summary__headline">${headline(data)}</p>
      <div class="md-summary__tiles">${tiles.join("")}</div>`;
  }

  function chip(kind, value, count) {
    const active = filter && filter.kind === kind && norm(filter.value) === norm(value);
    return `<button class="fy-chip${active ? " is-active" : ""}" type="button" data-md-filter="${kind}" data-md-value="${escapeHTML(value)}" aria-pressed="${Boolean(active)}">${escapeHTML(value)}<span class="md-chip-count">${count}</span></button>`;
  }

  function renderToolbar() {
    const target = root.querySelector("[data-md-toolbar]");
    if (!target) return;

    const brands = counts("vendor");
    const types = counts("type");

    target.innerHTML = `
      <div class="md-toolbar__chips">
        <button class="fy-chip${filter ? "" : " is-active"}" type="button" data-md-filter="" aria-pressed="${!filter}">All<span class="md-chip-count">${products.filter((product) => !product.missing).length}</span></button>
        ${brands.length > 1 ? brands.map(([value, count]) => chip("brand", value, count)).join("") : ""}
        ${types.length > 1 ? `<span class="md-toolbar__divider" aria-hidden="true"></span>${types.map(([value, count]) => chip("type", value, count)).join("")}` : ""}
      </div>
      <label class="md-sort">
        <span>Sort</span>
        <select data-md-sort>
          <option value="recent"${sort === "recent" ? " selected" : ""}>Recently saved</option>
          <option value="price-asc"${sort === "price-asc" ? " selected" : ""}>Price: low to high</option>
          <option value="price-desc"${sort === "price-desc" ? " selected" : ""}>Price: high to low</option>
          <option value="brand"${sort === "brand" ? " selected" : ""}>Brand A–Z</option>
        </select>
      </label>`;
  }

  function renderGrid() {
    const target = root.querySelector("[data-md-grid]");
    if (!target) return;
    const list = visibleProducts();

    target.innerHTML = list.length
      ? list.map(card).join("")
      : `<p class="fy-section-text">Nothing here with this filter. <button class="fy-link fy-link--button" type="button" data-md-filter="">Show all</button></p>`;

    /* Let the Add to Collection module mark products that are already in a collection */
    window.dispatchEvent(new CustomEvent("forma:wishlists-updated"));
  }

  function render() {
    root.classList.remove("is-loading");
    root.querySelector("[data-fy-skeleton]")?.remove();

    const empty = root.querySelector("[data-md-empty]");
    const content = root.querySelector("[data-md-content]");
    const hasProducts = products.some((product) => !product.missing);

    if (empty) empty.hidden = hasProducts;
    if (content) content.hidden = !hasProducts;
    if (!hasProducts) {
      const inspired = root.querySelector("[data-md-inspired]");
      if (inspired) inspired.hidden = true;
      return;
    }

    renderSummary();
    renderToolbar();
    renderGrid();
  }

  async function renderInspired() {
    const target = root.querySelector("[data-md-inspired]");
    if (!target) return;

    const anchors = products.filter((product) => !product.missing).slice(0, 12);
    const items = await Forma.forYou.similarTo(anchors, { limit: 8 });
    if (!items.length) {
      target.hidden = true;
      return;
    }

    target.hidden = false;
    target.innerHTML = `
      <section class="fy-rail" data-fy-rail-section="inspired">
        <header class="fy-section-head">
          <div>
            <p class="fy-eyebrow">Inspired by your desires</p>
            <h2 class="fy-section-title">You might also want</h2>
            <p class="fy-section-text">Pieces that share the shape, details and price of what you saved.</p>
          </div>
          <div class="fy-rail__controls">
            <a class="fy-link" href="/pages/your-forma-for-you">See your full edit<span aria-hidden="true">→</span></a>
          </div>
        </header>
        <div class="fy-rail__track">
          ${items.map((product, index) => `
            <article class="fy-card" data-md-suggestion="${escapeHTML(product.handle)}" style="--fy-index:${index}">
              <a class="fy-card__media${product.image2 ? " fy-card__media--swap" : ""}" href="/products/${encodeURIComponent(product.handle)}">
                ${product.image ? `<img class="fy-card__img" src="${sizedImage(product.image, 600)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
                ${product.image2 ? `<img class="fy-card__img fy-card__img--hover" src="${sizedImage(product.image2, 600)}" alt="" loading="lazy" aria-hidden="true">` : ""}
              </a>
              ${saveButton(product, false)}
              <div class="fy-card__body">
                <div class="fy-card__top">
                  <p class="fy-card__brand">${escapeHTML(product.vendor)}</p>
                  ${product.forYou?.match ? `<p class="fy-card__match">${product.forYou.match}%</p>` : ""}
                </div>
                <h3 class="fy-card__title"><a href="/products/${encodeURIComponent(product.handle)}">${escapeHTML(product.title)}</a></h3>
                <p class="fy-card__price">${formatPrice(product.price)}</p>
                ${product.forYou?.reason ? `<p class="fy-card__reason">${escapeHTML(product.forYou.reason)}</p>` : ""}
              </div>
            </article>`).join("")}
        </div>
      </section>`;

    target._items = items;
  }

  /* ========================================================
     ACTIONS
     ======================================================== */

  /* The global heart toggles the save. We react: removed -> leave an undo card, added -> show it */
  let lastSaveClick = "";
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-forma-save]");
    if (!button) return;
    ignoreSignalsUntil = Date.now() + 1500;
    lastSaveClick = button.dataset.productHandle || "";
  }, true);

  document.addEventListener("forma:saved-product-toggled", (event) => {
    const { handle, saved } = event.detail || {};
    if (!handle || handle !== lastSaveClick) return;
    lastSaveClick = "";

    const cardNode = root.querySelector(`[data-md-card="${CSS.escape(handle)}"]`);

    if (!saved && cardNode) {
      const product = products.find((item) => item.handle === handle);
      if (!product) return;
      const height = cardNode.offsetHeight;
      cardNode.classList.add("is-dismissed");
      cardNode.style.minHeight = `${height}px`;
      cardNode.innerHTML = `
        <div class="fy-card__dismissed">
          <p>Removed ${escapeHTML(product.title)} from My Desires.</p>
          <button class="fy-link fy-link--button" type="button" data-md-undo="${escapeHTML(product.handle)}">Undo</button>
        </div>`;
      products = products.filter((item) => item.handle !== handle);
      root._removed = { ...(root._removed || {}), [handle]: product };
      renderSummary();
      renderToolbar();
      return;
    }

    if (saved) {
      const product = root.querySelector("[data-md-inspired]")?._items?.find((item) => item.handle === handle);
      if (!product) return;
      Forma.activity?.add?.("product_saved", {
        entityType: "product",
        entityId: product.id,
        handle,
        source: "my-desires:inspired",
        metadata: { title: product.title, brand: product.vendor }
      });
      products = [{ ...product, savedIndex: -1 }, ...products].map((item, index) => ({ ...item, savedIndex: index }));
      render();
    }
  });

  function undoRemove(button) {
    const product = root._removed?.[button.dataset.mdUndo];
    if (!product) return;

    ignoreSignalsUntil = Date.now() + 1500;
    Forma.savedProducts.add(product.id, product.handle);
    products = [...products, product].sort((a, b) => a.savedIndex - b.savedIndex);
    delete root._removed[product.handle];
    render();
  }

  function setFilter(kind, value) {
    const same = filter && filter.kind === kind && norm(filter.value) === norm(value);
    filter = !kind || same ? null : { kind, value };
    renderSummary();
    renderToolbar();
    renderGrid();
  }

  root.addEventListener("click", (event) => {
    const target = event.target;

    const undo = target.closest("[data-md-undo]");
    if (undo) {
      undoRemove(undo);
      return;
    }

    const filterButton = target.closest("[data-md-filter]");
    if (filterButton) {
      setFilter(filterButton.dataset.mdFilter, filterButton.dataset.mdValue);
      return;
    }

    const similar = target.closest("[data-md-similar]");
    if (similar) {
      root.querySelector("[data-md-inspired]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  root.addEventListener("change", (event) => {
    if (event.target.matches("[data-md-sort]")) {
      sort = event.target.value;
      renderGrid();
    }
  });

  /* Saved somewhere else (product page, another tab): refresh */
  let signalTimer;
  const onSignal = () => {
    if (Date.now() < ignoreSignalsUntil) return;
    clearTimeout(signalTimer);
    signalTimer = setTimeout(load, 300);
  };
  document.addEventListener("forma:saved-products-updated", onSignal);
  window.addEventListener("storage", (event) => {
    if (event.key === "forma_saved_products") onSignal();
  });

  load().catch((error) => {
    console.error("[Forma My Desires] Could not load saved products.", error);
    root.classList.remove("is-loading");
    root.querySelector("[data-fy-skeleton]")?.remove();
  });
})();
