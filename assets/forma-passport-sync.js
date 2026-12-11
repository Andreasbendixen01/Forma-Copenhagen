/* ==========================================================
   FORMA — PASSPORT SYNC
   Loaded for logged-in customers on every page.

   Sends what the member has done (followed brands, saved
   pieces, collections, discoveries) to the Forma app at
   /apps/forma/passport. The app checks it, earns the points
   and saves points and level on the Shopify customer
   (metafields forma.points, forma.tier, forma.ledger).

   The answer is cached in localStorage and announced with
   the document event "forma:passport-updated".
   ========================================================== */

(function () {
  "use strict";

  const Forma = (window.Forma = window.Forma || {});
  if (Forma.passportSync) return;

  const customerId = String(document.currentScript?.dataset.customerId || "");
  if (!customerId) return;

  const ENDPOINT = `${window.Shopify?.routes?.root || "/"}apps/forma/passport`;
  const STATE_KEY = "forma_passport_state_v1";
  const META_KEY = "forma_passport_sync_v1";

  /* Sync when something changed, otherwise at most every 6 hours (keeps "Come back" days counting) */
  const REFRESH_AFTER = 6 * 60 * 60 * 1000;
  /* If the app is unreachable, wait before trying again */
  const BACKOFF = 30 * 60 * 1000;
  const MIN_GAP = 12 * 1000;

  const read = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value ?? fallback;
    } catch (error) {
      return fallback;
    }
  };

  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* storage full or blocked: the next visit will sync again */
    }
  };

  const asArray = (value) => (Array.isArray(value) ? value : []);
  const safe = (fn) => {
    try {
      return fn();
    } catch (error) {
      return undefined;
    }
  };

  const handleOf = (item) => String(item?.handle || "").trim().toLowerCase();

  /* Set on a shared list while signed out (forma-wish-collection-page.js) */
  function pendingInvite() {
    try {
      const pending = JSON.parse(localStorage.getItem(INVITE_KEY) || "null");
      if (!pending || Date.now() - (pending.at || 0) > 7 * DAY_MS) return null;
      return { m: String(pending.m || ""), s: String(pending.s || "") };
    } catch (error) {
      return null;
    }
  }

  const INVITE_KEY = "pendingFormaInvite";
  const DAY_MS = 86400000;

  function snapshot() {
    const profile = safe(() => Forma.profile?.get?.()) || {};
    const identity = profile.identity || {};
    const preferences = profile.preferences || {};
    const collections = asArray(safe(() => Forma.wishlists?.getAll?.()));
    const activity = asArray(safe(() => Forma.activity?.get?.()));

    const viewed = new Set(asArray(safe(() => Forma.recentlyViewed?.getAll?.())).map(handleOf));
    activity.forEach((entry) => {
      if (entry?.type === "product_viewed" && entry.handle) viewed.add(String(entry.handle).toLowerCase());
    });

    return {
      profileComplete: Boolean(String(identity.city || "").trim() && String(identity.birthday || "").trim()),
      tasteSet:
        Boolean(profile.onboarding?.completed) ||
        asArray(preferences.brands).length + asArray(preferences.categories).length > 0,
      brands: asArray(safe(() => Forma.followedBrands?.getAll?.())).map((brand) => ({
        handle: String(brand?.handle || ""),
        name: String(brand?.name || "")
      })),
      collections: collections.map((collection) => ({
        id: String(collection?.id || ""),
        name: String(collection?.title || "")
      })),
      saved: asArray(safe(() => Forma.savedProducts?.getAll?.())).map(handleOf),
      curated: [...new Set(collections.flatMap((collection) => asArray(collection?.products).map(handleOf)))],
      viewed: [...viewed],
      /* Shared lists earn points; the app checks them in the member data */
      shared: collections
        .filter((collection) => collection?.visibility === "shared" && asArray(collection?.products).length)
        .map((collection) => String(collection.shareId || "")),
      invitedBy: pendingInvite()
    };
  }

  /* Small stable fingerprint, so an unchanged member is not sent again */
  function fingerprint(value) {
    const text = JSON.stringify(value);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  function state() {
    const cached = read(STATE_KEY, null);
    return cached && cached.customerId === customerId ? cached.state : null;
  }

  let running = null;

  async function sync({ force = false } = {}) {
    if (running) return running;

    const meta = read(META_KEY, {});
    const sameCustomer = meta.customerId === customerId;
    const now = Date.now();

    if (sameCustomer && meta.failedAt && now - meta.failedAt < BACKOFF && !force) return state();
    if (sameCustomer && meta.at && now - meta.at < MIN_GAP) return state();

    const body = snapshot();
    const print = fingerprint(body);
    const fresh = sameCustomer && meta.print === print && now - (meta.at || 0) < REFRESH_AFTER;
    if (fresh && !force) return state();

    running = (async () => {
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(body)
        });

        if (response.status === 429) return state();
        if (!response.ok) throw new Error(`Passport sync failed (${response.status})`);

        const result = await response.json();
        if (!result?.state) throw new Error("Passport sync returned no state");

        /* The app has decided on the invite: never send it again */
        if (result.invite) {
          try {
            localStorage.removeItem(INVITE_KEY);
          } catch (error) {
            /* ignore */
          }
        }

        write(STATE_KEY, { customerId, state: result.state, at: Date.now() });
        write(META_KEY, { customerId, print, at: Date.now() });

        document.dispatchEvent(
          new CustomEvent("forma:passport-updated", {
            detail: { state: result.state, gained: asArray(result.gained) }
          })
        );

        /* Say so when sharing or a friend's list earned something */
        const gained = asArray(result.gained);
        const sum = (rule) => gained.filter((entry) => entry?.r === rule).reduce((total, entry) => total + (Number(entry.p) || 0), 0);
        if (sum("invited")) {
          Forma.toast?.success?.(`Welcome to Forma. +${sum("invited") + sum("membership")} Passport points to start.`);
        } else if (sum("share")) {
          Forma.toast?.success?.(`+${sum("share")} Passport points for sharing your list.`);
        }

        return result.state;
      } catch (error) {
        write(META_KEY, { ...(sameCustomer ? meta : {}), customerId, failedAt: Date.now() });
        console.info("[Forma Passport] Sync unavailable", error?.message || error);
        return state();
      } finally {
        running = null;
      }
    })();

    return running;
  }

  /* Sync shortly after something changes, and once after the page has settled */
  let timer = null;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 4000);
  };

  [
    "forma:saved-products-updated",
    "forma:followed-brands-updated",
    "forma:profile-updated",
    "forma:onboarding-completed",
    "forma:member-saved"
  ].forEach((name) => document.addEventListener(name, later));
  window.addEventListener("forma:wishlists-updated", later);

  Forma.passportSync = { sync, state };

  const start = () => setTimeout(() => sync(), 1500);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
})();
