/* ==========================================================
   FORMA — FOR YOU ENGINE
   One engine that turns everything a member does on Forma
   into a personal edit.

   Signals (all stored on the device):
   - saved products            (strong, explicit)
   - products in collections   (strongest, explicit + intent)
   - followed brands           (strong, explicit)
   - recently viewed products  (implicit, weighted by repeat views)
   - onboarding preferences    (cold start: brands, categories, styles)
   - "Not for me" feedback     (negative)

   Every signal decays over time (half-life 21 days), so the edit
   follows the member's taste as it changes.

   The engine builds a taste profile (brand, product type, detail
   and price affinity), scores the whole catalogue, re-ranks for
   variety and returns ready-to-render rails, each product with a
   match score and a human reason.

   Public API: window.Forma.forYou
   ========================================================== */

(() => {
  "use strict";

  window.Forma = window.Forma || {};
  if (window.Forma.forYou) return;

  const Forma = window.Forma;

  const VERSION = "1.1.0";
  const DAY = 24 * 60 * 60 * 1000;

  const CATALOG_KEY = "forma_for_you_catalog_v1";
  const CATALOG_TTL = 30 * 60 * 1000;
  const CATALOG_PAGE_SIZE = 250;
  const CATALOG_MAX_PAGES = 8; // up to 2,000 products

  const FEEDBACK_KEY = "forma_for_you_feedback_v1";
  const VISIT_KEY = "forma_for_you_last_visit_v1";

  const HALF_LIFE_DAYS = 21;

  /* How much each kind of signal teaches the taste profile */
  const SIGNAL_WEIGHTS = {
    collection: 6,
    saved: 5,
    followedBrand: 5,
    viewed: 1.6,
    preferenceBrand: 3,
    dismissed: -2.5
  };

  /* How the final score is put together (sums to ~1) */
  const SCORE_WEIGHTS = {
    brand: 0.30,
    type: 0.24,
    detail: 0.14,
    preference: 0.08,
    price: 0.12,
    freshness: 0.12
  };

  /* ========================================================
     HELPERS
     ======================================================== */

  const norm = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9æøåäöü]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const asArray = (value) => (Array.isArray(value) ? value : []);

  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  const readJSON = (key, fallback) => {
    try {
      const value = JSON.parse(localStorage.getItem(key));
      return value ?? fallback;
    } catch (error) {
      return fallback;
    }
  };

  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  };

  /* Deterministic random numbers, so "Today's Edit" is stable for a whole day */
  function seededRandom(seedText) {
    let seed = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      seed ^= seedText.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
    return () => {
      seed += 0x6d2b79f5;
      let t = seed;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function todayKey() {
    const date = new Date();
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  }

  function handleFrom(item) {
    if (!item) return "";
    if (typeof item === "string") return norm(item.split("/products/").pop());
    if (item.handle) return norm(item.handle);
    const url = item.url || item.productUrl || "";
    return url.includes("/products/")
      ? norm(url.split("/products/")[1].split(/[?#]/)[0])
      : "";
  }

  /* ========================================================
     CATALOGUE
     ======================================================== */

  function slimProduct(product) {
    const variants = asArray(product.variants);
    const prices = variants
      .map((variant) => parseFloat(variant.price))
      .filter((price) => !Number.isNaN(price));
    const cheapest = variants.reduce(
      (best, variant) =>
        !best || parseFloat(variant.price) < parseFloat(best.price) ? variant : best,
      null
    );

    const tags = Array.isArray(product.tags)
      ? product.tags
      : String(product.tags || "").split(",");

    return {
      id: String(product.id),
      handle: norm(product.handle),
      title: String(product.title || ""),
      vendor: String(product.vendor || ""),
      type: String(product.product_type || ""),
      tags: tags.map((tag) => String(tag).trim()).filter(Boolean),
      price: prices.length ? Math.min(...prices) : 0,
      compareAt: cheapest ? parseFloat(cheapest.compare_at_price) || 0 : 0,
      available: variants.length ? variants.some((variant) => variant.available !== false) : true,
      image: product.images?.[0]?.src || "",
      image2: product.images?.[1]?.src || "",
      publishedAt: Date.parse(product.published_at || product.created_at) || 0
    };
  }

  let catalogPromise = null;

  async function fetchCatalog({ force = false } = {}) {
    if (!force) {
      const cached = readJSON(CATALOG_KEY, null);
      if (cached && Array.isArray(cached.products) && Date.now() - cached.timestamp < CATALOG_TTL) {
        return cached.products;
      }
    }

    if (catalogPromise && !force) return catalogPromise;

    catalogPromise = (async () => {
      const products = [];

      for (let page = 1; page <= CATALOG_MAX_PAGES; page++) {
        const response = await fetch(
          `/collections/all/products.json?limit=${CATALOG_PAGE_SIZE}&page=${page}`,
          { headers: { Accept: "application/json" } }
        );
        if (!response.ok) {
          if (page === 1) throw new Error(`Catalogue request failed: ${response.status}`);
          break;
        }

        const data = await response.json();
        const batch = asArray(data?.products);
        products.push(...batch.map(slimProduct));

        if (batch.length < CATALOG_PAGE_SIZE) break;
      }

      writeJSON(CATALOG_KEY, { timestamp: Date.now(), products });
      return products;
    })();

    try {
      return await catalogPromise;
    } catch (error) {
      console.error("[Forma For You] Could not load the catalogue.", error);
      const stale = readJSON(CATALOG_KEY, null);
      return asArray(stale?.products);
    } finally {
      catalogPromise = null;
    }
  }

  /* ========================================================
     FEEDBACK  ("Not for me")
     ======================================================== */

  function getFeedback() {
    const feedback = readJSON(FEEDBACK_KEY, {});
    return { dismissed: asArray(feedback.dismissed) };
  }

  function dismiss(product) {
    const feedback = getFeedback();
    const handle = handleFrom(product);
    if (!handle || feedback.dismissed.some((item) => item.handle === handle)) return;

    feedback.dismissed.unshift({
      handle,
      vendor: product.vendor || "",
      type: product.type || "",
      at: Date.now()
    });
    feedback.dismissed = feedback.dismissed.slice(0, 200);
    writeJSON(FEEDBACK_KEY, feedback);

    Forma.activity?.add?.("recommendation_dismissed", {
      entityType: "product",
      entityId: product.id,
      handle,
      source: "for-you",
      metadata: { title: product.title, brand: product.vendor }
    });
  }

  function undoDismiss(product) {
    const feedback = getFeedback();
    const handle = handleFrom(product);
    feedback.dismissed = feedback.dismissed.filter((item) => item.handle !== handle);
    writeJSON(FEEDBACK_KEY, feedback);
  }

  /* ========================================================
     LAST VISIT  (for "new since your last visit")
     ======================================================== */

  const previousVisit = Number(readJSON(VISIT_KEY, 0)) || 0;

  function markVisit() {
    writeJSON(VISIT_KEY, Date.now());
  }

  /* ========================================================
     TASTE PROFILE
     ======================================================== */

  function readMemberData() {
    const safe = (fn) => {
      try {
        return fn() || [];
      } catch (error) {
        return [];
      }
    };

    return {
      saved: asArray(safe(() => Forma.savedProducts?.getAll?.())),
      viewed: asArray(safe(() => Forma.recentlyViewed?.getAll?.())),
      followed: asArray(safe(() => Forma.followedBrands?.getAll?.())),
      collections: asArray(safe(() => Forma.wishlists?.getAll?.())),
      activity: asArray(safe(() => Forma.activity?.get?.())),
      profile: (() => {
        try {
          return Forma.profile?.get?.() || {};
        } catch (error) {
          return {};
        }
      })()
    };
  }

  function buildTaste(catalog) {
    const now = Date.now();
    const member = readMemberData();
    const feedback = getFeedback();

    const byHandle = new Map(catalog.map((product) => [product.handle, product]));
    const byId = new Map(catalog.map((product) => [product.id, product]));
    const resolve = (item) =>
      byHandle.get(handleFrom(item)) || byId.get(String(item?.id || item?.productId || ""));

    /* When was each product last touched, and how often was it viewed */
    const lastTouched = new Map();
    const viewCounts = new Map();
    member.activity.forEach((entry) => {
      const handle = norm(entry.handle);
      if (!handle) return;
      const time = Date.parse(entry.createdAt) || now;
      if ((lastTouched.get(handle) || 0) < time) lastTouched.set(handle, time);
      if (entry.type === "product_viewed") viewCounts.set(handle, (viewCounts.get(handle) || 0) + 1);
    });

    const decay = (handle, fallbackDays = 7) => {
      const time = lastTouched.get(handle);
      const days = time ? (now - time) / DAY : fallbackDays;
      return Math.pow(0.5, days / HALF_LIFE_DAYS);
    };

    const brand = new Map();
    const type = new Map();
    const detail = new Map();
    const prices = [];
    const anchors = [];

    const bump = (map, key, weight) => {
      const k = norm(key);
      if (!k) return;
      map.set(k, (map.get(k) || 0) + weight);
    };

    function learn(product, weight, kind) {
      bump(brand, product.vendor, weight);
      bump(type, product.type, weight);
      const tagWeight = weight / Math.sqrt(Math.max(product.tags.length, 1));
      product.tags.forEach((tag) => bump(detail, tag, tagWeight));
      if (product.price && weight > 0) prices.push({ value: product.price, weight });
      if (weight > 0) anchors.push({ product, weight, kind, touchedAt: lastTouched.get(product.handle) || 0 });
    }

    const savedHandles = new Set();
    const viewedHandles = new Set();
    const collectionHandles = new Set();

    member.collections.forEach((collection) => {
      asArray(collection.products).forEach((item) => {
        const product = resolve(item);
        if (!product || collectionHandles.has(product.handle)) return;
        collectionHandles.add(product.handle);
        learn(product, SIGNAL_WEIGHTS.collection * decay(product.handle, 3), "collection");
      });
    });

    member.saved.forEach((item) => {
      const product = resolve(item);
      if (!product) return;
      savedHandles.add(product.handle);
      if (collectionHandles.has(product.handle)) return; // already learned, stronger
      learn(product, SIGNAL_WEIGHTS.saved * decay(product.handle, 3), "saved");
    });

    member.viewed.forEach((item, index) => {
      const product = resolve(item);
      if (!product) return;
      viewedHandles.add(product.handle);
      if (savedHandles.has(product.handle) || collectionHandles.has(product.handle)) return;
      const repeat = 1 + Math.log2(Math.max(viewCounts.get(product.handle) || 1, 1));
      const recency = 1 / (1 + index * 0.08); // list is newest first
      learn(product, SIGNAL_WEIGHTS.viewed * repeat * recency * decay(product.handle, 1), "viewed");
    });

    const followed = new Set();
    member.followed.forEach((item) => {
      const key = norm(item?.name || item?.handle || item);
      const keyFromHandle = norm(item?.handle);
      [key, keyFromHandle].filter(Boolean).forEach((k) => followed.add(k));
      bump(brand, key || keyFromHandle, SIGNAL_WEIGHTS.followedBrand);
    });

    const preferences = member.profile?.preferences || {};
    asArray(preferences.brands).forEach((name) => bump(brand, name, SIGNAL_WEIGHTS.preferenceBrand));
    const keywords = [...asArray(preferences.categories), ...asArray(preferences.styles)]
      .map((value) => norm(value?.name || value?.title || value))
      .filter(Boolean);

    const dismissed = new Set();
    feedback.dismissed.forEach((item) => {
      dismissed.add(item.handle);
      const ageFactor = Math.pow(0.5, (now - (item.at || now)) / DAY / HALF_LIFE_DAYS);
      bump(brand, item.vendor, (SIGNAL_WEIGHTS.dismissed / 2) * ageFactor);
      bump(type, item.type, SIGNAL_WEIGHTS.dismissed * ageFactor);
    });

    /* Scale every affinity to -1..1 so the score weights stay meaningful */
    const scale = (map) => {
      const max = Math.max(...[...map.values()].map(Math.abs), 0);
      if (!max) return map;
      map.forEach((value, key) => map.set(key, value / max));
      return map;
    };

    /* Weighted median price and spread */
    let priceCenter = 0;
    if (prices.length) {
      const sorted = [...prices].sort((a, b) => a.value - b.value);
      const half = sorted.reduce((sum, item) => sum + item.weight, 0) / 2;
      let running = 0;
      for (const item of sorted) {
        running += item.weight;
        if (running >= half) {
          priceCenter = item.value;
          break;
        }
      }
    }

    const signalCount =
      collectionHandles.size + savedHandles.size + viewedHandles.size + member.followed.length + keywords.length;

    anchors.sort((a, b) => b.weight - a.weight);

    return {
      brand: scale(brand),
      type: scale(type),
      detail: scale(detail),
      keywords,
      followed,
      followedCount: member.followed.length,
      priceCenter,
      priceRange: prices.length
        ? [Math.min(...prices.map((p) => p.value)), Math.max(...prices.map((p) => p.value))]
        : null,
      anchors,
      savedHandles,
      viewedHandles,
      collectionHandles,
      dismissed,
      viewCounts,
      lastTouched,
      signalCount,
      isNew: signalCount === 0,
      firstName: member.profile?.identity?.firstName || ""
    };
  }

  /* ========================================================
     SCORING
     ======================================================== */

  function similarity(a, b) {
    let value = 0;
    if (a.type && norm(a.type) === norm(b.type)) value += 0.45;
    if (a.vendor && norm(a.vendor) === norm(b.vendor)) value += 0.2;

    const tagsA = new Set(a.tags.map(norm));
    const tagsB = b.tags.map(norm);
    const shared = tagsB.filter((tag) => tagsA.has(tag)).length;
    const union = new Set([...tagsA, ...tagsB]).size;
    if (union) value += 0.25 * (shared / union);

    if (a.price && b.price) {
      const ratio = Math.abs(Math.log(a.price / b.price));
      value += 0.1 * Math.exp(-ratio * 2);
    }
    return value;
  }

  /* What a piece shares with the one it was found from: the full line first,
     then each shared trait on its own, so neighbouring cards can differ */
  function likenessOptions(anchor, product) {
    const parts = [];
    const single = [];
    if (anchor.type && norm(anchor.type) === norm(product.type)) {
      parts.push(`Also ${describeType(product.type)}`);
      single.push(`Also ${describeType(product.type)}`);
    }
    if (anchor.vendor && norm(anchor.vendor) === norm(product.vendor)) {
      parts.push("same brand");
      single.push(`Also from ${product.vendor}`);
    }
    const anchorTags = new Set(anchor.tags.map(norm));
    product.tags
      .filter((tag) => anchorTags.has(norm(tag)))
      .slice(0, 3)
      .forEach((tag, index) => {
        if (index < 2) parts.push(tag.toLowerCase());
        single.push(`Also ${tag.toLowerCase()}`);
      });
    if (anchor.price && product.price && Math.abs(Math.log(anchor.price / product.price)) < 0.35) {
      parts.push("similar price");
      single.push("At a similar price");
    }
    if (!parts.length) return ["Shares its look"];
    const text = parts.join(" · ");
    return [...new Set([text.charAt(0).toUpperCase() + text.slice(1), ...single, "Shares its look"])];
  }

  function describeLikeness(anchor, product) {
    return likenessOptions(anchor, product)[0];
  }

  function describeAdded(publishedAt, now) {
    if (!publishedAt) return "";
    const days = Math.floor((now - publishedAt) / DAY);
    if (days <= 0) return "Added today";
    if (days === 1) return "Added yesterday";
    if (days < 14) return `Added ${days} days ago`;
    if (days < 60) return `Added ${Math.round(days / 7)} weeks ago`;
    return "";
  }

  const TYPE_PLURALS = { knit: "knitwear", knitwear: "knitwear", shirt: "shirts", "t-shirt": "t-shirts" };

  function describeType(type) {
    const key = norm(type);
    if (!key) return "";
    if (TYPE_PLURALS[key]) return TYPE_PLURALS[key];
    const lower = String(type).toLowerCase();
    return /s$/.test(lower) ? lower : `${lower}s`;
  }

  function scoreProduct(product, taste, now) {
    const brandKey = norm(product.vendor);
    const typeKey = norm(product.type);

    const brand = taste.brand.get(brandKey) || 0;
    const type = taste.type.get(typeKey) || 0;

    let detail = 0;
    product.tags.forEach((tag) => {
      detail += taste.detail.get(norm(tag)) || 0;
    });
    detail = clamp(detail / 1.5, -1, 1);

    const text = norm(`${product.title} ${product.type} ${product.tags.join(" ")}`);
    const preference = taste.keywords.some((keyword) => text.includes(keyword)) ? 1 : 0;

    const price = taste.priceCenter && product.price
      ? Math.exp(-Math.pow(Math.log(product.price / taste.priceCenter), 2) / 0.5)
      : 0.4;

    const ageDays = product.publishedAt ? Math.max((now - product.publishedAt) / DAY, 0) : 365;
    const freshness = Math.exp(-ageDays / 30);

    const raw =
      SCORE_WEIGHTS.brand * brand +
      SCORE_WEIGHTS.type * type +
      SCORE_WEIGHTS.detail * detail +
      SCORE_WEIGHTS.preference * preference +
      SCORE_WEIGHTS.price * price +
      SCORE_WEIGHTS.freshness * freshness;

    /* The product this one is most like, among the products the member loves */
    let anchor = null;
    let anchorSimilarity = 0;
    taste.anchors.slice(0, 40).forEach((candidate) => {
      if (candidate.product.handle === product.handle) return;
      const value = similarity(candidate.product, product) * (0.6 + 0.4 * Math.min(candidate.weight / 5, 1));
      if (value > anchorSimilarity) {
        anchorSimilarity = value;
        anchor = candidate;
      }
    });

    const followed = taste.followed.has(brandKey);
    const isFresh = ageDays <= 14;
    const knownBrand = brand > 0.05 || followed;

    const reasons = buildReasons({ product, followed, isFresh, brand, type, preference, price, anchor, anchorSimilarity, knownBrand, taste });

    return {
      ...product,
      forYou: {
        score: raw + anchorSimilarity * 0.25,
        /* Set by calibrateMatches once the whole catalogue is scored */
        match: null,
        reason: reasons[0],
        reasons,
        isFresh,
        isNewSinceVisit: previousVisit > 0 && product.publishedAt > previousVisit,
        followed,
        knownBrand,
        anchorHandle: anchor?.product.handle || ""
      }
    };
  }

  /* Every true reason for a product, strongest first. The first is used,
     unless the products around it already say the same (see varyReasons). */
  function buildReasons({ product, followed, isFresh, brand, type, preference, price, anchor, anchorSimilarity, knownBrand, taste }) {
    const reasons = [];
    const verb = anchor?.kind === "viewed" ? "viewed" : "saved";
    if (followed && isFresh) reasons.push(`New from ${product.vendor}, a brand you follow`);
    if (anchor && anchorSimilarity >= 0.55) reasons.push(`Similar to ${anchor.product.title}, which you ${verb}`);
    if (followed) reasons.push(`Because you follow ${product.vendor}`);
    if (type >= 0.5 && product.type) reasons.push(`Matches your taste in ${describeType(product.type)}`);
    if (brand >= 0.4) reasons.push(`More from ${product.vendor}, a brand you return to`);
    if (preference) reasons.push("Picked from the styles you told us you like");
    if (!knownBrand && !taste.isNew) reasons.push(`A new brand for you: ${product.vendor}`);
    if (anchor && anchorSimilarity >= 0.35) reasons.push(`Close to pieces you ${verb}`);
    if (taste.priceCenter && price >= 0.75) reasons.push("In the price range you usually choose");
    if (isFresh) reasons.push("Just landed on Forma");
    reasons.push("Selected for your Forma");
    return [...new Set(reasons)];
  }

  /* No two cards close to each other say the same thing: a card whose first
     reason was just used takes its next true reason instead */
  function varyReasons(products, window = 4) {
    const recent = [];
    products.forEach((product) => {
      const options = product.forYou?.reasons;
      if (!options?.length) return;
      const reason = options.find((option) => !recent.includes(option)) || options[0];
      product.forYou.reason = reason;
      recent.push(reason);
      if (recent.length > window) recent.shift();
    });
    return products;
  }

  /* An honest match score. It combines how a piece ranks against the whole
     catalogue with how strong the fit is on its own, and is held back while
     Forma still knows little about the member. It tops out at 95: no piece
     is a perfect match. No score at all before there is any signal. */
  function calibrateMatches(scored, taste) {
    if (taste.isNew || !scored.length) return;
    const sorted = scored.map((product) => product.forYou.score).sort((a, b) => a - b);
    const top = sorted[sorted.length - 1] || 1;
    const below = (value) => {
      let low = 0;
      let high = sorted.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (sorted[mid] < value) low = mid + 1;
        else high = mid;
      }
      return low;
    };
    const confidence = clamp(0.45 + taste.signalCount / 20, 0.45, 1);
    scored.forEach((product) => {
      const score = product.forYou.score;
      const rank = sorted.length > 1 ? below(score) / (sorted.length - 1) : 1;
      const strength = clamp(score / Math.max(top, 0.6), 0, 1);
      const fit = 0.65 * Math.pow(rank, 2) + 0.35 * strength;
      product.forYou.match = clamp(Math.round(50 + 45 * confidence * fit), 50, 95);
    });
  }

  /* ========================================================
     RE-RANKING  (variety, so the edit never feels repetitive)
     ======================================================== */

  function diversify(products, limit, { perBrand = 2, perType = 3 } = {}) {
    const picked = [];
    const brandCount = new Map();
    const typeCount = new Map();

    for (const product of products) {
      if (picked.length >= limit) break;
      const b = norm(product.vendor) || "unknown";
      const t = norm(product.type) || "unknown";
      if ((brandCount.get(b) || 0) >= perBrand || (typeCount.get(t) || 0) >= perType) continue;
      picked.push(product);
      brandCount.set(b, (brandCount.get(b) || 0) + 1);
      typeCount.set(t, (typeCount.get(t) || 0) + 1);
    }

    /* Fill up if the variety rules left gaps */
    for (const product of products) {
      if (picked.length >= limit) break;
      if (!picked.includes(product)) picked.push(product);
    }
    return picked;
  }

  /* ========================================================
     THE EDIT
     ======================================================== */

  async function build({ force = false } = {}) {
    const catalog = await fetchCatalog({ force });
    const taste = buildTaste(catalog);
    const now = Date.now();
    const random = seededRandom(`${todayKey()}|${taste.signalCount}`);

    const scored = catalog
      .filter((product) => product.handle && product.available && !taste.dismissed.has(product.handle))
      .map((product) => scoreProduct(product, taste, now));
    calibrateMatches(scored, taste);

    const byHandle = new Map(scored.map((product) => [product.handle, product]));
    const owned = (product) =>
      taste.savedHandles.has(product.handle) || taste.collectionHandles.has(product.handle);

    /* Candidates for new recommendations: not saved, not already in a collection */
    const ranked = scored
      .filter((product) => !owned(product))
      .sort((a, b) => b.forYou.score - a.forYou.score);

    const used = new Set();
    const take = (list) => {
      list.forEach((product) => used.add(product.handle));
      return list;
    };
    const unused = (list) => list.filter((product) => !used.has(product.handle));

    /* 1. Today's Edit: the strongest matches, reshuffled a little every day */
    const pool = unused(ranked.filter((product) => !taste.viewedHandles.has(product.handle))).slice(0, 40);
    const jittered = pool
      .map((product) => ({ product, key: product.forYou.score * (0.85 + random() * 0.3) }))
      .sort((a, b) => b.key - a.key)
      .map((entry) => entry.product);
    const todaysEdit = take(varyReasons(diversify(jittered, 5, { perBrand: 1, perType: 2 })));

    /* 2. Because you saved / viewed X */
    let because = null;
    const anchor =
      taste.anchors.find((item) => item.kind !== "viewed") || taste.anchors[0] || null;
    if (anchor) {
      const items = unused(ranked)
        .filter((product) => product.handle !== anchor.product.handle)
        .map((product) => ({ product, value: similarity(anchor.product, product) }))
        .filter((entry) => entry.value >= 0.3)
        .sort((a, b) => b.value - a.value)
        .map((entry) => ({
          ...entry.product,
          forYou: {
            ...entry.product.forYou,
            reason: describeLikeness(anchor.product, entry.product),
            reasons: likenessOptions(anchor.product, entry.product)
          }
        }));
      if (items.length >= 3) {
        because = {
          anchor: byHandle.get(anchor.product.handle) || anchor.product,
          verb: anchor.kind === "viewed" ? "viewed" : "saved",
          products: take(varyReasons(diversify(items, 8, { perBrand: 3, perType: 8 })))
        };
      }
    }

    /* 3. New from the brands you follow */
    const fromFollowed = unused(ranked)
      .filter((product) => product.forYou.followed)
      .sort((a, b) => b.publishedAt - a.publishedAt);
    const newFromFollowed = take(
      varyReasons(
        fromFollowed.slice(0, 8).map((product) => {
          const reasons = [
            product.forYou.isNewSinceVisit ? "New since your last visit" : describeAdded(product.publishedAt, now),
            `New from ${product.vendor}`,
            "From a brand you follow"
          ].filter(Boolean);
          return { ...product, forYou: { ...product.forYou, reason: reasons[0], reasons } };
        })
      )
    );

    /* 4. Discover again: viewed, not saved, still available */
    const discoverAgain = take(
      scored
        .filter((product) => taste.viewedHandles.has(product.handle) && !owned(product))
        .map((product) => {
          const views = taste.viewCounts.get(product.handle) || 1;
          const lastSeen = taste.lastTouched.get(product.handle) || 0;
          const daysAgo = lastSeen ? Math.floor((now - lastSeen) / DAY) : null;
          const reason =
            views > 1
              ? `You looked at this ${views} times`
              : daysAgo !== null && daysAgo >= 1
                ? `You viewed this ${daysAgo === 1 ? "yesterday" : `${daysAgo} days ago`}`
                : "Still on your mind?";
          const reasons = [reason, "Back for another look?", "One you looked at earlier"];
          return { ...product, forYou: { ...product.forYou, reason, reasons }, _rank: views * 2 + product.forYou.score };
        })
        .sort((a, b) => b._rank - a._rank)
        .slice(0, 4)
    );
    varyReasons(discoverAgain);

    /* 5. New brands for you: whole brands the member has not met yet, ranked by how well
          their best pieces fit the member. Products are previews only, they stay in the edit. */
    const brandGroups = new Map();
    ranked
      .filter((product) => !product.forYou.knownBrand && product.vendor)
      .forEach((product) => {
        const key = norm(product.vendor);
        if (!brandGroups.has(key)) brandGroups.set(key, { key, name: product.vendor, products: [], count: 0, minPrice: 0, types: new Map() });
        const group = brandGroups.get(key);
        group.products.push(product);
        group.count += 1;
        if (product.price && (!group.minPrice || product.price < group.minPrice)) group.minPrice = product.price;
        const typeKey = norm(product.type);
        if (typeKey) group.types.set(typeKey, (group.types.get(typeKey) || 0) + 1);
      });

    const tasteTypes = [...taste.type.entries()].filter(([, value]) => value > 0.3).map(([key]) => key);

    const newBrands = [...brandGroups.values()]
      .map((group) => {
        const top = group.products.slice(0, 3);
        const score = top.reduce((sum, product) => sum + product.forYou.score, 0) / top.length;
        const sharedType = top.find((product) => tasteTypes.includes(norm(product.type)));
        const newest = Math.max(...group.products.map((product) => product.publishedAt || 0));
        const reason = taste.isNew
          ? "A brand to discover on Forma"
          : sharedType
            ? `Strong in ${describeType(sharedType.type)}, like you`
            : now - newest < 21 * DAY
              ? "New on Forma"
              : "Fits your price range and style";
        return {
          key: group.key,
          name: group.name,
          count: group.count,
          minPrice: group.minPrice,
          score,
          match: taste.isNew ? null : Math.round(top.reduce((sum, product) => sum + product.forYou.match, 0) / top.length),
          reason,
          products: top,
          image: top.find((product) => product.image2)?.image2 || top[0]?.image || ""
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    /* 6. More for you: everything else, best first, with variety */
    const more = varyReasons(diversify(unused(ranked), 240, { perBrand: 4, perType: 6 }));

    markVisit();

    return {
      version: VERSION,
      generatedAt: now,
      catalogSize: catalog.length,
      taste: summarizeTaste(taste, byHandle),
      rails: { todaysEdit, because, newFromFollowed, discoverAgain, newBrands, more },
      ranked
    };
  }

  /* A readable summary of the taste profile, so members can see why they get what they get */
  function summarizeTaste(taste, byHandle) {
    const display = new Map();
    byHandle.forEach((product) => {
      display.set(`b:${norm(product.vendor)}`, product.vendor);
      display.set(`t:${norm(product.type)}`, product.type);
    });

    const top = (map, prefix, count) =>
      [...map.entries()]
        .filter(([, value]) => value > 0.15)
        .sort((a, b) => b[1] - a[1])
        .slice(0, count)
        .map(([key]) => display.get(`${prefix}${key}`))
        .filter(Boolean);

    /* Profile strength grows with the number of signals, and saturates */
    const strength = Math.round(100 * (1 - Math.exp(-taste.signalCount / 12)));

    return {
      isNew: taste.isNew,
      firstName: taste.firstName,
      brands: top(taste.brand, "b:", 5),
      types: top(taste.type, "t:", 4),
      priceRange: taste.priceRange,
      strength,
      signals: {
        saved: taste.savedHandles.size,
        collections: taste.collectionHandles.size,
        viewed: taste.viewedHandles.size,
        followed: taste.followedCount
      }
    };
  }

  /* ========================================================
     PRODUCTS BY HANDLE  (used by My Desires)
     ======================================================== */

  /* /products/<handle>.js gives prices in cents; normalise it to the catalogue shape */
  function slimFromProductJs(product) {
    const variants = asArray(product.variants);
    const cents = (value) => (Number(value) || 0) / 100;
    const cheapest = variants.reduce((best, v) => (!best || v.price < best.price ? v : best), null);
    const image = (value) => (typeof value === "string" ? value : value?.src || "");
    return {
      id: String(product.id),
      handle: norm(product.handle),
      title: String(product.title || ""),
      vendor: String(product.vendor || ""),
      type: String(product.type || product.product_type || ""),
      tags: asArray(product.tags),
      price: cheapest ? cents(cheapest.price) : cents(product.price),
      compareAt: cheapest ? cents(cheapest.compare_at_price) : 0,
      available: product.available !== false,
      image: image(product.images?.[0]) || image(product.featured_image),
      image2: image(product.images?.[1]),
      publishedAt: Date.parse(product.published_at || product.created_at) || 0
    };
  }

  /* Resolve saved items ({ id, handle }) to full products, in the same order.
     Products no longer in the shop come back as { handle, missing: true }. */
  async function resolve(items) {
    const catalog = await fetchCatalog();
    const byHandle = new Map(catalog.map((product) => [product.handle, product]));
    const byId = new Map(catalog.map((product) => [product.id, product]));

    return Promise.all(
      asArray(items).map(async (item) => {
        const handle = handleFrom(item);
        const known = byHandle.get(handle) || byId.get(String(item?.id || ""));
        if (known) return known;
        if (!handle) return null;
        try {
          const response = await fetch(`/products/${encodeURIComponent(handle)}.js`);
          if (!response.ok) return { handle, id: String(item?.id || ""), missing: true };
          return slimFromProductJs(await response.json());
        } catch (error) {
          return { handle, id: String(item?.id || ""), missing: true };
        }
      })
    ).then((products) => products.filter(Boolean));
  }

  /* Products that look like a given set (shape, details, brand, price), scored for this member */
  async function similarTo(products, { limit = 8, exclude = [] } = {}) {
    const anchors = asArray(products).filter((product) => product && !product.missing);
    if (!anchors.length) return [];

    const catalog = await fetchCatalog();
    const taste = buildTaste(catalog);
    const now = Date.now();
    const skip = new Set([...anchors.map((product) => product.handle), ...exclude.map(handleFrom)]);

    const ranked = catalog
      .filter((product) =>
        product.available &&
        !skip.has(product.handle) &&
        !taste.savedHandles.has(product.handle) &&
        !taste.dismissed.has(product.handle)
      )
      .map((product) => {
        const scored = scoreProduct(product, taste, now);
        let best = 0;
        let anchor = null;
        anchors.forEach((candidate) => {
          const value = similarity(candidate, product);
          if (value > best) {
            best = value;
            anchor = candidate;
          }
        });
        return {
          ...scored,
          forYou: {
            ...scored.forYou,
            reason: anchor && best >= 0.3 ? `Similar to ${anchor.title}` : scored.forYou.reason,
            reasons: anchor && best >= 0.3
              ? [`Similar to ${anchor.title}`, ...scored.forYou.reasons.filter((reason) => !reason.startsWith("Similar to"))]
              : scored.forYou.reasons
          },
          _rank: best * 0.7 + scored.forYou.score * 0.3
        };
      })
      .sort((a, b) => b._rank - a._rank);
    calibrateMatches(ranked, taste);

    return varyReasons(diversify(ranked, limit, { perBrand: 2, perType: 4 }));
  }

  /* ========================================================
     PUBLIC API
     ======================================================== */

  Forma.forYou = {
    version: VERSION,
    build,
    resolve,
    similarTo,
    dismiss,
    undoDismiss,
    fetchCatalog,
    clearCatalog: () => localStorage.removeItem(CATALOG_KEY)
  };
})();
