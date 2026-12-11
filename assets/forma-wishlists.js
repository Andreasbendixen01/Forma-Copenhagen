/* ==========================================================
   FORMA — WISH COLLECTIONS
   ========================================================== */

(function () {
  "use strict";

  window.Forma = window.Forma || {};

  const STORAGE_KEY =
    "forma_wish_collections";

  function createId(prefix = "wish") {
    const randomPart =
      Math.random()
        .toString(36)
        .slice(2, 10);

    const timePart =
      Date.now()
        .toString(36);

    return `${prefix}_${timePart}_${randomPart}`;
  }

  /* 16 random characters: the share link is the only key to a shared collection */
  function createShareId() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = new Uint8Array(16);

    if (window.crypto?.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }

    return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join("");
  }

  /* "wishlist" is for others to give from; "collection" is for yourself */
  const GIFT_OCCASIONS = ["birthday", "christmas", "wedding"];

  function normalizeKind(kind, occasion) {
    if (kind === "wishlist" || kind === "collection") return kind;
    return GIFT_OCCASIONS.includes(occasion) ? "wishlist" : "collection";
  }

  /* The signed-in member, for share links (set on the sync script in theme.liquid) */
  function memberToken() {
    const id = document
      .querySelector("script[data-customer-id]")
      ?.dataset.customerId;

    return /^\d+$/.test(id || "") ? Number(id).toString(36) : "";
  }

  function shareUrl(collection) {
    const member = memberToken();
    if (!collection?.shareId || !member) return "";

    return `${window.location.origin}/pages/wish-collection?share=${encodeURIComponent(collection.shareId)}&m=${member}`;
  }

  /* The day of the occasion, as YYYY-MM-DD, or "" */
  function normalizeDate(value) {
    const text = String(value || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return "";
    const date = new Date(`${text}T12:00:00`);
    return Number.isNaN(date.getTime()) ? "" : text;
  }

  /* How far away the occasion is, for "Mira's birthday is in 12 days".
     Returns null when there is no date or it has passed. */
  function countdown(value) {
    const text = normalizeDate(value);
    if (!text) return null;

    const [year, month, day] = text.split("-").map(Number);
    const today = new Date();
    const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    const days = Math.round((Date.UTC(year, month - 1, day) - start) / 864e5);
    if (days < 0) return null;

    const date = new Date(Date.UTC(year, month - 1, day, 12));
    const dateLabel = date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      ...(year !== today.getFullYear() && days > 300 ? { year: "numeric" } : {}),
      timeZone: "UTC"
    });

    let label;
    if (days === 0) label = "today";
    else if (days === 1) label = "tomorrow";
    else if (days <= 60) label = `in ${days} days`;
    else label = `in ${Math.round(days / 30.4)} months`;

    return { days, label, dateLabel, soon: days <= 14 };
  }

  function normalizeText(value) {
    return String(value || "").trim();
  }

  function normalizeVisibility(value) {
    return value === "shared"
      ? "shared"
      : "private";
  }

  function normalizeProduct(product) {
    if (!product || typeof product !== "object") {
      return null;
    }

    const handle =
      normalizeText(product.handle);

    if (!handle) {
      return null;
    }

    return {
      id:
        product.id ||
        handle,

      handle,

      title:
        normalizeText(product.title) ||
        "Untitled product",

      brand:
        normalizeText(
          product.brand ||
          product.vendor
        ),

      image:
        normalizeText(product.image),

      price:
        Number(product.price) || 0,

      url:
        normalizeText(product.url) ||
        `/products/${handle}`,

      note:
        normalizeText(product.note),

      priority:
        product.priority ||
        "normal",

      addedAt:
        product.addedAt ||
        new Date().toISOString()
    };
  }

  function normalizeCollection(collection) {
    const products =
      Array.isArray(collection?.products)
        ? collection.products
            .map(normalizeProduct)
            .filter(Boolean)
        : [];

    return {
      id:
        normalizeText(collection?.id) ||
        createId(),

      shareId:
        normalizeText(collection?.shareId) ||
        createShareId(),

      title:
        normalizeText(collection?.title) ||
        "Untitled collection",

      description:
        normalizeText(
          collection?.description
        ),

      occasion:
        normalizeText(
          collection?.occasion
        ),

      occasionDate:
        normalizeDate(
          collection?.occasionDate
        ),

      visibility:
        normalizeVisibility(
          collection?.visibility
        ),

      kind:
        normalizeKind(
          collection?.kind,
          normalizeText(collection?.occasion)
        ),

      coverImage:
        normalizeText(
          collection?.coverImage
        ),

      products,

      createdAt:
        collection?.createdAt ||
        new Date().toISOString(),

      updatedAt:
        collection?.updatedAt ||
        new Date().toISOString()
    };
  }

  function getAll() {
    try {
      const storedValue =
        window.localStorage.getItem(
          STORAGE_KEY
        );

      if (!storedValue) {
        return [];
      }

      const parsedValue =
        JSON.parse(storedValue);

      if (!Array.isArray(parsedValue)) {
        return [];
      }

      return parsedValue.map(
        normalizeCollection
      );
    } catch (error) {
      console.warn(
        "[Forma Wish Collections] Could not read collections.",
        error
      );

      return [];
    }
  }

  function saveAll(collections) {
    const normalizedCollections =
      collections.map(
        normalizeCollection
      );

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(
        normalizedCollections
      )
    );

    const detail = {
      collections:
        normalizedCollections,

      count:
        normalizedCollections.length
    };

    window.Forma
      ?.events
      ?.emit?.(
        "forma:wishlists-updated",
        detail
      );

    window.dispatchEvent(
      new CustomEvent(
        "forma:wishlists-updated",
        {
          detail
        }
      )
    );

    return normalizedCollections;
  }

  function getById(collectionId) {
    return (
      getAll().find(
        collection =>
          collection.id ===
          collectionId
      ) || null
    );
  }

  function getByShareId(shareId) {
    const normalizedShareId =
      normalizeText(shareId)
        .toUpperCase();

    return (
      getAll().find(
        collection =>
          collection.shareId ===
          normalizedShareId
      ) || null
    );
  }

  function create(input = {}) {
    const collections = getAll();

    const collection =
      normalizeCollection({
        ...input,

        id:
          input.id ||
          createId(),

        shareId:
          input.shareId ||
          createShareId(),

        products: [],

        createdAt:
          new Date().toISOString(),

        updatedAt:
          new Date().toISOString()
      });

    collections.unshift(
      collection
    );

    saveAll(collections);

    return collection;
  }

  function update(
    collectionId,
    changes = {}
  ) {
    const collections = getAll();

    const index =
      collections.findIndex(
        collection =>
          collection.id ===
          collectionId
      );

    if (index === -1) {
      return null;
    }

    collections[index] =
      normalizeCollection({
        ...collections[index],
        ...changes,

        id:
          collections[index].id,

        shareId:
          collections[index].shareId,

        updatedAt:
          new Date().toISOString()
      });

    saveAll(collections);

    return collections[index];
  }

  function remove(collectionId) {
    const collections =
      getAll().filter(
        collection =>
          collection.id !==
          collectionId
      );

    saveAll(collections);

    return collections;
  }

  function addProduct(
    collectionId,
    product
  ) {
    const collection =
      getById(collectionId);

    const normalizedProduct =
      normalizeProduct(product);

    if (
      !collection ||
      !normalizedProduct
    ) {
      return null;
    }

    const alreadyExists =
      collection.products.some(
        item =>
          item.handle ===
          normalizedProduct.handle
      );

    if (!alreadyExists) {
      collection.products.unshift(
        normalizedProduct
      );
    }

    return update(
      collectionId,
      {
        products:
          collection.products
      }
    );
  }

  function removeProduct(
    collectionId,
    productHandle
  ) {
    const collection =
      getById(collectionId);

    if (!collection) {
      return null;
    }

    const products =
      collection.products.filter(
        product =>
          product.handle !==
          productHandle
      );

    return update(
      collectionId,
      {
        products
      }
    );
  }

  /* Note and "most wanted" on one piece */
  function updateProduct(collectionId, productHandle, changes = {}) {
    const collection = getById(collectionId);
    if (!collection) return null;

    const products = collection.products.map(product => {
      if (product.handle !== productHandle) return product;
      const next = { ...product };
      if ("note" in changes) next.note = normalizeText(changes.note).slice(0, 120);
      if ("priority" in changes) next.priority = changes.priority === "high" ? "high" : "normal";
      return next;
    });

    return update(collectionId, { products });
  }

  function count() {
    return getAll().length;
  }

  function countProducts() {
    return getAll().reduce(
      (
        total,
        collection
      ) =>
        total +
        collection.products.length,
      0
    );
  }

  function clear() {
    return saveAll([]);
  }

  /* A piece a visitor saved from a shared collection before they had a
     Forma: once they are signed in, put it in their desires. */
  function applyPendingSave() {
    let pending = null;

    try {
      pending = JSON.parse(localStorage.getItem("pendingFormaSave") || "null");
    } catch (error) {
      pending = null;
    }

    if (!pending) return;

    if (!memberToken()) return;

    localStorage.removeItem("pendingFormaSave");

    if (!pending.id || Date.now() - (pending.at || 0) > 7 * 864e5) return;

    const added = window.Forma?.savedProducts?.add?.(String(pending.id), pending.handle);

    if (added !== undefined) {
      window.Forma?.toast?.success?.(
        pending.from
          ? `Saved from ${pending.from}’s collection to your desires`
          : "Saved to your desires"
      );
    }
  }

  /* A guest tapped "I'll get this", then signed in and landed elsewhere
     (Your Forma, say). Take them back once, where it is finished. */
  function returnToPendingReserve() {
    if (!memberToken()) return;
    let pending = null;
    try {
      pending = JSON.parse(localStorage.getItem("pendingFormaReserve") || "null");
    } catch (error) {
      pending = null;
    }
    if (!pending) return;

    const fresh = Date.now() - (pending.at || 0) < 864e5;
    const back = typeof pending.back === "string" && pending.back.startsWith("/") && !pending.back.startsWith("//")
      ? pending.back
      : "";
    const here = new URLSearchParams(location.search);
    if (here.get("share") === pending.s) return;

    if (!fresh || !back || pending.redirected) {
      localStorage.removeItem("pendingFormaReserve");
      return;
    }

    pending.redirected = true;
    localStorage.setItem("pendingFormaReserve", JSON.stringify(pending));
    location.replace(back);
  }

  const safeReturn = () => {
    try {
      returnToPendingReserve();
    } catch (error) {
      /* never block the page */
    }
  };

  /* The customer id script comes later in the page, so wait for it */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", safeReturn);
  } else {
    safeReturn();
  }

  /* Wait until the member's own data has arrived, so it is merged, not replaced */
  function whenMemberReady(callback) {
    if (!memberToken()) return;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      callback();
    };
    document.addEventListener("forma:member-ready", go, { once: true });
    window.setTimeout(go, 6000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => whenMemberReady(applyPendingSave));
  } else {
    whenMemberReady(applyPendingSave);
  }

  window.Forma.wishlists = {
    getAll,
    getById,
    getByShareId,
    create,
    update,
    remove,
    addProduct,
    removeProduct,
    count,
    countProducts,
    clear,
    shareUrl,
    updateProduct,
    countdown
  };

  console.info(
    "[Forma Wish Collections] Ready"
  );
})();