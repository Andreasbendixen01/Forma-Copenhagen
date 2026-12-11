/*
|--------------------------------------------------------------------------
| FORMA ENGINE
|--------------------------------------------------------------------------
|
| Core engine for the Forma Platform.
| All modules communicate through this engine.
|
| Version: 1.0.0
|
*/

(function () {
  "use strict";

  if (window.Forma) return;

  const STORAGE_KEYS = {
    savedProducts: "forma_saved_products",
    followedBrands: "forma_followed_brands",
    recentlyViewed: "forma_recently_viewed_products"
  };

  const storage = {
    get(key, fallback = []) {
      try {
        return JSON.parse(localStorage.getItem(key)) ?? fallback;
      } catch (error) {
        console.warn("[Forma] Storage read failed:", error);
        return fallback;
      }
    },

    set(key, value) {
      localStorage.setItem(key, JSON.stringify(value));
    },

    remove(key) {
      localStorage.removeItem(key);
    }
  };

  const events = {
    emit(name, detail = {}) {
      document.dispatchEvent(
        new CustomEvent(name, { detail })
      );
    },

    on(name, callback) {
      document.addEventListener(name, callback);
    }
  };

  /* One price format for all of Forma: the shop's own money format from
     Shopify (Settings → Store details), without ",00" on whole amounts,
     so every page shows prices the same way as the product pages. */
  function formatPrice(amount) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) return "";

    const pattern = String(window.themeVariables?.settings?.moneyFormat || "{{amount_no_decimals_with_comma_separator}} kr");
    const whole = Math.abs(value - Math.round(value)) < 0.005;
    const group = (number, decimals, thousands, decimal) => {
      const [int, frac] = number.toFixed(decimals).split(".");
      return int.replace(/\B(?=(\d{3})+(?!\d))/g, thousands) + (frac && !whole ? decimal + frac : "");
    };

    return pattern
      .replace(/\{\{\s*(\w+)\s*\}\}/, (match, key) => {
        switch (key) {
          case "amount_no_decimals":
            return group(Math.round(value), 0, ",", ".");
          case "amount_with_comma_separator":
            return group(value, 2, ".", ",");
          case "amount_no_decimals_with_comma_separator":
            return group(Math.round(value), 0, ".", ",");
          case "amount_with_apostrophe_separator":
            return group(value, 2, "'", ".");
          case "amount_no_decimals_with_space_separator":
            return group(Math.round(value), 0, " ", ",");
          case "amount_with_space_separator":
            return group(value, 2, " ", ",");
          default:
            return group(value, 2, ",", ".");
        }
      })
      .replace(/<[^>]*>/g, "")
      .trim();
  }

  window.Forma = {
    formatPrice,

    version: "1.0.0",

    storage: {
      keys: STORAGE_KEYS,
      get: storage.get,
      set: storage.set,
      remove: storage.remove
    },

    events,

    user: {

      savedProducts() {
        return storage.get(STORAGE_KEYS.savedProducts);
      },

      followedBrands() {
        return storage.get(STORAGE_KEYS.followedBrands);
      },

      recentlyViewed() {
        return storage.get(STORAGE_KEYS.recentlyViewed);
      }

    }

  };

})();