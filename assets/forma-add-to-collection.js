
/* ==========================================================
   FORMA — ADD TO COLLECTION
   Product page collection integration
   ========================================================== */

(() => {
  "use strict";

  if (window.formaAddToCollectionInitialized) return;
  window.formaAddToCollectionInitialized = true;

  const SELECTOR = "[data-forma-add-collection-open]";

  let activeProduct = null;
  let modal = null;

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  function getProduct(button) {
    return {
      id: button.dataset.productId,
      handle: button.dataset.productHandle,
      title: button.dataset.productTitle,
      vendor: button.dataset.productVendor,
      url: button.dataset.productUrl,
      image: button.dataset.productImage,
      price: Number(button.dataset.productPrice) || 0
    };
  }

  function getCollections() {
    return window.Forma?.wishlists?.getAll?.() || [];
  }

  function createModal() {
    if (modal) return modal;

    modal = document.createElement("div");
    modal.className = "forma-collection-modal";
    modal.setAttribute("data-forma-collection-modal", "");
    modal.setAttribute("aria-hidden", "true");

    modal.innerHTML = `
      <div class="forma-collection-modal__backdrop"
           data-forma-modal-close></div>

      <div class="forma-collection-modal__dialog"
           role="dialog"
           aria-modal="true"
           aria-labelledby="forma-collection-modal-title">

        <button type="button"
                class="forma-collection-modal__close"
                data-forma-modal-close
                aria-label="Close">
          &times;
        </button>

        <p class="forma-collection-modal__eyebrow">
          YOUR FORMA
        </p>

        <h2 id="forma-collection-modal-title">
          Add to Collection
        </h2>

        <p class="forma-collection-modal__description">
          Choose where you would like to save this piece.
        </p>

        <div class="forma-collection-modal__product"
             data-forma-modal-product></div>

        <div class="forma-collection-modal__collections"
             data-forma-modal-collections></div>

        <div class="forma-collection-modal__create">
          <button type="button"
                  class="forma-collection-modal__create-toggle"
                  data-forma-create-toggle>
            + Create a new collection
          </button>

          <div class="forma-collection-modal__create-form"
               data-forma-create-form
               hidden>
            <input type="text"
                   maxlength="60"
                   placeholder="Collection name"
                   aria-label="Collection name"
                   data-forma-new-collection-name>

            <button type="button"
                    data-forma-create-submit>
              Create collection
            </button>
          </div>
        </div>

        <p class="forma-collection-modal__feedback"
           data-forma-modal-feedback
           role="status"
           aria-live="polite"></p>

        <button type="button"
                class="forma-collection-modal__submit"
                data-forma-modal-submit>
          Add to selected collections
        </button>

      </div>
    `;

    document.body.appendChild(modal);
    addModalStyles();

    modal.addEventListener("click", handleModalClick);

    return modal;
  }

  function addModalStyles() {
    if (document.getElementById("forma-add-collection-styles")) return;

    const style = document.createElement("style");
    style.id = "forma-add-collection-styles";

    style.textContent = `
      .forma-add-collection {
        margin: 0;
      }

      .forma-add-collection__button {
        display: flex;
        align-items: center;
        gap: 13px;
        width: 100%;
        padding: 14px 18px;
        border: 1px solid #e2e2e2;
        background: transparent;
        color: inherit;
        text-align: left;
        cursor: pointer;
        transition: background .2s ease;
      }

      .forma-add-collection__button:hover {
        background: #fafafa;
      }

      .forma-add-collection__icon {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 35px;
        height: 35px;
        flex: 0 0 35px;
        border: 1px solid rgba(30,30,28,.25);
        border-radius: 50%;
      }

      .forma-add-collection__icon {
        transition: background-color .25s ease, border-color .25s ease, color .25s ease;
      }

      .forma-add-collection__button.is-added .forma-add-collection__icon {
        background: #22221f;
        border-color: #22221f;
        color: #fff;
      }

      .forma-add-collection__button.is-just-added .forma-add-collection__icon {
        animation: forma-add-collection-pop .35s ease;
      }

      @keyframes forma-add-collection-pop {
        0% { transform: scale(1); }
        50% { transform: scale(1.12); }
        100% { transform: scale(1); }
      }

      .forma-add-collection__copy {
        display: flex;
        flex: 1;
        min-width: 0;
        flex-direction: column;
        gap: 3px;
      }

      .forma-add-collection__title {
        font-size: 12px;
        font-weight: 400;
        letter-spacing: .05em;
        text-transform: uppercase;
      }

      .forma-add-collection__subtitle {
        font-size: 12px;
        line-height: 1.45;
        opacity: .72;
      }

      .forma-add-collection__arrow {
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .forma-collection-modal {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }

      .forma-collection-modal.is-open {
        display: flex;
      }

      .forma-collection-modal__backdrop {
        position: absolute;
        inset: 0;
        background: rgba(0,0,0,.42);
      }

      .forma-collection-modal__dialog {
        position: relative;
        z-index: 1;
        width: 100%;
        max-width: 480px;
        max-height: 85vh;
        overflow-y: auto;
        padding: 38px;
        background: #fff;
        color: #22221f;
        box-shadow: 0 15px 60px rgba(0,0,0,.12);
      }

      .forma-collection-modal__close {
        position: absolute;
        top: 14px;
        right: 18px;
        padding: 0;
        border: 0;
        background: none;
        font-size: 28px;
        font-weight: 300;
        cursor: pointer;
      }

      .forma-collection-modal__eyebrow {
        margin: 0 0 12px;
        font-size: 10px;
        letter-spacing: .16em;
      }

      .forma-collection-modal__dialog h2 {
        margin: 0;
        font-size: 25px;
        font-weight: 400;
        letter-spacing: -.04em;
      }

      .forma-collection-modal__description {
        margin: 9px 0 22px;
        font-size: 13px;
        line-height: 1.5;
        color: #777;
      }

      .forma-collection-modal__product {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 13px 0;
        border-top: 1px solid #e7e7e7;
        border-bottom: 1px solid #e7e7e7;
      }

      .forma-collection-modal__product img {
        width: 58px;
        height: 68px;
        object-fit: cover;
      }

      .forma-collection-modal__product-title {
        font-size: 12px;
        line-height: 1.5;
      }

      .forma-collection-modal__product-brand {
        margin-top: 3px;
        font-size: 11px;
        color: #777;
      }

      .forma-collection-modal__collections {
        display: flex;
        flex-direction: column;
        gap: 0;
        margin-top: 12px;
      }

      .forma-collection-modal__collection {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 13px 0;
        border-bottom: 1px solid #ededed;
        cursor: pointer;
      }

      .forma-collection-modal__collection input {
        width: 16px;
        height: 16px;
        accent-color: #22221f;
      }

      .forma-collection-modal__collection-name {
        font-size: 13px;
      }

      .forma-collection-modal__collection-count {
        margin-left: auto;
        font-size: 11px;
        color: #888;
      }

      .forma-collection-modal__empty {
        padding: 20px 0;
        font-size: 13px;
        color: #777;
      }

      .forma-collection-modal__create {
        margin-top: 18px;
      }

      .forma-collection-modal__create-toggle {
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font-size: 12px;
        text-decoration: underline;
        text-underline-offset: 3px;
        cursor: pointer;
      }

      .forma-collection-modal__create-form {
        display: flex;
        gap: 8px;
        margin-top: 12px;
      }

      .forma-collection-modal__create-form[hidden] {
        display: none;
      }

      .forma-collection-modal__create-form input {
        min-width: 0;
        flex: 1;
        padding: 11px;
        border: 1px solid #ddd;
        border-radius: 0;
        font-size: 12px;
      }

      .forma-collection-modal__create-form button {
        padding: 10px 12px;
        border: 1px solid #22221f;
        background: #22221f;
        color: white;
        font-size: 11px;
        cursor: pointer;
      }

      .forma-collection-modal__feedback {
        min-height: 18px;
        margin: 12px 0 0;
        font-size: 12px;
        color: #555;
      }

      .forma-collection-modal__submit {
        width: 100%;
        margin-top: 10px;
        padding: 15px;
        border: 1px solid #22221f;
        background: #22221f;
        color: #fff;
        font-size: 11px;
        letter-spacing: .06em;
        text-transform: uppercase;
        cursor: pointer;
      }

      .forma-collection-modal__submit:hover {
        background: #44443f;
      }

      body.forma-collection-modal-open {
        overflow: hidden;
      }

      @media(max-width: 520px) {
        .forma-collection-modal {
          padding: 12px;
        }

        .forma-collection-modal__dialog {
          padding: 30px 22px;
        }

        .forma-collection-modal__create-form {
          flex-direction: column;
        }
      }
    `;

    document.head.appendChild(style);
  }

  function renderProduct() {
    const container = modal.querySelector("[data-forma-modal-product]");

    container.innerHTML = `
      ${activeProduct.image
        ? `<img src="${escapeHTML(activeProduct.image)}" alt="">`
        : ""}
      <div>
        <div class="forma-collection-modal__product-title">
          ${escapeHTML(activeProduct.title)}
        </div>
        <div class="forma-collection-modal__product-brand">
          ${escapeHTML(activeProduct.vendor)}
        </div>
      </div>
    `;
  }

  function renderCollections() {
    const container = modal.querySelector("[data-forma-modal-collections]");
    const collections = getCollections();

    if (!collections.length) {
      container.innerHTML = `
        <p class="forma-collection-modal__empty">
          You haven't created any collections yet.
          Create your first collection below.
        </p>
      `;
      return;
    }

    container.innerHTML = collections.map((collection) => {
      const alreadyAdded = (collection.products || []).some(
        product => product.handle === activeProduct.handle
      );

      return `
        <label class="forma-collection-modal__collection">
          <input
            type="checkbox"
            value="${escapeHTML(collection.id)}"
            ${alreadyAdded ? "checked" : ""}
          >
          <span class="forma-collection-modal__collection-name">
            ${escapeHTML(collection.title)}
          </span>
          <span class="forma-collection-modal__collection-count">
            ${(collection.products || []).length} pieces
          </span>
        </label>
      `;
    }).join("");
  }

  function openModal(button) {
    const service = window.Forma?.wishlists;

    if (!service || typeof service.addProduct !== "function") {
      console.error("[Forma] Wishlists service is not available.");
      return;
    }

    activeProduct = getProduct(button);

    createModal();
    renderProduct();
    renderCollections();

    modal.querySelector("[data-forma-modal-feedback]").textContent = "";
    modal.querySelector("[data-forma-create-form]").hidden = true;
    modal.querySelector("[data-forma-new-collection-name]").value = "";

    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("forma-collection-modal-open");

    modal.querySelector("[data-forma-modal-submit]").focus();
  }

  function closeModal() {
    if (!modal) return;

    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("forma-collection-modal-open");
  }

  function handleModalClick(event) {
    const target = event.target;

    if (target.closest("[data-forma-modal-close]")) {
      closeModal();
      return;
    }

    if (target.closest("[data-forma-create-toggle]")) {
      const form = modal.querySelector("[data-forma-create-form]");
      form.hidden = !form.hidden;

      if (!form.hidden) {
        modal.querySelector("[data-forma-new-collection-name]").focus();
      }
      return;
    }

    if (target.closest("[data-forma-create-submit]")) {
      createCollection();
      return;
    }

    if (target.closest("[data-forma-modal-submit]")) {
      addToSelectedCollections();
    }
  }

  function createCollection() {
    const input = modal.querySelector("[data-forma-new-collection-name]");
    const title = input.value.trim();
    const feedback = modal.querySelector("[data-forma-modal-feedback]");

    if (!title) {
      feedback.textContent = "Please enter a collection name.";
      input.focus();
      return;
    }

    const service = window.Forma.wishlists;

    try {
      const collection = service.create({ title });

      if (!collection) {
        feedback.textContent = "The collection could not be created.";
        return;
      }

      service.addProduct(collection.id, activeProduct);

      feedback.textContent = "Product added to your new collection.";

      renderCollections();
      updateButtons();
      modal.querySelector("[data-forma-create-form]").hidden = true;
      input.value = "";
    } catch (error) {
      console.error("[Forma] Could not create collection:", error);
      feedback.textContent = "Something went wrong. Please try again.";
    }
  }

  function addToSelectedCollections() {
    const service = window.Forma.wishlists;
    const feedback = modal.querySelector("[data-forma-modal-feedback]");

    const selected = [
      ...modal.querySelectorAll(
        '[data-forma-modal-collections] input[type="checkbox"]:checked'
      )
    ];

    if (!selected.length) {
      feedback.textContent = "Please select at least one collection.";
      return;
    }

    let addedCount = 0;

    selected.forEach((checkbox) => {
      const collection = service.getById(checkbox.value);

      const alreadyExists = collection?.products?.some(
        product => product.handle === activeProduct.handle
      );

      if (!alreadyExists) {
        const result = service.addProduct(checkbox.value, activeProduct);
        if (result) addedCount++;
      }
    });

    feedback.textContent = addedCount
      ? "Product added to your selected collections."
      : "This product is already in the selected collections.";

    renderCollections();
    updateButtons();
    closeModal();
  }

  const PLUS_ICON = '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>';
  const CHECK_ICON = '<path d="M5.5 12.5l4.2 4.2 8.8-9.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>';

  // Show on the button whether this product is already in one of the user's collections
  function updateButtons() {
    const collections = getCollections();

    document.querySelectorAll(SELECTOR).forEach((button) => {
      const handle = button.dataset.productHandle;
      const names = collections
        .filter((collection) => (collection.products || []).some((product) => product.handle === handle))
        .map((collection) => collection.title);

      const added = names.length > 0;
      const wasAdded = button.classList.contains("is-added");

      const svg = button.querySelector(".forma-add-collection__icon svg");
      const title = button.querySelector(".forma-add-collection__title");
      const subtitle = button.querySelector(".forma-add-collection__subtitle");

      if (subtitle && !subtitle.dataset.defaultText) {
        subtitle.dataset.defaultText = subtitle.textContent;
      }

      button.classList.toggle("is-added", added);
      if (svg) svg.innerHTML = added ? CHECK_ICON : PLUS_ICON;
      if (title) title.textContent = added ? "Added to Collection" : "Add to Collection";
      if (subtitle) {
        subtitle.textContent = added
          ? "Saved in " + names.join(", ")
          : subtitle.dataset.defaultText;
      }

      // Small pop on the icon the moment the product is added
      if (added && !wasAdded && button.dataset.formaAddedReady) {
        button.classList.remove("is-just-added");
        void button.offsetWidth;
        button.classList.add("is-just-added");
      }
      button.dataset.formaAddedReady = "1";
    });
  }

  window.addEventListener("forma:wishlists-updated", updateButtons);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", updateButtons);
  } else {
    updateButtons();
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest(SELECTOR);
    if (!button) return;

    event.preventDefault();
    openModal(button);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal?.classList.contains("is-open")) {
      closeModal();
    }
  });

  addModalStyles();
  console.info("[Forma] Add to Collection ready.");
})();
