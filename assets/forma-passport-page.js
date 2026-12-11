/* ==========================================================
   FORMA — PASSPORT PAGE
   Card, membership level, points, ways to earn, history,
   partner benefits and the "Show my Passport" mode.

   Points are calculated from the member's real activity on
   Forma. Every rule lives in POINT_RULES, and the level
   thresholds come from the section settings, so a backend
   (Shopify customer metafields or a loyalty service) can
   take over later without touching the UI.
   ========================================================== */

(function () {
  "use strict";

  const root = document.querySelector("[data-forma-passport-page]");
  if (!root) return;

  const Forma = (window.Forma = window.Forma || {});
  const DAY = 86400000;

  /* ========================================================
     CONFIG
     ======================================================== */

  const config = (() => {
    try {
      return JSON.parse(root.querySelector("[data-pp-config]")?.textContent || "{}");
    } catch (error) {
      return {};
    }
  })();

  const TIERS = [
    {
      id: "member",
      name: "Forma Member",
      short: "Member",
      points: 0,
      intro: "Your way into Forma.",
      perks: [
        { label: "A personal edit that learns from your taste", live: true, href: "/pages/your-forma-for-you" },
        { label: "My Desires and your own Collections", live: true, href: "/pages/your-forma-my-desires" },
        { label: "Your digital Forma Passport", live: true }
      ]
    },
    {
      id: "plus",
      name: "Forma Plus",
      short: "Plus",
      points: 1000,
      intro: "For the ones who are always first.",
      perks: [
        { label: "Early access to selected launches", live: false },
        { label: "Invitations to pop-ups and events", live: false },
        { label: "Plus benefits at cafés and restaurants", live: false },
        { label: "A birthday treat from our partners", live: false }
      ]
    },
    {
      id: "prive",
      name: "Forma Privé",
      short: "Privé",
      points: 3000,
      intro: "The inner circle of Forma.",
      perks: [
        { label: "Private previews and members-only evenings", live: false },
        { label: "Hotel experiences across Europe", live: false },
        { label: "First access to limited editions", live: false },
        { label: "Personal recommendations from the Forma team", live: false }
      ]
    }
  ];

  const CATEGORIES = {
    brand: { label: "Brands", text: "Early access, private sales and member prices from the brands you follow." },
    dining: { label: "Cafés & Restaurants", text: "A table, a glass or a little extra at the places we love." },
    hotel: { label: "Hotels", text: "Stays and experiences at hotels selected by Forma." },
    event: { label: "Events", text: "Invitations to launches, pop-ups and evenings for members." },
    city: { label: "Cities", text: "Local favourites and benefits wherever your Passport takes you." }
  };

  /* ========================================================
     HELPERS
     ======================================================== */

  const escapeHTML = (value) =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const asArray = (value) => (Array.isArray(value) ? value : []);
  const formatNumber = (value) => new Intl.NumberFormat("en-GB").format(Math.round(value));

  const prettify = (value) =>
    String(value || "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .trim();

  const safe = (fn, fallback) => {
    try {
      const value = fn();
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };

  function relativeTime(time) {
    const diff = Date.now() - time;
    if (diff < 60000) return "Just now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)} min ago`;
    if (diff < DAY) return `${Math.floor(diff / 3600000)} h ago`;
    const days = Math.floor(diff / DAY);
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days} days ago`;
    return new Date(time).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }

  function formatMemberNumber(raw) {
    const digits = String(raw || "").replace(/\D/g, "");
    if (!digits) return "FORMA";
    return `FMA ${digits.replace(/(\d{4})(?=\d)/g, "$1 ")}`;
  }

  /* ========================================================
     MEMBER DATA
     ======================================================== */

  function readMember() {
    const profile = safe(() => Forma.profile?.get?.(), {}) || {};
    const activity = asArray(safe(() => Forma.activity?.get?.(), []));
    const saved = asArray(safe(() => Forma.savedProducts?.getAll?.(), []));
    const followed = asArray(safe(() => Forma.followedBrands?.getAll?.(), []));
    const collections = asArray(safe(() => Forma.wishlists?.getAll?.(), []));
    const viewed = asArray(safe(() => Forma.recentlyViewed?.getAll?.(), []));

    const identity = profile.identity || {};
    const firstName = String(identity.firstName || config.customer?.firstName || "").trim();
    const lastName = String(identity.lastName || config.customer?.lastName || "").trim();

    const times = activity.map((entry) => Date.parse(entry.createdAt)).filter(Number.isFinite);
    const createdAt = Date.parse(profile.createdAt);
    const since = Math.min(
      Number.isFinite(createdAt) ? createdAt : Infinity,
      times.length ? Math.min(...times) : Infinity
    );

    const activeDays = new Set(
      times.map((time) => new Date(time).toISOString().slice(0, 10))
    ).size;

    const viewedHandles = new Set(
      viewed.map((item) => String(item?.handle || item?.id || "")).filter(Boolean)
    );
    activity.forEach((entry) => {
      if (entry.type === "product_viewed" && entry.handle) viewedHandles.add(entry.handle);
    });

    return {
      profile,
      activity,
      saved,
      followed,
      collections,
      firstName,
      lastName,
      name: [firstName, lastName].filter(Boolean).join(" ") || "Forma Member",
      city: String(identity.city || "").trim(),
      birthday: String(identity.birthday || "").trim(),
      tasteSet: Boolean(profile.onboarding?.completed) ||
        asArray(profile.preferences?.brands).length + asArray(profile.preferences?.categories).length > 0,
      since: Number.isFinite(since) ? since : Date.now(),
      activeDays,
      viewedCount: viewedHandles.size,
      piecesInCollections: collections.reduce(
        (total, collection) => total + asArray(collection?.products).length,
        0
      )
    };
  }

  /* ========================================================
     ACCOUNT STATE
     Points and level saved on the Shopify customer by the
     Forma app (see assets/forma-passport-sync.js). The local
     calculation below is only a fallback when the app cannot
     be reached.
     ======================================================== */

  function accountState() {
    const synced = safe(() => Forma.passportSync?.state?.(), null);
    if (synced && Number.isFinite(Number(synced.points))) {
      return {
        source: "account",
        points: Number(synced.points),
        tierId: synced.tier?.id,
        tiers: asArray(synced.tiers),
        counts: Object.fromEntries(asArray(synced.rules).map((rule) => [rule.id, Number(rule.count) || 0])),
        log: asArray(synced.log)
      };
    }

    /* First paint: what Liquid read from the customer's metafields */
    const account = config.account || {};
    const ledger = account.ledger && typeof account.ledger === "object" ? account.ledger : null;
    if (!ledger) return null;

    const counts = Object.fromEntries(
      Object.entries(ledger.earned || {}).map(([id, keys]) => [id, asArray(keys).length])
    );
    return {
      source: "account",
      points: Number(account.points) || 0,
      tierId: account.tier,
      tiers: [],
      counts,
      log: asArray(ledger.log)
    };
  }

  /* ========================================================
     POINTS
     ======================================================== */

  const POINT_RULES = [
    {
      id: "membership",
      label: "Become a member",
      detail: "Welcome to Forma",
      each: 100,
      max: 1,
      count: () => 1
    },
    {
      id: "profile",
      label: "Complete your profile",
      detail: "Add your city and birthday",
      each: 75,
      max: 1,
      count: (m) => (m.city && m.birthday ? 1 : 0),
      cta: { label: "Complete profile", href: "/pages/your-membership" }
    },
    {
      id: "taste",
      label: "Share your taste",
      detail: "Tell us what you love",
      each: 75,
      max: 1,
      count: (m) => (m.tasteSet ? 1 : 0),
      cta: { label: "Set preferences", href: "/pages/your-membership" }
    },
    /* Sharing and gifting: checked by the Forma app, so they count only on the account */
    {
      id: "share",
      label: "Share your lists",
      detail: "50 per wish list or collection you share",
      each: 50,
      max: 5,
      count: () => 0,
      cta: { label: "Share a list", href: "/pages/your-forma-collections" }
    },
    {
      id: "invites",
      label: "Bring friends to Forma",
      detail: "150 per friend who joins through your list",
      each: 150,
      max: 10,
      count: () => 0,
      cta: { label: "Share a list", href: "/pages/your-forma-collections" }
    },
    {
      id: "gifts",
      label: "Give from a wish list",
      detail: "30 per gift you buy from someone's list",
      each: 30,
      max: 10,
      count: () => 0,
      cta: { label: "My promises", href: "/pages/your-forma-collections#FormaGiftPromises" }
    },
    {
      id: "invited",
      label: "Join through a friend",
      detail: "50 when you join from a shared list",
      each: 50,
      max: 1,
      count: () => 0,
      onlyWhenEarned: true
    },
    {
      id: "brands",
      label: "Follow brands",
      detail: "25 per brand",
      each: 25,
      max: 40,
      count: (m) => m.followed.length,
      cta: { label: "Discover brands", href: "/pages/brands" }
    },
    {
      id: "saved",
      label: "Save pieces you desire",
      detail: "10 per piece",
      each: 10,
      max: 100,
      count: (m) => m.saved.length,
      cta: { label: "Explore", href: "/pages/your-forma-for-you" }
    },
    {
      id: "collections",
      label: "Create collections",
      detail: "40 per collection",
      each: 40,
      max: 10,
      count: (m) => m.collections.length,
      cta: { label: "Your collections", href: "/pages/your-forma-collections" }
    },
    {
      id: "curate",
      label: "Curate your collections",
      detail: "5 per piece in a collection",
      each: 5,
      max: 100,
      count: (m) => m.piecesInCollections,
      cta: { label: "Your desires", href: "/pages/your-forma-my-desires" }
    },
    {
      id: "discover",
      label: "Discover new pieces",
      detail: "2 per piece you explore",
      each: 2,
      max: 150,
      count: (m) => m.viewedCount,
      cta: { label: "Your edit", href: "/pages/your-forma-for-you" }
    },
    {
      id: "return",
      label: "Come back to Forma",
      detail: "10 per day you are active",
      each: 10,
      max: 60,
      count: (m) => m.activeDays
    }
  ];

  const HISTORY_POINTS = {
    product_saved: { points: 10, label: (e) => `Saved ${e.metadata?.title || prettify(e.handle) || "a piece"}` },
    product_unsaved: { points: -10, label: (e) => `Removed ${e.metadata?.title || prettify(e.handle) || "a piece"}` },
    brand_followed: { points: 25, label: (e) => `Followed ${e.metadata?.name || prettify(e.entityId)}` },
    brand_unfollowed: { points: -25, label: (e) => `Unfollowed ${e.metadata?.name || prettify(e.entityId)}` },
    onboarding_completed: { points: 75, label: () => "Shared your taste with Forma" }
  };

  function calculate(member) {
    const account = accountState();

    /* Thresholds come from the app when it has answered */
    asArray(account?.tiers).forEach((serverTier) => {
      const tier = TIERS.find((item) => item.id === serverTier.id);
      if (tier && Number.isFinite(Number(serverTier.points))) tier.points = Number(serverTier.points);
    });

    const rules = POINT_RULES.filter(
      (rule) => !rule.onlyWhenEarned || Number(account?.counts?.[rule.id]) > 0
    ).map((rule) => {
      const count = Math.max(
        0,
        Number(account ? account.counts[rule.id] ?? 0 : rule.count(member)) || 0
      );
      const counted = Math.min(count, rule.max);
      return {
        ...rule,
        count,
        counted,
        earned: counted * rule.each,
        complete: counted >= rule.max
      };
    });

    const points = account ? account.points : rules.reduce((total, rule) => total + rule.earned, 0);

    let tierIndex = 0;
    TIERS.forEach((tier, index) => {
      if (points >= tier.points) tierIndex = index;
    });
    /* A level reached on the account is kept */
    const accountTier = account ? TIERS.findIndex((tier) => tier.id === account.tierId) : -1;
    if (accountTier > tierIndex) tierIndex = accountTier;

    const tier = TIERS[tierIndex];
    const next = TIERS[tierIndex + 1] || null;
    const progress = next ? (points - tier.points) / (next.points - tier.points) : 1;

    return {
      rules,
      points,
      tier,
      tierIndex,
      next,
      progress: Math.max(0, Math.min(1, progress)),
      source: account ? "account" : "device",
      log: account ? account.log : null
    };
  }

  /* ========================================================
     RENDER: CARD
     ======================================================== */

  const card = root.querySelector("[data-pp-card]");

  function renderCard(member, state) {
    if (!card) return;
    card.dataset.tier = state.tier.id;
    card.querySelector("[data-pp-card-tier]").textContent = state.tier.name;
    card.querySelector("[data-pp-card-name]").textContent = member.name;
    card.querySelector("[data-pp-card-city]").textContent = member.city || "";
    card.querySelector("[data-pp-card-since]").textContent = new Date(member.since).toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric"
    });
    card.querySelector("[data-pp-card-points]").textContent = formatNumber(state.points);

    const number = card.querySelector("[data-pp-card-number]");
    number.textContent = formatMemberNumber(number.dataset.raw);

    const heroText = root.querySelector("[data-pp-hero-text]");
    if (heroText) {
      const brands = member.followed.length;
      const pieces = member.saved.length;
      heroText.textContent =
        brands || pieces
          ? `Since ${new Date(member.since).toLocaleDateString("en-GB", { month: "long" })} you have followed ${brands} ${brands === 1 ? "brand" : "brands"} and saved ${pieces} ${pieces === 1 ? "piece" : "pieces"}. Every step brings you closer to ${state.next ? state.next.name : "the inner circle"}.`
          : `Follow brands and save the pieces you love: every step brings you closer to ${state.next ? state.next.name : "the inner circle"}.`;
    }
  }

  /* Subtle 3D tilt that follows the pointer */
  function setupTilt() {
    const stage = root.querySelector(".pp-hero__stage");
    if (!stage || !card) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover)").matches) return;

    stage.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.setProperty("--pp-ry", `${(x * 10).toFixed(2)}deg`);
      card.style.setProperty("--pp-rx", `${(-y * 8).toFixed(2)}deg`);
      card.style.setProperty("--pp-sx", `${((x + 0.5) * 100).toFixed(1)}%`);
      card.style.setProperty("--pp-sy", `${((y + 0.5) * 100).toFixed(1)}%`);
    });

    stage.addEventListener("pointerleave", () => {
      card.style.setProperty("--pp-ry", "0deg");
      card.style.setProperty("--pp-rx", "0deg");
    });
  }

  /* ========================================================
     RENDER: LEVEL
     ======================================================== */

  function renderLevel(member, state) {
    const element = root.querySelector("[data-pp-level]");
    if (!element) return;

    const remaining = state.next ? state.next.points - state.points : 0;
    const steps = TIERS.map((tier, index) => {
      const reached = index <= state.tierIndex;
      const current = index === state.tierIndex;
      return `
        <li class="pp-level__step${reached ? " is-reached" : ""}${current ? " is-current" : ""}">
          <span class="pp-level__dot" aria-hidden="true"></span>
          <span class="pp-level__step-name">${escapeHTML(tier.short)}</span>
          <span class="pp-level__step-points">${tier.points ? formatNumber(tier.points) : "Start"}</span>
        </li>`;
    }).join("");

    /* Position along the whole ladder, not just the current segment */
    const ladder = (state.tierIndex + state.progress) / (TIERS.length - 1);

    element.innerHTML = `
      <div class="pp-level__now">
        <p class="pp-level__eyebrow">Your level</p>
        <p class="pp-level__tier">${escapeHTML(state.tier.name)}</p>
        <p class="pp-level__intro">${escapeHTML(state.tier.intro)}</p>
      </div>

      <div class="pp-level__points">
        <p class="pp-level__eyebrow">Forma points</p>
        <p class="pp-level__value" data-pp-count="${state.points}">${formatNumber(state.points)}</p>
        <p class="pp-level__intro">${
          state.next
            ? `${formatNumber(remaining)} points to ${escapeHTML(state.next.name)}`
            : "You have reached the highest level"
        }</p>
        <p class="pp-level__source">${
          state.source === "account"
            ? "Saved to your Forma account"
            : "Syncing with your Forma account…"
        }</p>
      </div>

      <div class="pp-level__ladder">
        <div class="pp-level__track" aria-hidden="true">
          <span class="pp-level__fill" style="--pp-fill:${(ladder * 100).toFixed(2)}%"></span>
        </div>
        <ol class="pp-level__steps">${steps}</ol>
      </div>
    `;

    countUp(element.querySelector("[data-pp-count]"));
  }

  let hasCounted = false;

  function countUp(node) {
    if (!node) return;
    const target = Number(node.dataset.ppCount) || 0;
    if (hasCounted || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      node.textContent = formatNumber(target);
      return;
    }
    hasCounted = true;
    const start = performance.now();
    const duration = 1100;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      node.textContent = formatNumber(target * eased);
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ========================================================
     RENDER: WAYS TO EARN
     ======================================================== */

  const EARN_VISIBLE = 4;
  const HISTORY_VISIBLE = 5;
  let showAllEarn = false;

  function renderEarn(member, state) {
    const element = root.querySelector("[data-pp-earn]");
    if (!element) return;

    /* Open actions first, completed ones last. Only the first few are shown until expanded. */
    const sorted = [...state.rules].sort((a, b) => Number(a.complete) - Number(b.complete));
    const rules = showAllEarn ? sorted : sorted.filter((rule) => !rule.complete).slice(0, EARN_VISIBLE);
    const hidden = sorted.length - rules.length;

    const rows = rules
      .map((rule) => {
        const single = rule.max === 1;
        const status = single
          ? rule.complete
            ? "Done"
            : `+${rule.each}`
          : `${formatNumber(rule.earned)} / ${formatNumber(rule.max * rule.each)}`;
        const share = single ? (rule.complete ? 1 : 0) : rule.counted / rule.max;
        const action =
          rule.cta && !rule.complete
            ? `<a class="pp-earn__cta" href="${escapeHTML(rule.cta.href)}">${escapeHTML(rule.cta.label)} <span aria-hidden="true">→</span></a>`
            : "";

        return `
          <li class="pp-earn__row${rule.complete ? " is-complete" : ""}">
            <span class="pp-earn__check" aria-hidden="true">${rule.complete ? "✓" : ""}</span>
            <div class="pp-earn__body">
              <p class="pp-earn__label">${escapeHTML(rule.label)}</p>
              <p class="pp-earn__detail">${escapeHTML(rule.detail)}${
                !single && rule.count ? ` · ${formatNumber(rule.count)} so far` : ""
              }</p>
              ${single ? "" : `<span class="pp-earn__bar" aria-hidden="true"><span style="width:${(share * 100).toFixed(1)}%"></span></span>`}
            </div>
            <div class="pp-earn__side">
              <p class="pp-earn__points">${status}</p>
              ${action}
            </div>
          </li>`;
      })
      .join("");

    element.innerHTML = `
      <div class="pp-section-head">
        <p class="fy-eyebrow">Ways to earn</p>
        <h2 class="pp-section-head__title">Every step counts.</h2>
      </div>
      <ul class="pp-earn__list">${rows}</ul>
      ${
        hidden > 0 || showAllEarn
          ? `<button type="button" class="pp-link pp-more" data-pp-earn-toggle>${
              showAllEarn ? "Show less" : `Show all ways to earn (${sorted.length})`
            } <span aria-hidden="true">${showAllEarn ? "↑" : "↓"}</span></button>`
          : ""
      }
    `;
  }

  /* ========================================================
     RENDER: HISTORY
     ======================================================== */

  function renderHistory(member, state) {
    const element = root.querySelector("[data-pp-history]");
    if (!element) return;

    const entries = state.log
      ? state.log
          .map((entry) => ({
            entry,
            time: Date.parse(entry.t) || 0,
            label: String(entry.l || ""),
            points: Number(entry.p) || 0
          }))
          .slice(0, HISTORY_VISIBLE)
      : localHistory(member);

    const rows = entries
      .map(({ time, label, points }) => {
        const positive = points >= 0;
        return `
          <li class="pp-history__row">
            <div>
              <p class="pp-history__label">${escapeHTML(label)}</p>
              <p class="pp-history__time">${escapeHTML(relativeTime(time))}</p>
            </div>
            <p class="pp-history__points${positive ? "" : " is-negative"}">${positive ? "+" : "−"}${formatNumber(Math.abs(points))}</p>
          </li>`;
      })
      .join("");

    element.innerHTML = `
      <div class="pp-section-head">
        <p class="fy-eyebrow">History</p>
        <h2 class="pp-section-head__title">Your latest moves.</h2>
      </div>
      ${
        rows
          ? `<ul class="pp-history__list">${rows}</ul>`
          : `<p class="pp-empty">Your history starts with the first brand you follow or the first piece you save.</p>`
      }
      <a class="pp-link" href="/pages/your-forma-activity">See all activity <span aria-hidden="true">→</span></a>
    `;
  }

  /* Fallback while the account has not answered yet */
  function localHistory(member) {
    return member.activity
      .filter((entry) => HISTORY_POINTS[entry.type])
      .map((entry) => ({ entry, time: Date.parse(entry.createdAt) || 0 }))
      .sort((a, b) => b.time - a.time)
      .slice(0, HISTORY_VISIBLE)
      .map(({ entry, time }) => ({
        time,
        label: HISTORY_POINTS[entry.type].label(entry),
        points: HISTORY_POINTS[entry.type].points
      }));
  }

  /* ========================================================
     RENDER: LEVELS
     ======================================================== */

  function renderTiers(member, state) {
    const element = root.querySelector("[data-pp-tiers]");
    if (!element) return;

    const cards = TIERS.map((tier, index) => {
      const current = index === state.tierIndex;
      const reached = index <= state.tierIndex;
      const perks = tier.perks
        .map((perk) => {
          const label = perk.href && perk.live
            ? `<a href="${escapeHTML(perk.href)}">${escapeHTML(perk.label)}</a>`
            : escapeHTML(perk.label);
          return `<li class="${perk.live ? "is-live" : "is-coming"}">${label}</li>`;
        })
        .join("");

      return `
        <article class="pp-tier pp-tier--${tier.id}${current ? " is-current" : ""}${reached ? " is-reached" : ""}">
          <div class="pp-tier__top">
            <p class="pp-tier__index">0${index + 1}</p>
            <p class="pp-tier__state">${current ? "Your level" : reached ? "Reached" : `${formatNumber(tier.points)} points`}</p>
          </div>
          <h3 class="pp-tier__name">${escapeHTML(tier.name)}</h3>
          <p class="pp-tier__intro">${escapeHTML(tier.intro)}</p>
          <ul class="pp-tier__perks">${perks}</ul>
        </article>`;
    }).join("");

    element.innerHTML = `
      <div class="pp-section-head pp-section-head--row">
        <div>
          <p class="fy-eyebrow">Membership levels</p>
          <h2 class="pp-section-head__title">Three levels. One Passport.</h2>
        </div>
        <p class="pp-section-head__text">Your level follows how you use Forma: what you follow, save, collect and come back to. Plus and Privé benefits open as our partners join Forma.</p>
      </div>
      <div class="pp-tiers__grid">${cards}</div>
    `;
  }

  /* ========================================================
     RENDER: BENEFITS
     ======================================================== */

  const benefits = asArray(config.benefits).filter((benefit) => benefit && (benefit.title || benefit.partner));
  let benefitFilter = "all";

  const tierRank = (id) => Math.max(0, TIERS.findIndex((tier) => tier.id === id));

  function benefitState(benefit, state) {
    if (benefit.status === "soon") return "soon";
    if (tierRank(benefit.tier) > state.tierIndex) return "locked";
    return "available";
  }

  function renderBenefits(member, state) {
    const element = root.querySelector("[data-pp-benefits]");
    if (!element) return;

    const head = (text) => `
      <div class="pp-section-head pp-section-head--row">
        <div>
          <p class="fy-eyebrow">Passport benefits</p>
          <h2 class="pp-section-head__title">Where your Passport opens doors.</h2>
        </div>
        <p class="pp-section-head__text">${text}</p>
      </div>`;

    /* No partners published yet: one compact, honest "Coming to Forma" block */
    if (!benefits.length) {
      const rows = Object.values(CATEGORIES)
        .map(
          (category, index) => `
          <li class="pp-coming__row">
            <span class="pp-coming__index">0${index + 1}</span>
            <span class="pp-coming__label">${escapeHTML(category.label)}</span>
            <span class="pp-coming__text">${escapeHTML(category.text)}</span>
          </li>`
        )
        .join("");

      element.innerHTML = `
        <div class="pp-coming">
          <div class="pp-coming__head">
            <p class="fy-eyebrow">Coming to Forma</p>
            <h2 class="pp-section-head__title">Where your Passport opens doors.</h2>
            <p class="pp-coming__intro">We are handpicking the brands, cafés, restaurants and hotels that will welcome Forma members. Your benefits appear here the moment they open.</p>
          </div>
          <ul class="pp-coming__list">${rows}</ul>
        </div>
      `;
      return;
    }

    const used = [...new Set(benefits.map((benefit) => benefit.category))].filter((id) => CATEGORIES[id]);
    const visible = benefits.filter((benefit) => benefitFilter === "all" || benefit.category === benefitFilter);
    const available = benefits.filter((benefit) => benefitState(benefit, state) === "available").length;

    const chips = used.length > 1
      ? `<div class="pp-chips" role="tablist">
          <button type="button" class="md-chip${benefitFilter === "all" ? " is-active" : ""}" data-pp-benefit-filter="all">All</button>
          ${used
            .map(
              (id) =>
                `<button type="button" class="md-chip${benefitFilter === id ? " is-active" : ""}" data-pp-benefit-filter="${id}">${escapeHTML(CATEGORIES[id].label)}</button>`
            )
            .join("")}
        </div>`
      : "";

    const cards = visible
      .map((benefit) => {
        const status = benefitState(benefit, state);
        const tier = TIERS[tierRank(benefit.tier)];
        const badge =
          status === "locked"
            ? `${escapeHTML(tier.name)}`
            : status === "soon"
              ? "Coming soon"
              : "Available";

        return `
          <button type="button" class="pp-benefit is-${status}" data-pp-benefit="${escapeHTML(benefit.id)}">
            <span class="pp-benefit__media">
              ${
                benefit.image
                  ? `<img src="${escapeHTML(benefit.image)}" alt="" loading="lazy">`
                  : `<span class="pp-benefit__placeholder">${escapeHTML(benefit.partner || "Forma")}</span>`
              }
              <span class="pp-benefit__badge">${status === "locked" ? "🔒 " : ""}${badge}</span>
            </span>
            <span class="pp-benefit__meta">${escapeHTML(CATEGORIES[benefit.category]?.label || "")}${benefit.city ? ` · ${escapeHTML(benefit.city)}` : ""}</span>
            <span class="pp-benefit__partner">${escapeHTML(benefit.partner)}</span>
            <span class="pp-benefit__title">${escapeHTML(benefit.title)}</span>
          </button>`;
      })
      .join("");

    element.innerHTML = `
      ${head(`${available} ${available === 1 ? "benefit is" : "benefits are"} open to you as ${escapeHTML(state.tier.name)}. Show your Passport at the partner to use them.`)}
      ${chips}
      <div class="pp-benefits__grid">${cards}</div>
    `;
  }

  /* ========================================================
     RENDER: YOUR FORMA
     ======================================================== */

  function renderUniverse(member) {
    const element = root.querySelector("[data-pp-universe]");
    if (!element) return;

    const tiles = [
      { label: "My Desires", value: member.saved.length, text: "pieces saved", href: "/pages/your-forma-my-desires" },
      { label: "Collections", value: member.collections.length, text: "worlds created", href: "/pages/your-forma-collections" },
      { label: "Brands", value: member.followed.length, text: "brands followed", href: "/pages/brands" },
      { label: "For You", value: null, text: "Your personal edit, updated daily", href: "/pages/your-forma-for-you" }
    ];

    element.innerHTML = `
      <div class="pp-section-head">
        <p class="fy-eyebrow">Connected to Your Forma</p>
        <h2 class="pp-section-head__title">Everything you shape, in one Passport.</h2>
      </div>
      <div class="pp-universe__grid">
        ${tiles
          .map(
            (tile) => `
          <a class="pp-universe__tile" href="${tile.href}">
            <span class="pp-universe__label">${escapeHTML(tile.label)} <span aria-hidden="true">→</span></span>
            ${tile.value === null ? "" : `<span class="pp-universe__value">${formatNumber(tile.value)}</span>`}
            <span class="pp-universe__text">${escapeHTML(tile.text)}</span>
          </a>`
          )
          .join("")}
      </div>
    `;
  }

  /* ========================================================
     BENEFIT DRAWER
     ======================================================== */

  const drawer = root.querySelector("[data-pp-drawer]");

  function openBenefit(id) {
    const benefit = benefits.find((item) => item.id === id);
    if (!benefit || !drawer) return;

    const state = calculate(readMember());
    const status = benefitState(benefit, state);
    const tier = TIERS[tierRank(benefit.tier)];
    const redeem = String(benefit.redeem || "").trim();
    const steps = redeem
      ? redeem.split(/\n+/).filter(Boolean)
      : ["Open your Forma Passport.", "Show it at the partner.", "Enjoy your benefit."];

    let action = "";
    if (status === "available") {
      action = `<button type="button" class="pp-button pp-button--dark" data-pp-present><span>Show my Passport</span><span aria-hidden="true">→</span></button>`;
    } else if (status === "locked") {
      const missing = tier.points - state.points;
      action = `<p class="pp-drawer__locked">Opens at ${escapeHTML(tier.name)}. You are ${formatNumber(missing)} points away.</p>`;
    } else {
      action = `<p class="pp-drawer__locked">This benefit opens soon. We will show it here when it does.</p>`;
    }

    drawer.querySelector("[data-pp-drawer-content]").innerHTML = `
      <button class="pp-drawer__close" type="button" data-pp-drawer-close aria-label="Close">×</button>
      ${benefit.image ? `<div class="pp-drawer__media"><img src="${escapeHTML(benefit.image)}" alt=""></div>` : ""}
      <p class="fy-eyebrow">${escapeHTML(CATEGORIES[benefit.category]?.label || "Benefit")}${benefit.city ? ` · ${escapeHTML(benefit.city)}` : ""}</p>
      <p class="pp-drawer__partner">${escapeHTML(benefit.partner)}</p>
      <h3 id="PassportDrawerTitle" class="pp-drawer__title">${escapeHTML(benefit.title)}</h3>
      ${benefit.description ? `<p class="pp-drawer__text">${escapeHTML(benefit.description)}</p>` : ""}

      <dl class="pp-drawer__facts">
        <div><dt>Level</dt><dd>${escapeHTML(tier.name)}</dd></div>
        ${benefit.validity ? `<div><dt>Valid</dt><dd>${escapeHTML(benefit.validity)}</dd></div>` : ""}
        ${benefit.city ? `<div><dt>Where</dt><dd>${escapeHTML(benefit.city)}</dd></div>` : ""}
      </dl>

      <p class="pp-drawer__label">How to use it</p>
      <ol class="pp-drawer__steps">
        ${steps.map((step, index) => `<li><span>0${index + 1}</span>${escapeHTML(step)}</li>`).join("")}
      </ol>

      <div class="pp-drawer__actions">
        ${action}
        ${benefit.url ? `<a class="pp-link" href="${escapeHTML(benefit.url)}" target="_blank" rel="noopener">Visit ${escapeHTML(benefit.partner || "partner")} <span aria-hidden="true">↗</span></a>` : ""}
      </div>
    `;

    drawer.hidden = false;
    document.documentElement.classList.add("pp-lock");
    requestAnimationFrame(() => drawer.classList.add("is-open"));
    drawer.querySelector(".pp-drawer__close")?.focus();

    Forma.activity?.add?.("passport_benefit_viewed", {
      entityType: "benefit",
      entityId: benefit.id,
      source: "passport",
      metadata: { partner: benefit.partner, title: benefit.title }
    });
  }

  function closeDrawer() {
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove("is-open");
    document.documentElement.classList.remove("pp-lock");
    setTimeout(() => (drawer.hidden = true), 350);
  }

  /* ========================================================
     PRESENTATION MODE
     ======================================================== */

  const presentLayer = root.querySelector("[data-pp-present-layer]");
  let clockTimer = null;
  let wakeLock = null;
  let lastFocus = null;

  function updateClock() {
    const clock = presentLayer?.querySelector("[data-pp-present-clock]");
    if (!clock) return;
    const now = new Date();
    clock.textContent = `${now.toLocaleDateString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short"
    })} · ${now.toLocaleTimeString("en-GB")}`;
  }

  async function openPresent() {
    if (!presentLayer || !card) return;
    closeDrawer();
    lastFocus = document.activeElement;

    const clone = card.cloneNode(true);
    clone.removeAttribute("data-pp-card");
    clone.style.removeProperty("--pp-rx");
    clone.style.removeProperty("--pp-ry");
    presentLayer.querySelector("[data-pp-present-card]").replaceChildren(clone);

    presentLayer.hidden = false;
    document.documentElement.classList.add("pp-lock");
    requestAnimationFrame(() => presentLayer.classList.add("is-open"));
    presentLayer.querySelector("[data-pp-present-close]")?.focus();

    updateClock();
    clockTimer = setInterval(updateClock, 1000);

    /* Keep the screen awake while the Passport is shown */
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch (error) {
      wakeLock = null;
    }

    Forma.activity?.add?.("passport_shown", { entityType: "profile", entityId: "current-user", source: "passport" });
  }

  function closePresent() {
    if (!presentLayer || presentLayer.hidden) return;
    presentLayer.classList.remove("is-open");
    clearInterval(clockTimer);
    clockTimer = null;
    wakeLock?.release?.()?.catch?.(() => {});
    wakeLock = null;
    if (!drawer || drawer.hidden) document.documentElement.classList.remove("pp-lock");
    setTimeout(() => (presentLayer.hidden = true), 350);
    lastFocus?.focus?.();
  }

  /* ========================================================
     EVENTS
     ======================================================== */

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-pp-present]")) {
      openPresent();
      return;
    }
    if (event.target.closest("[data-pp-present-close]")) {
      closePresent();
      return;
    }
    if (event.target.closest("[data-pp-drawer-close]")) {
      closeDrawer();
      return;
    }

    if (event.target.closest("[data-pp-earn-toggle]")) {
      showAllEarn = !showAllEarn;
      render();
      return;
    }

    const filter = event.target.closest("[data-pp-benefit-filter]");
    if (filter) {
      benefitFilter = filter.dataset.ppBenefitFilter;
      render();
      return;
    }

    const benefit = event.target.closest("[data-pp-benefit]");
    if (benefit) openBenefit(benefit.dataset.ppBenefit);
  });

  /* Tap the card itself to show it full screen */
  card?.addEventListener("click", openPresent);
  card?.setAttribute("tabindex", "0");
  card?.setAttribute("role", "button");
  card?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPresent();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closePresent();
    closeDrawer();
  });

  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && presentLayer && !presentLayer.hidden && !wakeLock) {
      try {
        wakeLock = await navigator.wakeLock?.request?.("screen");
      } catch (error) {
        wakeLock = null;
      }
    }
  });

  /* ========================================================
     RENDER
     ======================================================== */

  function render() {
    const member = readMember();
    const state = calculate(member);

    renderCard(member, state);
    renderLevel(member, state);
    renderEarn(member, state);
    renderHistory(member, state);
    renderTiers(member, state);
    renderBenefits(member, state);
    renderUniverse(member);
  }

  let renderTimer = null;
  const scheduleRender = () => {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 120);
  };

  [
    "forma:saved-products-updated",
    "forma:followed-brands-updated",
    "forma:profile-updated",
    "forma:activity-updated",
    "forma:onboarding-completed",
    "forma:passport-updated"
  ].forEach((name) => document.addEventListener(name, scheduleRender));

  window.addEventListener("forma:wishlists-updated", scheduleRender);
  window.addEventListener("storage", scheduleRender);

  /* Read-only API, so other pages can show the same level */
  Forma.passport = {
    tiers: TIERS,
    rules: POINT_RULES,
    calculate: () => calculate(readMember())
  };

  render();
  setupTilt();

  /* Fetch the latest from the account when the Passport opens */
  const syncNow = () => Forma.passportSync?.sync?.({ force: true });
  if (Forma.passportSync) syncNow();
  else window.addEventListener("load", syncNow, { once: true });
})();
