/* ==========================================================
   FORMA — YOUR FORMA FRAME
   Fills the three live figures in the shared page header
   (snippets/forma-yf-frame.liquid) and keeps the current chapter
   in view on phones. Reads the same member data as Your Forma.
   ========================================================== */

(() => {
  "use strict";

  const safe = (fn, fallback) => {
    try {
      const value = fn();
      return value === undefined ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };
  const asArray = (value) => (Array.isArray(value) ? value : []);
  /* Editorial two digits (07), but a plain 0 when there is nothing yet */
  const pad = (n) => {
    const value = Math.max(0, Number(n) || 0);
    return value ? String(value).padStart(2, "0") : "0";
  };
  const formatNumber = (n) => new Intl.NumberFormat("en-GB").format(Number(n) || 0);
  const lower = (value) => String(value || "").trim().toLowerCase();

  const TIERS = [
    { id: "member", name: "Forma Member", points: 0 },
    { id: "plus", name: "Forma Plus", points: 1000 },
    { id: "prive", name: "Forma Privé", points: 3000 }
  ];

  function startOfWeek() {
    const now = new Date();
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return monday.getTime();
  }

  /* Points and level: the customer account first (forma-passport-sync.js), then the theme's metafields */
  function passport(frame) {
    const state = safe(() => window.Forma?.passportSync?.state?.(), null);
    if (state && Number.isFinite(Number(state.points))) {
      const points = Number(state.points);
      const byPoints = TIERS.slice().reverse().find((t) => points >= t.points) || TIERS[0];
      const tier = typeof state.tier === "string" ? TIERS.find((t) => t.id === state.tier) || byPoints : state.tier || byPoints;
      const next = state.next !== undefined ? state.next : TIERS.find((t) => t.points > points) || null;
      return { points, tier, next };
    }
    const raw = String(frame.dataset.points ?? "").trim();
    if (!raw || !Number.isFinite(Number(raw))) return null;
    const points = Number(raw);
    const index = Math.max(0, TIERS.findIndex((t) => t.id === (frame.dataset.tier || "member")));
    return { points, tier: TIERS[index], next: TIERS[index + 1] || null };
  }

  function profileCompleteness(profile) {
    if (!profile) return null;
    const identity = profile.identity || {};
    const preferences = profile.preferences || {};
    const checks = [
      identity.firstName,
      identity.lastName,
      identity.birthday,
      identity.city,
      asArray(preferences.categories).length,
      asArray(preferences.brands).length,
      asArray(preferences.styles).length,
      Object.values(preferences.sizes || {}).some((value) => (Array.isArray(value) ? value.length : value))
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }

  function figures(frame) {
    const F = window.Forma || {};
    const saved = asArray(safe(() => F.savedProducts?.getAll?.(), []));
    const followed = asArray(safe(() => F.followedBrands?.getAll?.(), []));
    const collections = asArray(safe(() => F.wishlists?.getAll?.(), []));
    const activity = asArray(safe(() => F.activity?.get?.(), []));
    const profile = safe(() => F.profile?.get?.(), null);
    const monday = startOfWeek();
    const thisWeek = activity.filter((entry) => (Date.parse(entry?.createdAt) || 0) >= monday);
    const pass = passport(frame);
    const collected = new Set();
    collections.forEach((collection) =>
      asArray(collection?.products).forEach((product) => collected.add(lower(product?.handle || product?.id || product)))
    );

    return {
      saved: pad(saved.length),
      followed: pad(followed.length),
      viewed: pad(thisWeek.filter((entry) => entry?.type === "product_viewed").length),
      "saved-week": pad(saved.filter((product) => (Date.parse(product?.savedAt) || 0) >= monday).length),
      collected: pad(collected.size),
      collections: pad(collections.length),
      shared: pad(collections.filter((collection) => collection?.visibility === "shared").length),
      points: pass ? formatNumber(pass.points) : null,
      level: pass ? String(pass.tier?.name || "Forma Member").replace(/^Forma\s+/, "") : null,
      "to-next": pass ? (pass.next && Number.isFinite(Number(pass.next.points)) ? formatNumber(Math.max(0, pass.next.points - pass.points)) : "Top level") : null,
      week: pad(thisWeek.length),
      days: pad(new Set(activity.map((entry) => String(entry?.createdAt || "").slice(0, 10)).filter(Boolean)).size),
      total: pad(activity.length),
      complete: (() => {
        const value = profileCompleteness(profile);
        return value == null ? null : `${value}%`;
      })(),
      styles: profile ? pad(asArray(profile.preferences?.styles).length) : null
    };
  }

  function render(frame) {
    const values = figures(frame);
    frame.querySelectorAll("[data-yff-stat]").forEach((node) => {
      const value = values[node.dataset.yffStat];
      node.textContent = value ?? "";
      node.classList.toggle("is-empty", value == null || value === "");
    });
  }

  /* On phones the chapter row scrolls: start with the current chapter in view */
  function revealCurrent(frame) {
    const list = frame.querySelector("[data-yff-chapters]");
    const current = list?.querySelector(".is-current");
    if (!list || !current || list.scrollWidth <= list.clientWidth) return;
    list.scrollLeft = Math.max(0, current.offsetLeft - list.offsetLeft - 20);
  }

  /* The soft right edge only shows while there is more to scroll */
  function trackEnd(frame) {
    const list = frame.querySelector("[data-yff-chapters]");
    if (!list) return;
    const update = () => list.classList.toggle("is-end", list.scrollLeft + list.clientWidth >= list.scrollWidth - 4);
    list.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  function init() {
    const frames = [...document.querySelectorAll("[data-yf-frame], [data-yff-next]")];
    if (!frames.length) return;
    const refresh = () => frames.forEach(render);
    frames.forEach((frame) => {
      render(frame);
      revealCurrent(frame);
      trackEnd(frame);
    });
    [
      "forma:saved-products-updated",
      "forma:followed-brands-updated",
      "forma:wishlists-updated",
      "forma:activity-updated",
      "forma:activity-added",
      "forma:profile-updated",
      "forma:passport-updated"
    ].forEach((name) => {
      window.addEventListener(name, refresh);
      document.addEventListener(name, refresh);
    });
    window.addEventListener("storage", refresh);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
