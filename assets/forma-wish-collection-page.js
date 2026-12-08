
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

  let currentCollection = null;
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

    const price = formatPrice(product.price);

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

            ${
              price
                ? `
                  <p class="forma-wish-detail__product-price">
                    ${price}
                  </p>
                `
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

      if (editError) {
        editError.hidden = true;
        editError.textContent = "";
      }

      openModal(editModal);
    }
  );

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

      if (!title) {
        showEditError(
          "Please enter a collection name."
        );

        editTitle.focus();
        return;
      }

      const updatedCollection =
        wishlist().update(
          currentCollection.id,
          {
            title,
            description,
            occasion,
            visibility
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

  shareButton?.addEventListener(
    "click",
    async function () {
      if (!currentCollection) return;

      if (currentCollection.visibility !== "shared") {
        notifySuccess(
          "Change the collection visibility to Shareable before sharing."
        );

        return;
      }

      const shareUrl =
        `${window.location.origin}/pages/wish-collection?share=${encodeURIComponent(currentCollection.shareId)}`;

      try {
        await navigator.clipboard.writeText(
          shareUrl
        );

        notifySuccess(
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
