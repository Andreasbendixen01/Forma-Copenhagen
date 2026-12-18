/* ==========================================================
   FORMA — MEMBER SYNC
   Loaded on every page (layout/theme.liquid).

   Signed in: keeps the member's Forma data (profile, desires,
   brands, collections, activity, Style Editions, settings) on
   their Shopify customer through the Forma app at
   /apps/forma/member, so it follows them to every device.

   - On load it fetches the saved copy and merges it with the
     browser. The merge is three-way (against the last synced
     copy), so something removed on one device is removed
     everywhere instead of coming back.
   - Changes are sent a couple of seconds after they happen.
   - Log out: unsent changes are sent first, then the browser's
     Forma data is cleared, so the next person on this device
     sees nothing of it. Logged out on another way (e.g. the
     Shopify account page), it is cleared on the next page view.
     If the data could not be sent, it is kept, so nothing is lost.
   ========================================================== */

(function () {
  "use strict";

  const Forma = (window.Forma = window.Forma || {});
  if (Forma.memberSync) return;

  const customerId = String(document.currentScript?.dataset.customerId || "");
  const ENDPOINT = `${window.Shopify?.routes?.root || "/"}apps/forma/member`;
  const META_KEY = "forma_member_sync_v1";
  const RELOAD_FLAG = "forma_member_sync_reloaded";

  /* What follows the member. The app accepts exactly these keys. */
  const KEYS = [
    "forma_user_profile",
    "forma_saved_products",
    "forma_followed_brands",
    "forma_wish_collections",
    "forma_activity",
    "forma_recently_viewed_products",
    "forma_style_editions_v1",
    "forma_style_edition_intro_v1",
    "forma_notification_preferences",
    "forma_privacy_preferences",
    "forma_for_you_feedback_v1",
    "forma_saved_places"
  ];

  /* How each list item is recognised across devices */
  const LIST_ID = {
    forma_saved_products: (item) => item?.handle || item?.id,
    forma_followed_brands: (item) => item?.handle || item?.name,
    forma_wish_collections: (item) => item?.id,
    forma_activity: (item) => item?.id,
    forma_recently_viewed_products: (item) => item?.handle || item?.id,
    forma_saved_places: (item) => item?.handle
  };

  /* The events the rest of Forma listens to, per key */
  const EVENTS = {
    forma_user_profile: "forma:profile-updated",
    forma_saved_products: "forma:saved-products-updated",
    forma_followed_brands: "forma:followed-brands-updated",
    forma_wish_collections: "forma:wishlists-updated",
    forma_activity: "forma:activity-updated"
  };

  const LIMITS = { forma_activity: 300, forma_recently_viewed_products: 60 };

  const CHECK_EVERY = 3000;
  const SEND_AFTER = 1500;
  const RETRY_AFTER = 3500;
  const BACKOFF = 5 * 60 * 1000;

  /* ---------- Storage ---------- */

  const parse = (raw) => {
    if (raw == null) return undefined;
    try {
      return JSON.parse(raw);
    } catch (error) {
      return undefined;
    }
  };

  const readMeta = () => parse(localStorage.getItem(META_KEY)) || {};
  const writeMeta = (meta) => {
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta));
    } catch (error) {
      /* Storage full: the next sync tries again */
    }
  };

  function snapshot() {
    const data = {};
    KEYS.forEach((key) => {
      const value = parse(localStorage.getItem(key));
      if (value !== undefined && value !== null) data[key] = value;
    });
    if (Array.isArray(data.forma_activity)) data.forma_activity = data.forma_activity.slice(0, LIMITS.forma_activity);
    if (Array.isArray(data.forma_recently_viewed_products)) {
      data.forma_recently_viewed_products = data.forma_recently_viewed_products.slice(0, LIMITS.forma_recently_viewed_products);
    }
    return data;
  }

  const fingerprint = (data) => JSON.stringify(KEYS.map((key) => (data && data[key] !== undefined ? data[key] : null)));

  /** Writes merged data to the browser. Returns the keys that changed. */
  function apply(data, { replace = false } = {}) {
    const changed = [];
    KEYS.forEach((key) => {
      const before = localStorage.getItem(key);
      if (data[key] === undefined) {
        if (replace && before != null) {
          localStorage.removeItem(key);
          changed.push(key);
        }
        return;
      }
      const after = JSON.stringify(data[key]);
      if (after !== before) {
        try {
          localStorage.setItem(key, after);
          changed.push(key);
        } catch (error) {
          /* Storage full: keep what is there */
        }
      }
    });
    return changed;
  }

  function announce(keys) {
    const names = new Set(keys.map((key) => EVENTS[key]).filter(Boolean));
    names.forEach((name) => {
      const detail = { source: "member-sync" };
      document.dispatchEvent(new CustomEvent(name, { detail }));
      window.dispatchEvent(new CustomEvent(name, { detail }));
    });
  }

  /** Removes every Forma key from this browser (caches are fetched again). */
  function clearBrowser() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith("forma_")) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
    try {
      sessionStorage.removeItem(RELOAD_FLAG);
    } catch (error) {
      /* ignore */
    }
  }

  /* ---------- Three-way merge ---------- */

  const stamp = (value) =>
    Date.parse(value?.updatedAt || value?.savedAt || value?.followedAt || value?.viewedAt || value?.createdAt || "") || 0;

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function mergeList(id, local, server, base) {
    const L = Array.isArray(local) ? local : [];
    const S = Array.isArray(server) ? server : [];
    const B = new Set((Array.isArray(base) ? base : []).map(id).filter(Boolean).map(String));
    const serverById = new Map(S.map((item) => [String(id(item) || ""), item]));
    const seen = new Set();
    const out = [];

    L.forEach((item) => {
      const key = String(id(item) || "");
      if (!key) return void out.push(item);
      if (seen.has(key)) return;
      seen.add(key);
      if (serverById.has(key)) {
        const other = serverById.get(key);
        out.push(stamp(other) > stamp(item) ? other : item);
      } else if (!B.has(key)) {
        out.push(item); /* new here */
      } /* else: removed on another device */
    });

    S.forEach((item) => {
      const key = String(id(item) || "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      if (!B.has(key)) out.push(item); /* new on another device; otherwise removed here */
    });

    return out;
  }

  function mergeValue(local, server, base) {
    if (local === undefined) return server;
    if (server === undefined) return local;
    if (same(local, server)) return local;
    if (base !== undefined && same(server, base)) return local; /* only changed here */
    if (base !== undefined && same(local, base)) return server; /* only changed there */
    return stamp(server) > stamp(local) ? server : local;
  }

  function merge(local, server, base) {
    const out = {};
    KEYS.forEach((key) => {
      const l = local[key];
      const s = server[key];
      const b = base[key];
      let value;

      if (LIST_ID[key] && (Array.isArray(l) || Array.isArray(s))) {
        value = mergeList(LIST_ID[key], l, s, b);
        if (key === "forma_activity" || key === "forma_recently_viewed_products") {
          value.sort((x, y) => stamp(y) - stamp(x));
          value = value.slice(0, LIMITS[key]);
        }
      } else if (key === "forma_for_you_feedback_v1" && (l || s)) {
        const ids = (v) => (Array.isArray(v?.dismissed) ? v.dismissed : []);
        const pick = (v) => (typeof v === "object" ? v?.handle || v?.id || JSON.stringify(v) : v);
        value = { ...(s || {}), ...(l || {}), dismissed: mergeList(pick, ids(l), ids(s), ids(b)) };
      } else if (key === "forma_style_editions_v1" && (l || s)) {
        const list = (v) => (Array.isArray(v?.editions) ? v.editions : []);
        const editions = mergeList((e) => e?.week, list(l), list(s), list(b)).sort((x, y) =>
          String(x.week).localeCompare(String(y.week))
        );
        value = { ...(s || {}), ...(l || {}), editions: editions.slice(-26) };
      } else {
        value = mergeValue(l, s, b);
      }

      if (value !== undefined) out[key] = value;
    });
    return out;
  }

  /* ---------- Talking to the app ---------- */

  let digest = null;
  let synced = null; /* the copy last saved on the customer */
  let ready = false;
  let sending = null;
  let timer = null;
  let blockedUntil = 0;

  async function request(method, body) {
    const response = await fetch(ENDPOINT, {
      method,
      credentials: "same-origin",
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const json = await response.json().catch(() => ({}));
    return { status: response.status, json };
  }

  function remember(data) {
    synced = data;
    writeMeta({ customerId, digest, fingerprint: fingerprint(data), base: data, syncedAt: Date.now() });
  }

  const nameOf = (data) => {
    const identity = data?.forma_user_profile?.identity || {};
    return `${identity.firstName || ""}|${identity.lastName || ""}`;
  };

  /** Sends the browser's data. Merges and retries if another device saved first. */
  function send() {
    if (sending) return sending;
    sending = (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const data = snapshot();
        if (synced && fingerprint(data) === fingerprint(synced)) return true;

        const { status, json } = await request("POST", {
          data,
          digest,
          nameChanged: nameOf(data) !== nameOf(synced)
        });

        if (status === 200) {
          digest = json.digest ?? null;
          remember(data);
          /* Passport checks shared lists in the saved member data */
          document.dispatchEvent(new CustomEvent("forma:member-saved"));
          return true;
        }
        if (status === 409) {
          digest = json.digest ?? null;
          const merged = merge(snapshot(), json.document?.data || {}, synced || {});
          announce(apply(merged));
          synced = json.document?.data || {};
          await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER));
          continue;
        }
        if (status === 429) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER));
          continue;
        }
        blockedUntil = Date.now() + BACKOFF;
        return false;
      }
      return false;
    })()
      .catch(() => {
        blockedUntil = Date.now() + BACKOFF;
        return false;
      })
      .finally(() => {
        sending = null;
      });
    return sending;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (Date.now() >= blockedUntil) send();
    }, SEND_AFTER);
  }

  const dirty = () => ready && (!synced || fingerprint(snapshot()) !== fingerprint(synced));

  async function start() {
    const meta = readMeta();
    let answer;
    try {
      answer = await request("GET");
    } catch (error) {
      answer = { status: 0, json: {} };
    }
    if (answer.status !== 200) {
      /* App unreachable: keep the browser as it is and try again on the next page */
      return;
    }

    digest = answer.json.digest ?? null;
    const server = answer.json.document?.data || {};
    const firstHere = meta.customerId !== customerId;
    let changed;

    if (meta.customerId && meta.customerId !== customerId) {
      /* Someone else's data was left on this device: replace it */
      clearBrowser();
      changed = apply(server, { replace: true });
    } else {
      const base = firstHere ? {} : meta.base || {};
      changed = apply(merge(snapshot(), server, base));
    }

    synced = server;
    ready = true;
    writeMeta({ customerId, digest, fingerprint: fingerprint(server), base: server, syncedAt: Date.now() });

    if (dirty()) await send();
    else remember(server);

    if (changed.length) {
      announce(changed);
      /* First time on this device: pages were drawn before the data arrived */
      let reloaded = false;
      try {
        reloaded = sessionStorage.getItem(RELOAD_FLAG) === customerId;
      } catch (error) {
        /* ignore */
      }
      if (firstHere && !reloaded) {
        try {
          sessionStorage.setItem(RELOAD_FLAG, customerId);
        } catch (error) {
          /* ignore */
        }
        location.reload();
        return;
      }
    }

    /* Pages that wait for the member's data (e.g. onboarding) can go on */
    document.dispatchEvent(new CustomEvent("forma:member-ready"));
  }

  /* ---------- Log out ---------- */

  const isLogout = (href) => /\/account\/logout(\b|\/|\?|$)/.test(href || "");

  document.addEventListener(
    "click",
    async (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || !isLogout(link.getAttribute("href"))) return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();

      let safe = ready && !dirty();
      if (ready && !safe) {
        safe = await Promise.race([send(), new Promise((resolve) => setTimeout(() => resolve(false), 4000))]);
      }
      /* Only clear what is safely on the customer; otherwise keep it, so nothing is lost */
      if (safe) clearBrowser();
      window.location.href = link.href;
    },
    true
  );

  /* ---------- Start ---------- */

  if (!customerId) {
    /* Signed out: clear what the last member left, if it is safely saved */
    const meta = readMeta();
    if (meta.customerId && meta.fingerprint === fingerprint(snapshot())) clearBrowser();
    Forma.memberSync = { state: () => ({ signedIn: false }) };
    return;
  }

  Forma.memberSync = {
    state: () => ({ signedIn: true, ready, dirty: dirty(), syncedAt: readMeta().syncedAt || null }),
    syncNow: () => send()
  };

  start();

  setInterval(() => {
    if (dirty()) schedule();
  }, CHECK_EVERY);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && dirty() && Date.now() >= blockedUntil) send();
  });
})();
