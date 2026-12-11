
/* ==========================================================
   FORMA — WISH COLLECTION DETAIL PAGE
   ========================================================== */

(function () {
  "use strict";

  const section = document.querySelector(
    "[data-forma-wish-detail]"
  );

  if (!section) return;

  const wishlist = () => window.Forma?.wishlists;

  const titleElement = section.querySelector(
    "[data-wish-detail-title]"
  );

  const descriptionElement = section.querySelector(
    "[data-wish-detail-description]"
  );

  const occasionElement = section.querySelector(
    "[data-wish-detail-occasion]"
  );

  const countElement = section.querySelector(
    "[data-wish-detail-count]"
  );

  const visibilityElement = section.querySelector(
    "[data-wish-detail-visibility]"
  );

  const createdElement = section.querySelector(
    "[data-wish-detail-created]"
  );

  const productsGrid = section.querySelector(
    "[data-wish-detail-products]"
  );

  const emptyState = section.querySelector(
    "[data-wish-detail-empty]"
  );

  const errorState = section.querySelector(
    "[data-wish-detail-error]"
  );

  const editButton = section.querySelector(
    "[data-wish-detail-edit]"
  );

  const shareButton = section.querySelector(
    "[data-wish-detail-share]"
  );

  const deleteButton = section.querySelector(
    "[data-wish-detail-delete]"
  );

  /* ----------------------------------------------------------
     MODALS
  ---------------------------------------------------------- */

  const editModal = section.querySelector(
    "[data-wish-detail-edit-modal]"
  );

  const deleteModal = section.querySelector(
    "[data-wish-detail-delete-modal]"
  );

  const editForm = section.querySelector(
    "[data-wish-detail-edit-form]"
  );

  const editTitle = section.querySelector(
    "[data-wish-edit-title]"
  );

  const editDescription = section.querySelector(
    "[data-wish-edit-description]"
  );

  const editOccasion = section.querySelector(
    "[data-wish-edit-occasion]"
  );

  const editVisibility = Array.from(
    section.querySelectorAll(
      "[data-wish-edit-visibility]"
    )
  );

  const editError = section.querySelector(
    "[data-wish-edit-error]"
  );

  const deleteName = section.querySelector(
    "[data-wish-delete-name]"
  );

  const confirmDeleteButton = section.querySelector(
    "[data-wish-detail-confirm-delete]"
  );

  const editKind = Array.from(
    section.querySelectorAll(
      "[data-wish-edit-kind]"
    )
  );

  const ownerElement = section.querySelector(
    "[data-wish-detail-owner]"
  );

  const inviteElement = section.querySelector(
    "[data-wish-detail-invite]"
  );

  let currentCollection = null;

  /* A shared link (?share=…&m=…) shows someone's collection, read only */
  const params = new URLSearchParams(window.location.search);
  const shared = params.get("share")
    ? { shareId: params.get("share"), member: params.get("m") || "" }
    : null;
  let activeModal = null;

  /* ----------------------------------------------------------
     HELPERS
  ---------------------------------------------------------- */

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getCollectionId() {
    const params = new URLSearchParams(
      window.location.search
    );

    return params.get("id");
  }

  function formatOccasion(value) {
    const labels = {
      birthday: "Birthday",
      christmas: "Christmas",
      wedding: "Wedding",
      home: "Home",
      travel: "Travel",
      other: "Personal"
    };

    return labels[value] || "Personal collection";
  }

  function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return new Intl.DateTimeFormat(
      "en-GB",
      {
        day: "numeric",
        month: "long",
        year: "numeric"
      }
    ).format(date);
  }

  function formatPrice(value) {
    if (window.Forma?.formatPrice) return window.Forma.formatPrice(value);
    const price = Number(value);

    if (!Number.isFinite(price) || price <= 0) {
      return "";
    }

    return new Intl.NumberFormat(
      "da-DK",
      {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0
      }
    ).format(price);
  }

  function notifySuccess(message) {
    window.Forma?.toast?.success?.(message);
  }

  function showEditError(message) {
    if (!editError) return;

    editError.textContent = message;
    editError.hidden = false;
  }

  /* ----------------------------------------------------------
     MODAL HANDLING
  ---------------------------------------------------------- */

  function openModal(modal) {
    if (!modal) return;

    closeModal();

    activeModal = modal;

    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

    const firstInput = modal.querySelector(
      "input:not([type='radio']), textarea, select, button"
    );

    firstInput?.focus();
  }

  function closeModal() {
    if (!activeModal) return;

    activeModal.hidden = true;
    activeModal.setAttribute("aria-hidden", "true");

    activeModal = null;

    document.body.style.overflow = "";
  }

  section.querySelectorAll(
    "[data-wish-edit-close]"
  ).forEach(button => {
    button.addEventListener(
      "click",
      closeModal
    );
  });

  section.querySelectorAll(
    "[data-wish-delete-close]"
  ).forEach(button => {
    button.addEventListener(
      "click",
      closeModal
    );
  });

  document.addEventListener(
    "keydown",
    function (event) {
      if (
        event.key === "Escape" &&
        activeModal
      ) {
        closeModal();
      }
    }
  );

  /* ----------------------------------------------------------
     PRODUCT CARD
  ---------------------------------------------------------- */

  function createProductCard(product, { readOnly = false } = {}) {
    const imageMarkup = product.image
      ? `
        <img
          src="${escapeHtml(product.image)}"
          alt="${escapeHtml(product.title)}"
          loading="lazy"
        >
      `
      : `
        <div class="forma-wish-detail__product-placeholder">
          <span>FORMA</span>
        </div>
      `;

    const price = formatPrice(product.price);

    return `
      <article
        class="forma-wish-detail__product"
        data-wish-product-handle="${escapeHtml(product.handle)}"
        data-saved-price="${Number(product.price) || 0}"
        ${product.brandUrl ? `data-brand-url="${escapeHtml(product.brandUrl)}"` : ""}
      >

        <a
          class="forma-wish-detail__product-image"
          href="${escapeHtml(product.url)}"
        >
          ${imageMarkup}
        </a>

        <div class="forma-wish-detail__product-information">

          <div>
            <p class="forma-wish-detail__product-brand">
              ${escapeHtml(product.brand)}
            </p>

            <h3 class="forma-wish-detail__product-title">
              <a href="${escapeHtml(product.url)}">
                ${escapeHtml(product.title)}
              </a>
            </h3>

            <p class="forma-wish-detail__product-price" data-wish-product-price ${price ? "" : "hidden"}>
              ${price}
            </p>

            <p class="forma-wish-detail__product-status" data-wish-product-status hidden></p>

            ${
              readOnly && product.priority === "high"
                ? `<p class="forma-wish-detail__badge">★ Most wanted</p>`
                : ""
            }

            ${
              readOnly && product.note
                ? `<p class="forma-wish-detail__product-note">“${escapeHtml(product.note)}”</p>`
                : ""
            }
          </div>

          ${
            readOnly
              ? `
          ${"reservation" in product ? `<div class="forma-wish-reserve" data-wish-reserve></div>` : ""}
          <div class="forma-wish-detail__product-actions">
            <a class="forma-wish-detail__view" href="${escapeHtml(product.url)}">View the piece →</a>
            <button
              type="button"
              class="forma-wish-detail__save"
              data-wish-save="${escapeHtml(product.handle)}"
              aria-pressed="false"
            >
              <span aria-hidden="true">♡</span>
              <span data-wish-save-label>Save to my Forma</span>
            </button>
          </div>`
              : `
          <div class="forma-wish-detail__owner-tools">
            <input
              type="text"
              class="forma-wish-detail__note-input"
              value="${escapeHtml(product.note || "")}"
              placeholder="Add a note: size, colour, why"
              maxlength="120"
              aria-label="Note for ${escapeHtml(product.title)}"
              data-wish-note="${escapeHtml(product.handle)}"
            >
            ${
              currentCollection?.kind === "wishlist"
                ? `<button
              type="button"
              class="forma-wish-detail__wanted${product.priority === "high" ? " is-on" : ""}"
              data-wish-priority="${escapeHtml(product.handle)}"
              aria-pressed="${product.priority === "high"}"
            >
              <span aria-hidden="true">${product.priority === "high" ? "★" : "☆"}</span>
              <span>Most wanted</span>
            </button>`
                : ""
            }
          </div>
          <button
            type="button"
            class="forma-wish-detail__remove"
            data-wish-product-remove="${escapeHtml(product.handle)}"
            aria-label="Remove ${escapeHtml(product.title)}"
          >
            Remove
          </button>`
          }

        </div>

      </article>
    `;
  }

  /* ----------------------------------------------------------
     RENDER
  ---------------------------------------------------------- */

  /* "Mira's birthday is in 12 days · 12 April" */
  const OCCASION_NAMES = { birthday: "birthday", wedding: "wedding", christmas: "Christmas" };

  function renderCountdown(collection, { owner = "", isOwner = false } = {}) {
    const element = section.querySelector("[data-wish-detail-countdown]");
    if (!element) return null;

    const left =
      collection.kind === "wishlist" ? wishlist()?.countdown?.(collection.occasionDate) : null;

    if (!left) {
      element.hidden = true;
      return null;
    }

    const name = OCCASION_NAMES[collection.occasion] || "";
    let subject;
    if (name === "Christmas") subject = "Christmas";
    else if (name && isOwner) subject = `Your ${name}`;
    else if (name && owner) subject = `${owner}’s ${name}`;
    else if (name) subject = `The ${name}`;
    else subject = "The day";

    element.innerHTML = `
      <span class="forma-wish-detail__countdown-days">${escapeHtml(subject)} is ${escapeHtml(left.label)}</span>
      <span class="forma-wish-detail__countdown-date">${escapeHtml(left.dateLabel)}</span>`;
    element.classList.toggle("is-soon", left.soon);
    element.hidden = false;
    return left;
  }

  function kindLabel(collection) {
    if (collection.kind === "wishlist") {
      const occasion =
        collection.occasion && collection.occasion !== "other"
          ? ` · ${formatOccasion(collection.occasion)}`
          : "";

      return `Wish list${occasion}`;
    }

    return "My collection";
  }

  /* Live price and stock from the store, kept current by the brand feed */
  function refreshLiveData() {
    const cards = [...productsGrid.querySelectorAll("[data-wish-product-handle]")];
    const figures = cards.map(async card => {
        const handle = card.dataset.wishProductHandle;

        try {
          const response = await fetch(
            `/products/${encodeURIComponent(handle)}.js`,
            { headers: { Accept: "application/json" } }
          );

          if (!response.ok) {
            const status = card.querySelector("[data-wish-product-status]");
            status.textContent = "No longer available";
            status.hidden = false;
            card.classList.add("is-unavailable");
            return { gone: true };
          }

          const product = await response.json();
          card.dataset.productId = product.id;
          if (signedIn() && window.Forma?.savedProducts?.isSaved?.(product.id)) markSaved(card);
          const priceElement = card.querySelector("[data-wish-product-price]");
          const status = card.querySelector("[data-wish-product-status]");
          const price = Number(product.price) / 100;
          const compareAt = Number(product.compare_at_price) / 100;

          if (price) {
            priceElement.innerHTML =
              compareAt > price
                ? `${formatPrice(price)} <s>${formatPrice(compareAt)}</s>`
                : formatPrice(price);
            priceElement.hidden = false;
          }

          if (product.available === false) {
            status.textContent = "Sold out";
            status.hidden = false;
            card.classList.add("is-unavailable");
          } else if (compareAt > price) {
            status.textContent = "Reduced";
            status.hidden = false;
          }

          return { price, reduced: compareAt > price, soldOut: product.available === false };
        } catch (error) {
          /* Keep the saved price */
          return { price: Number(card.dataset.savedPrice) || 0 };
        }
      });

    return Promise.all(figures);
  }

  function renderCollage(products) {
    const collage = section.querySelector("[data-wish-detail-collage]");
    if (!collage) return;
    const images = products.map(product => product.image).filter(Boolean).slice(0, 3);
    if (!images.length) {
      collage.hidden = true;
      return;
    }
    collage.innerHTML = images
      .map(src => `<span><img src="${escapeHtml(src)}" alt="" loading="eager"></span>`)
      .join("");
    collage.dataset.count = images.length;
    collage.hidden = false;
    /* Beside the title on wide screens, above it on phones */
    section.querySelector(".forma-wish-detail__header")?.appendChild(collage);
  }

  /* Most wanted first on wish lists, otherwise the order they were added */
  function ordered(collection) {
    const products = [...collection.products];
    if (collection.kind !== "wishlist") return products;
    return products.sort((a, b) => (b.priority === "high") - (a.priority === "high"));
  }

  function renderStats(results) {
    const value = section.querySelector("[data-wish-detail-value]");
    const reduced = section.querySelector("[data-wish-detail-reduced]");
    const live = results.filter(result => result && !result.gone);
    const total = live.reduce((sum, result) => sum + (result.price || 0), 0);
    if (value) value.textContent = total ? formatPrice(total) : "–";
    if (reduced) reduced.textContent = String(live.filter(result => result.reduced).length);

    const soldOut = live.filter(result => result.soldOut).length;
    const summary = section.querySelector("[data-wish-detail-summary]");
    if (summary) {
      summary.textContent = soldOut ? `${soldOut} sold out` : "";
      summary.hidden = !soldOut;
    }
  }

  const signedIn = () =>
    /^\d+$/.test(
      document.querySelector("script[data-customer-id]")?.dataset.customerId || ""
    );

  const saveModal = section.querySelector("[data-wish-save-modal]");
  let sharedOwner = "";

  function markSaved(card) {
    const button = card.querySelector("[data-wish-save]");
    if (!button) return;
    button.setAttribute("aria-pressed", "true");
    button.classList.add("is-saved");
    button.firstElementChild.textContent = "♥";
    button.querySelector("[data-wish-save-label]").textContent = "In your desires";
  }

  async function productId(card) {
    if (card.dataset.productId) return card.dataset.productId;
    try {
      const response = await fetch(`/products/${encodeURIComponent(card.dataset.wishProductHandle)}.js`);
      if (!response.ok) return "";
      const product = await response.json();
      card.dataset.productId = product.id;
      return String(product.id);
    } catch (error) {
      return "";
    }
  }

  /* A visitor saves a piece from someone's collection */
  productsGrid.addEventListener("click", async event => {
    const button = event.target.closest("[data-wish-save]");
    if (!button || button.classList.contains("is-saved")) return;

    const card = button.closest("[data-wish-product-handle]");
    const handle = card.dataset.wishProductHandle;
    const id = await productId(card);

    if (signedIn()) {
      if (!id || !window.Forma?.savedProducts) return;
      window.Forma.savedProducts.add(id, handle);
      markSaved(card);
      window.Forma.toast?.success?.("Saved to My Desires");
      return;
    }

    /* Guests: keep it until their Forma exists, then it is saved for them.
       The key does not start with forma_, so signing in does not clear it. */
    try {
      localStorage.setItem(
        "pendingFormaSave",
        JSON.stringify({ id, handle, from: sharedOwner, at: Date.now() })
      );
    } catch (error) {
      /* Private mode without storage: the prompt still works */
    }

    const piece = saveModal?.querySelector("[data-wish-save-piece]");
    if (piece) {
      const image = card.querySelector(".forma-wish-detail__product-image img");
      const brand = card.querySelector(".forma-wish-detail__product-brand")?.textContent.trim() || "";
      const title = card.querySelector(".forma-wish-detail__product-title")?.textContent.trim() || "";
      piece.innerHTML = `
        ${image ? `<img src="${escapeHtml(image.src)}" alt="">` : ""}
        <span><small>${escapeHtml(brand)}</small>${escapeHtml(title)}</span>`;
    }

    openModal(saveModal);
  });

  /* ----------------------------------------------------------
     RESERVATIONS ("I'll get this", wish lists only)
     The app keeps them on the owner's account, but never shows
     them to the owner. Here a visitor sees what is still free.
  ---------------------------------------------------------- */

  const reserveModal = section.querySelector("[data-wish-reserve-modal]");
  let canReserve = false;

  function renderReserve(card, reservation) {
    const box = card.querySelector("[data-wish-reserve]");
    if (!box) return;

    const mine = Boolean(reservation?.mine);
    const status = reservation ? reservation.status : "open";
    card.dataset.reservation = reservation ? `${mine ? "mine" : "other"}-${status}` : "open";
    card.classList.toggle("is-taken", Boolean(reservation) && !mine);
    card.classList.toggle("is-mine", mine);

    if (!reservation) {
      box.innerHTML = `
        <button type="button" class="forma-wish-reserve__claim" data-reserve="reserve">
          I’ll get this
        </button>`;
    } else if (mine && status === "reserved" && card.dataset.askBought === "1") {
      box.innerHTML = `
        <div class="forma-wish-reserve__ask">
          <p>Did you buy it?</p>
          <div class="forma-wish-reserve__ask-row">
            <button type="button" data-reserve="bought">Yes, bought it</button>
            <button type="button" data-reserve-later>Not yet</button>
          </div>
        </div>`;
    } else if (mine && status === "reserved") {
      const brandUrl = card.dataset.brandUrl || "";
      const brand = card.querySelector(".forma-wish-detail__product-brand")?.textContent.trim() || "the brand";
      box.innerHTML = `
        <p class="forma-wish-reserve__state is-mine"><span aria-hidden="true">✓</span> You’re getting this</p>
        ${
          brandUrl
            ? `<a class="forma-wish-reserve__buy" href="${escapeHtml(brandUrl)}" target="_blank" rel="noopener sponsored" data-reserve-buy>
          Buy at ${escapeHtml(brand)} <span aria-hidden="true">↗</span>
        </a>`
            : ""
        }
        <div class="forma-wish-reserve__row">
          <button type="button" data-reserve="bought">Mark as bought</button>
          <button type="button" data-reserve="release">Release</button>
        </div>`;
    } else if (mine) {
      box.innerHTML = `
        <p class="forma-wish-reserve__state is-mine"><span aria-hidden="true">✓</span> You bought this</p>
        <div class="forma-wish-reserve__row">
          <button type="button" data-reserve="release">Undo</button>
        </div>`;
    } else {
      box.innerHTML = `
        <p class="forma-wish-reserve__state">${status === "bought" ? "Already bought" : "Reserved by someone"}</p>`;
    }
  }

  function renderTaken() {
    const note = section.querySelector("[data-wish-reserve-taken]");
    if (!note) return;
    const cards = [...productsGrid.querySelectorAll("[data-wish-reserve]")];
    const taken = cards.filter(box => box.closest("[data-reservation]")?.dataset.reservation !== "open").length;
    note.textContent = taken
      ? `${taken} of ${cards.length} ${cards.length === 1 ? "piece is" : "pieces are"} already taken.`
      : "Nothing is taken yet.";
  }

  async function reserve(card, action) {
    const handle = card.dataset.wishProductHandle;
    const box = card.querySelector("[data-wish-reserve]");
    box?.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    let response = null;
    let body = {};

    try {
      response = await fetch("/apps/forma/shared", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ m: shared.member, s: shared.shareId, handle, action })
      });
      body = await response.json().catch(() => ({}));
    } catch (error) {
      response = null;
    }

    if (response?.ok) {
      delete card.dataset.askBought;
      renderReserve(card, body.reservation || null);
      renderTaken();
      const who = sharedOwner || "They";
      const messages = {
        reserve: `Reserved for you. ${who} won’t see who, or that it’s taken.`,
        bought: body.points ? `Marked as bought. +${body.points} Passport points.` : "Marked as bought. Nice choice.",
        release: "Released. Someone else can get it now."
      };
      notifySuccess(messages[action]);
      return true;
    }

    if (response?.status === 409 && body.error === "already_reserved") {
      renderReserve(card, { status: body.status || "reserved", mine: false });
      renderTaken();
      window.Forma?.toast?.info?.("Someone just reserved this one. Pick another piece?");
      return false;
    }

    if (response?.status === 401) {
      openReserveModal(card);
    } else {
      window.Forma?.toast?.info?.("We could not save that. Please try again.");
    }

    box?.querySelectorAll("button").forEach(button => {
      button.disabled = false;
    });
    return false;
  }

  function openReserveModal(card) {
    /* Kept until they are back here signed in, then it is reserved for them.
       The key does not start with forma_, so signing in does not clear it. */
    try {
      localStorage.setItem(
        "pendingFormaReserve",
        JSON.stringify({
          m: shared.member,
          s: shared.shareId,
          handle: card.dataset.wishProductHandle,
          back: location.pathname + location.search,
          at: Date.now()
        })
      );
    } catch (error) {
      /* Private mode without storage: they can tap again after signing in */
    }

    const piece = reserveModal?.querySelector("[data-wish-save-piece]");
    if (piece) {
      const image = card.querySelector(".forma-wish-detail__product-image img");
      const brand = card.querySelector(".forma-wish-detail__product-brand")?.textContent.trim() || "";
      const title = card.querySelector(".forma-wish-detail__product-title")?.textContent.trim() || "";
      piece.innerHTML = `
        ${image ? `<img src="${escapeHtml(image.src)}" alt="">` : ""}
        <span><small>${escapeHtml(brand)}</small>${escapeHtml(title)}</span>`;
    }

    const who = reserveModal?.querySelector("[data-wish-reserve-owner]");
    if (who) who.textContent = sharedOwner || "The owner";

    openModal(reserveModal);
  }

  /* Buying happens on the brand's own site. When they come back, ask once. */
  const BUY_KEY = "formaGiftBuying";

  productsGrid.addEventListener("click", event => {
    const buy = event.target.closest("[data-reserve-buy]");
    if (buy) {
      const card = buy.closest("[data-wish-product-handle]");
      try {
        sessionStorage.setItem(BUY_KEY, card.dataset.wishProductHandle);
      } catch (error) {
        /* ignore */
      }
      return;
    }

    const later = event.target.closest("[data-reserve-later]");
    if (later) {
      const card = later.closest("[data-wish-product-handle]");
      delete card.dataset.askBought;
      renderReserve(card, { status: "reserved", mine: true });
    }
  });

  function askIfBought() {
    if (document.visibilityState === "hidden") return;
    let handle = "";
    try {
      handle = sessionStorage.getItem(BUY_KEY) || "";
      sessionStorage.removeItem(BUY_KEY);
    } catch (error) {
      handle = "";
    }
    if (!handle) return;
    const card = [...productsGrid.querySelectorAll("[data-wish-product-handle]")].find(
      element => element.dataset.wishProductHandle === handle
    );
    if (!card || card.dataset.reservation !== "mine-reserved") return;
    card.dataset.askBought = "1";
    renderReserve(card, { status: "reserved", mine: true });
  }

  document.addEventListener("visibilitychange", askIfBought);
  window.addEventListener("pageshow", askIfBought);

  productsGrid.addEventListener("click", event => {
    const button = event.target.closest("[data-reserve]");
    if (!button || button.disabled) return;
    const card = button.closest("[data-wish-product-handle]");
    if (!card) return;

    if (!signedIn()) {
      openReserveModal(card);
      return;
    }

    reserve(card, button.dataset.reserve);
  });

  /* Back from signing in: finish the reservation they started */
  function applyPendingReserve() {
    let pending = null;
    try {
      pending = JSON.parse(localStorage.getItem("pendingFormaReserve") || "null");
    } catch (error) {
      pending = null;
    }
    if (!pending || pending.m !== shared.member || pending.s !== shared.shareId) return;

    localStorage.removeItem("pendingFormaReserve");
    if (Date.now() - (pending.at || 0) > 864e5) return;

    const card = [...productsGrid.querySelectorAll("[data-wish-product-handle]")].find(
      element => element.dataset.wishProductHandle === pending.handle
    );
    if (!card || card.dataset.reservation !== "open") return;

    card.scrollIntoView({ block: "center", behavior: "smooth" });
    reserve(card, "reserve");
  }

  function renderSharedExtras(collection, owner) {
    renderCollage(collection.products);

    /* One line that sums it up */
    const summary = section.querySelector("[data-wish-detail-summary]");
    if (summary && collection.products.length) {
      const brands = new Set(collection.products.map(product => product.brand).filter(Boolean)).size;
      const prices = collection.products.map(product => Number(product.price)).filter(price => price > 0);
      const parts = [
        `${collection.products.length} ${collection.products.length === 1 ? "piece" : "pieces"}`,
        brands ? `${brands} ${brands === 1 ? "brand" : "brands"}` : "",
        prices.length ? `from ${formatPrice(Math.min(...prices))}` : ""
      ].filter(Boolean);
      summary.textContent = parts.join(" · ");
      summary.hidden = false;
    }

    /* The closing invitation speaks to who is looking */
    const title = section.querySelector("[data-wish-invite-title]");
    const text = section.querySelector("[data-wish-invite-text]");
    const link = section.querySelector("[data-wish-invite-link]");

    if (signedIn()) {
      if (title) title.textContent = "Make a collection like this.";
      if (text) text.textContent = "Gather the pieces you love into your own collections and share them the same way.";
      if (link) {
        link.href = "/pages/your-forma-collections";
        link.firstChild.textContent = "Open your collections ";
      }
    } else {
      if (title && owner) title.textContent = `Like ${owner}’s taste?`;
      if (text) {
        text.textContent =
          "Make your own Forma: save the pieces you love from the brands on Forma, build collections and share them like this one. Free to join, and you start with 150 Passport points.";
      }

      /* The bar, unless the visitor hid it */
      const bar = section.querySelector("[data-wish-detail-bar]");
      let hidden = false;
      try {
        hidden = sessionStorage.getItem("formaWishBarHidden") === "1";
      } catch (error) {
        hidden = false;
      }
      if (bar && !hidden) {
        bar.hidden = false;
        section.classList.add("has-bar");
        bar.querySelector("[data-wish-bar-close]")?.addEventListener("click", () => {
          bar.hidden = true;
          section.classList.remove("has-bar");
          try {
            sessionStorage.setItem("formaWishBarHidden", "1");
          } catch (error) {
            /* ignore */
          }
        });
      }
    }
  }

  async function renderShared() {
    section.classList.add("is-shared-view");

    section
      .querySelectorAll("[data-wish-detail-owner-only]")
      .forEach(element => {
        element.hidden = true;
      });

    const back = section.querySelector("[data-wish-detail-back]");
    if (back) {
      back.href = "/";
      back.lastElementChild.textContent = "Discover Forma";
    }

    let answer = null;

    try {
      const response = await fetch(
        `/apps/forma/shared?s=${encodeURIComponent(shared.shareId)}&m=${encodeURIComponent(shared.member)}`,
        { headers: { Accept: "application/json" } }
      );

      if (response.ok) answer = await response.json();
    } catch (error) {
      answer = null;
    }

    const collection = answer?.collection;

    if (!collection) {
      const text = section.querySelector("[data-wish-detail-error-text]");
      if (text) text.textContent = "This collection is private or no longer shared.";

      section
        .querySelectorAll(".forma-wish-detail__header, .forma-wish-detail__stats")
        .forEach(element => {
          element.hidden = true;
        });

      const link = errorState?.querySelector("a");
      if (link) {
        link.href = "/";
        link.textContent = "Discover Forma";
      }

      showError();
      return;
    }

    errorState.hidden = true;

    const owner = answer.owner?.firstName || "";
    sharedOwner = owner;
    canReserve = Boolean(answer.viewer?.canReserve) && collection.kind === "wishlist";

    titleElement.textContent = collection.title;
    descriptionElement.textContent = collection.description || "";
    occasionElement.textContent = kindLabel(collection);
    countElement.textContent = collection.products.length;

    if (ownerElement && answer.viewer?.isOwner) {
      ownerElement.textContent =
        collection.kind === "wishlist"
          ? "Your wish list, as others see it. What’s been reserved stays a surprise."
          : "Your collection, as others see it.";
      ownerElement.hidden = false;
    } else if (ownerElement && owner) {
      ownerElement.textContent =
        collection.kind === "wishlist"
          ? `${owner}’s wish list, shared with you.`
          : `A collection by ${owner}.`;
      ownerElement.hidden = false;
    }

    const left = renderCountdown(collection, { owner, isOwner: Boolean(answer.viewer?.isOwner) });

    /* Gifters: how reserving works */
    const reserveNote = section.querySelector("[data-wish-reserve-note]");
    if (reserveNote && canReserve && collection.products.length) {
      const name = reserveNote.querySelector("[data-wish-reserve-name]");
      if (name) name.textContent = owner || "They";
      const soon = reserveNote.querySelector("[data-wish-reserve-soon]");
      if (soon) soon.hidden = !(left?.soon && left.days > 0);
      const mine = reserveNote.querySelector("[data-wish-reserve-mine]");
      if (mine) mine.hidden = !signedIn();
      reserveNote.hidden = false;
    }

    document.title = `${collection.title} · Forma`;

    if (inviteElement) inviteElement.hidden = false;

    renderSharedExtras(collection, owner);

    /* A guest who joins after this counts as invited by the owner.
       Checked by the app: the account must be new and the list shared. */
    if (!signedIn() && !answer.viewer?.isOwner) {
      try {
        localStorage.setItem(
          "pendingFormaInvite",
          JSON.stringify({ m: shared.member, s: shared.shareId, at: Date.now() })
        );
      } catch (error) {
        /* ignore */
      }
    }

    if (!collection.products.length) {
      productsGrid.hidden = true;
      emptyState.hidden = true;
      return;
    }

    emptyState.hidden = true;
    productsGrid.innerHTML = ordered(collection)
      .map(product => {
        const piece = { ...product };
        if (!canReserve) delete piece.reservation;
        return createProductCard(piece, { readOnly: true });
      })
      .join("");
    productsGrid.hidden = false;

    if (canReserve) {
      const byHandle = new Map(collection.products.map(product => [product.handle, product]));
      productsGrid.querySelectorAll("[data-wish-product-handle]").forEach(card => {
        renderReserve(card, byHandle.get(card.dataset.wishProductHandle)?.reservation || null);
      });
      renderTaken();
      if (signedIn()) applyPendingReserve();
      askIfBought();
    }

    refreshLiveData();
  }

  function render() {
    if (shared) {
      renderShared();
      return;
    }

    const collectionId = getCollectionId();
    const service = wishlist();

    if (!collectionId || !service) {
      showError();
      return;
    }

    currentCollection =
      service.getById(collectionId);

    if (!currentCollection) {
      showError();
      return;
    }

    errorState.hidden = true;

    titleElement.textContent =
      currentCollection.title;

    descriptionElement.textContent =
      currentCollection.description || "";

    occasionElement.textContent =
      kindLabel(currentCollection);

    renderCountdown(currentCollection, { isOwner: true });

    countElement.textContent =
      currentCollection.products.length;

    visibilityElement.textContent =
      currentCollection.visibility === "shared"
        ? "Shared"
        : "Private";

    visibilityElement.classList.toggle(
      "is-shared",
      currentCollection.visibility === "shared"
    );

    renderCollage(currentCollection.products);

    createdElement.textContent =
      formatDate(currentCollection.createdAt);

    if (!currentCollection.products.length) {
      productsGrid.hidden = true;
      productsGrid.innerHTML = "";
      emptyState.hidden = false;
      renderStats([]);
      return;
    }

    emptyState.hidden = true;

    productsGrid.innerHTML =
      ordered(currentCollection)
        .map(product => createProductCard(product))
        .join("");

    productsGrid.hidden = false;

    refreshLiveData().then(renderStats);
  }

  function showError() {
    currentCollection = null;

    if (productsGrid) {
      productsGrid.hidden = true;
    }

    if (emptyState) {
      emptyState.hidden = true;
    }

    if (errorState) {
      errorState.hidden = false;
    }
  }

  /* ----------------------------------------------------------
     REMOVE PRODUCT
  ---------------------------------------------------------- */

  productsGrid.addEventListener(
    "click",
    function (event) {
      const button = event.target.closest(
        "[data-wish-product-remove]"
      );

      if (!button || !currentCollection) {
        return;
      }

      const productHandle =
        button.dataset.wishProductRemove;

      wishlist().removeProduct(
        currentCollection.id,
        productHandle
      );

      render();

      notifySuccess(
        "Product removed from collection"
      );
    }
  );

  /* ----------------------------------------------------------
     EDIT COLLECTION
  ---------------------------------------------------------- */

  editButton?.addEventListener(
    "click",
    function () {
      if (!currentCollection || !editModal) {
        return;
      }

      editTitle.value =
        currentCollection.title || "";

      editDescription.value =
        currentCollection.description || "";

      editOccasion.value =
        currentCollection.occasion || "other";

      editVisibility.forEach(radio => {
        radio.checked =
          radio.value === currentCollection.visibility;
      });

      editKind.forEach(radio => {
        radio.checked =
          radio.value === currentCollection.kind;
      });

      if (editDate) editDate.value = currentCollection.occasionDate || "";
      syncEditDate();

      if (editError) {
        editError.hidden = true;
        editError.textContent = "";
      }

      openModal(editModal);
    }
  );

  const editDate = section.querySelector("[data-wish-edit-occasion-date]");

  /* The date only matters for wish lists */
  function syncEditDate() {
    const field = editDate?.closest("[data-wish-date-field]");
    if (!field) return;
    field.hidden = editKind.find(radio => radio.checked)?.value !== "wishlist";
  }

  editKind.forEach(radio => radio.addEventListener("change", syncEditDate));

  editForm?.addEventListener(
    "submit",
    function (event) {
      event.preventDefault();

      if (!currentCollection) return;

      const title = editTitle.value.trim();

      const description =
        editDescription.value.trim();

      const occasion =
        editOccasion.value;

      const selectedVisibility =
        editVisibility.find(
          radio => radio.checked
        );

      const visibility =
        selectedVisibility?.value || "private";

      const kind =
        editKind.find(radio => radio.checked)?.value ||
        currentCollection.kind;

      if (!title) {
        showEditError(
          "Please enter a collection name."
        );

        editTitle.focus();
        return;
      }

      const occasionDate =
        kind === "wishlist" ? editDate?.value || "" : currentCollection.occasionDate || "";

      const updatedCollection =
        wishlist().update(
          currentCollection.id,
          {
            title,
            description,
            occasion,
            occasionDate,
            visibility,
            kind
          }
        );

      if (!updatedCollection) {
        showEditError(
          "The collection could not be updated. Please try again."
        );

        return;
      }

      closeModal();
      render();

      notifySuccess(
        "Collection updated"
      );
    }
  );

  /* ----------------------------------------------------------
     DELETE COLLECTION
  ---------------------------------------------------------- */

  deleteButton?.addEventListener(
    "click",
    function () {
      if (!currentCollection || !deleteModal) {
        return;
      }

      deleteName.textContent =
        currentCollection.title;

      openModal(deleteModal);
    }
  );

  confirmDeleteButton?.addEventListener(
    "click",
    function () {
      if (!currentCollection) return;

      const collectionId =
        currentCollection.id;

      wishlist().remove(collectionId);

      closeModal();

      notifySuccess(
        "Collection deleted"
      );

      window.location.href =
        "/pages/your-forma-collections";
    }
  );

  /* ----------------------------------------------------------
     SHARE COLLECTION
  ---------------------------------------------------------- */

  /* ----------------------------------------------------------
     SHARE: a pop-up with the link and the apps people use
  ---------------------------------------------------------- */

  const shareModal = section.querySelector("[data-wish-share-modal]");
  const share = shareModal && {
    title: shareModal.querySelector("[data-wish-share-title]"),
    eyebrow: shareModal.querySelector("[data-wish-share-eyebrow]"),
    privateStep: shareModal.querySelector("[data-wish-share-private]"),
    ready: shareModal.querySelector("[data-wish-share-ready]"),
    url: shareModal.querySelector("[data-wish-share-url]"),
    copy: shareModal.querySelector("[data-wish-share-copy]"),
    status: shareModal.querySelector("[data-wish-share-status]"),
    native: shareModal.querySelector("[data-wish-share-native]"),
    channels: shareModal.querySelectorAll("[data-wish-share-channel]")
  };

  const isTouch = window.matchMedia?.("(pointer: coarse)").matches;

  function shareMessage(collection) {
    return collection.kind === "wishlist"
      ? `Here is my wish list on Forma: ${collection.title}`
      : `Have a look at my collection on Forma: ${collection.title}`;
  }

  function channelHref(channel, url, message) {
    const text = encodeURIComponent(`${message}\n${url}`);
    const link = encodeURIComponent(url);

    switch (channel) {
      case "sms":
        return `sms:?&body=${text}`;
      case "messenger":
        return `fb-messenger://share/?link=${link}`;
      case "whatsapp":
        return `https://wa.me/?text=${text}`;
      case "mail":
        return `mailto:?subject=${encodeURIComponent(message)}&body=${text}`;
      case "facebook":
        return `https://www.facebook.com/sharer/sharer.php?u=${link}`;
      case "pinterest":
        return `https://www.pinterest.com/pin/create/button/?url=${link}&description=${encodeURIComponent(message)}`;
      default:
        return "#";
    }
  }

  function setShareStatus(message) {
    if (share.status) share.status.textContent = message;
  }

  /* Store the shared version on the account, so the link works for others */
  async function saveForSharing() {
    const sync = window.Forma?.memberSync?.syncNow;
    if (!sync) return;

    setShareStatus("Saving your collection so the link works…");
    const saved = await sync();

    setShareStatus(
      saved
        ? "Ready. Anyone with the link can see it."
        : "Could not save just now. The link works as soon as your collection is saved, usually within a minute."
    );
  }

  function renderShare() {
    if (!currentCollection || !share) return;

    const isWishlist = currentCollection.kind === "wishlist";
    share.eyebrow.textContent = isWishlist ? "Share your wish list" : "Share your collection";
    share.title.textContent = currentCollection.title;

    const isShared = currentCollection.visibility === "shared";
    share.privateStep.hidden = isShared;
    share.ready.hidden = !isShared;
    if (!isShared) return;

    const url = wishlist().shareUrl?.(currentCollection) || "";
    const message = shareMessage(currentCollection);

    share.url.value = url;
    share.copy.textContent = "Copy link";

    share.channels.forEach(link => {
      const channel = link.dataset.wishShareChannel;
      link.href = channelHref(channel, url, message);
      /* Messenger opens the app, so only offer it on phones */
      if (channel === "messenger") link.hidden = !isTouch;
    });

    share.native.hidden = !navigator.share;
  }

  function openShare() {
    if (!currentCollection || !share) return;

    if (!wishlist().shareUrl?.(currentCollection)) {
      notifySuccess("Sign in to share your collection.");
      return;
    }

    renderShare();
    openModal(shareModal);

    if (currentCollection.visibility === "shared") saveForSharing();
  }

  shareButton?.addEventListener("click", openShare);

  shareModal?.querySelector("[data-wish-share-open-up]")?.addEventListener("click", () => {
    currentCollection =
      wishlist().update(currentCollection.id, { visibility: "shared" }) || currentCollection;
    render();
    renderShare();
    saveForSharing();
    share.copy?.focus();
  });

  shareModal?.querySelector("[data-wish-share-close-up]")?.addEventListener("click", () => {
    currentCollection =
      wishlist().update(currentCollection.id, { visibility: "private" }) || currentCollection;
    render();
    closeModal();
    window.Forma?.memberSync?.syncNow?.();
    notifySuccess("Your collection is private again. The link no longer works.");
  });

  share?.copy?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(share.url.value);
      share.copy.textContent = "Copied";
    } catch (error) {
      share.url.focus();
      share.url.select();
    }
  });

  share?.native?.addEventListener("click", async () => {
    try {
      await navigator.share({
        title: currentCollection.title,
        text: shareMessage(currentCollection),
        url: share.url.value
      });
    } catch (error) {
      /* The person closed the share sheet */
    }
  });

  /* ----------------------------------------------------------
     NOTES AND MOST WANTED (owner)
  ---------------------------------------------------------- */

  productsGrid.addEventListener("change", event => {
    const input = event.target.closest("[data-wish-note]");
    if (!input || !currentCollection) return;
    wishlist().updateProduct(currentCollection.id, input.dataset.wishNote, { note: input.value });
    notifySuccess(input.value.trim() ? "Note saved" : "Note removed");
  });

  productsGrid.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.matches("[data-wish-note]")) event.target.blur();
  });

  productsGrid.addEventListener("click", event => {
    const button = event.target.closest("[data-wish-priority]");
    if (!button || !currentCollection) return;
    const product = currentCollection.products.find(item => item.handle === button.dataset.wishPriority);
    if (!product) return;
    wishlist().updateProduct(currentCollection.id, product.handle, {
      priority: product.priority === "high" ? "normal" : "high"
    });
  });

  /* The ⋯ menu keeps Delete out of the way */
  const moreButton = section.querySelector("[data-wish-detail-more]");
  const moreMenu = section.querySelector("[data-wish-detail-menu]");

  function setMenu(open) {
    if (!moreMenu || !moreButton) return;
    moreMenu.hidden = !open;
    moreButton.setAttribute("aria-expanded", String(open));
  }

  moreButton?.addEventListener("click", event => {
    event.stopPropagation();
    setMenu(moreMenu.hidden);
  });

  document.addEventListener("click", event => {
    if (moreMenu && !moreMenu.hidden && !event.target.closest(".forma-wish-detail__more")) setMenu(false);
  });

  deleteButton?.addEventListener("click", () => setMenu(false));

  if (section.querySelector("[data-yf-frame]")) section.classList.add("has-frame");

  /* ----------------------------------------------------------
     UPDATE LISTENERS
  ---------------------------------------------------------- */

  window.addEventListener(
    "forma:wishlists-updated",
    render
  );

  window.Forma?.events?.on?.(
    "forma:wishlists-updated",
    render
  );

  /* ----------------------------------------------------------
     INITIALIZE
  ---------------------------------------------------------- */

  render();

  console.info(
    "[Forma Wish Collection Page] Ready"
  );

})();
