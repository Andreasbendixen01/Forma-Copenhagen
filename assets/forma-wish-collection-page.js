
/* ==========================================================
   FORMA — WISH COLLECTION DETAIL PAGE
   ========================================================== */

(function () {
  "use strict";

  const section = document.querySelector(
    "[data-forma-wish-detail]"
  );

  if (!section) return;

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

  let currentCollection = null;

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
    const price = Number(value);

    if (!Number.isFinite(price)) return "";

    return new Intl.NumberFormat(
      "da-DK",
      {
        style: "currency",
        currency: "DKK",
        maximumFractionDigits: 0
      }
    ).format(price);
  }

  /* ----------------------------------------------------------
     PRODUCT CARD
  ---------------------------------------------------------- */

  function createProductCard(product) {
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

    return `
      <article
        class="forma-wish-detail__product"
        data-wish-product-handle="${escapeHtml(product.handle)}"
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

            <p class="forma-wish-detail__product-price">
              ${formatPrice(product.price)}
            </p>
          </div>

          <button
            type="button"
            class="forma-wish-detail__remove"
            data-wish-product-remove="${escapeHtml(product.handle)}"
            aria-label="Remove ${escapeHtml(product.title)}"
          >
            Remove
          </button>

        </div>

      </article>
    `;
  }

  /* ----------------------------------------------------------
     RENDER
  ---------------------------------------------------------- */

  function render() {
    const collectionId = getCollectionId();

    if (!collectionId || !window.Forma?.wishlists) {
      showError();
      return;
    }

    currentCollection =
      window.Forma.wishlists.getById(
        collectionId
      );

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
      formatOccasion(currentCollection.occasion);

    countElement.textContent =
      currentCollection.products.length;

    visibilityElement.textContent =
      currentCollection.visibility === "shared"
        ? "Shareable"
        : "Private";

    createdElement.textContent =
      formatDate(currentCollection.createdAt);

    if (!currentCollection.products.length) {
      productsGrid.hidden = true;
      productsGrid.innerHTML = "";
      emptyState.hidden = false;
      return;
    }

    emptyState.hidden = true;

    productsGrid.innerHTML =
      currentCollection.products
        .map(createProductCard)
        .join("");

    productsGrid.hidden = false;
  }

  function showError() {
    currentCollection = null;

    productsGrid.hidden = true;
    emptyState.hidden = true;
    errorState.hidden = false;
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

      window.Forma.wishlists.removeProduct(
        currentCollection.id,
        productHandle
      );

      render();

      window.Forma?.toast?.success?.(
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
      if (!currentCollection) return;

      const newTitle = window.prompt(
        "Collection name",
        currentCollection.title
      );

      if (newTitle === null) return;

      const trimmedTitle = newTitle.trim();

      if (!trimmedTitle) {
        window.alert(
          "Please enter a collection name."
        );
        return;
      }

      window.Forma.wishlists.update(
        currentCollection.id,
        {
          title: trimmedTitle
        }
      );

      render();
    }
  );

  /* ----------------------------------------------------------
     SHARE COLLECTION
  ---------------------------------------------------------- */

  shareButton?.addEventListener(
    "click",
    async function () {
      if (!currentCollection) return;

      if (currentCollection.visibility !== "shared") {
        window.alert(
          "This collection is private. Change its visibility before sharing."
        );
        return;
      }

      const shareUrl =
        `${window.location.origin}/pages/wish-collection?share=${encodeURIComponent(currentCollection.shareId)}`;

      try {
        await navigator.clipboard.writeText(
          shareUrl
        );

        window.Forma?.toast?.success?.(
          "Collection link copied"
        );
      } catch (error) {
        window.prompt(
          "Copy your collection link:",
          shareUrl
        );
      }
    }
  );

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
