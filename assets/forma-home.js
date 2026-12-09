/* ==========================================================
   FORMA — YOUR FORMA (home)
   The member's personal front page, built on the For You
   engine (assets/forma-for-you-engine.js).

   Layers:
   1. Who you are     greeting, day, city, level, points
   2. Since last time what changed: price drops on desires,
                      back in stock, new from your brands,
                      Passport progress, personal moments
   3. Your style      the taste profile in words
   4. Today's edit    personal picks, each with a reason
   5. Your desires    latest saved, with their status
   6. Your brands     new from the brands you follow
   Every pick says why it is shown and can be dismissed.
   ========================================================== */

(function () {
  "use strict";

  const root = document.querySelector("[data-forma-home]");
  if (!root) return;

  const Forma = (window.Forma = window.Forma || {});
  const DAY = 86400000;
  const MEMORY_KEY = "forma_home_memory_v1";
  /* A new "visit" starts after this long away, so news stays put while browsing */
  const SESSION_GAP = 3 * 60 * 60 * 1000;

  /* ========================================================
     HELPERS
     ======================================================== */

  const escapeHTML = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);

  const asArray = (value) => (Array.isArray(value) ? value : []);
  const safe = (fn, fallback) => {
    try {
      const value = fn();
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };

  const readJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch (error) {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      /* storage full: the page still works, it just forgets */
    }
  };

  const currency = window.Shopify?.currency?.active || "DKK";
  const locale = document.documentElement.lang || "da";
  let priceFormat;
  try {
    priceFormat = new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 0 });
  } catch (error) {
    priceFormat = { format: (value) => `${Math.round(value)} kr.` };
  }
  const formatPrice = (value) => (value ? priceFormat.format(value) : "");
  const formatNumber = (value) => new Intl.NumberFormat("en-GB").format(Math.round(value));

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }

  const words = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  const countWord = (n) => words[n] || String(n);

  function listWords(items) {
    const list = items.filter(Boolean);
    if (list.length <= 1) return list[0] || "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  }

  const lower = (value) => String(value || "").toLowerCase();
  const plural = (n, one, many) => `${Number(n) || 0} ${Number(n) === 1 ? one : many}`;
  const slug = (value) =>
    String(value || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  /* Brand collections from Liquid, for brand imagery */
  const brandDirectory = (() => {
    try {
      return asArray(JSON.parse(document.querySelector("[data-fh-brand-directory]")?.textContent || "[]"));
    } catch (error) {
      return [];
    }
  })();

  function findBrand(name) {
    const key = slug(name);
    if (!key) return null;
    return brandDirectory.find((brand) => slug(brand.handle) === key || slug(brand.title) === key) || null;
  }

  /* Changes once a day, the same all day */
  const dayIndex = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / DAY);

  /* ========================================================
     MEMBER
     ======================================================== */

  function member() {
    const profile = safe(() => Forma.profile?.get?.(), {}) || {};
    const identity = profile.identity || {};
    return {
      firstName: String(identity.firstName || root.dataset.firstName || "").trim(),
      city: String(identity.city || "").trim(),
      birthday: String(identity.birthday || "").trim(),
      createdAt: Date.parse(profile.createdAt) || 0,
      saved: asArray(safe(() => Forma.savedProducts?.getAll?.(), [])),
      followed: asArray(safe(() => Forma.followedBrands?.getAll?.(), [])),
      collections: asArray(safe(() => Forma.wishlists?.getAll?.(), []))
    };
  }

  /* Points and level from the customer account (see forma-passport-sync.js) */
  function passport() {
    const state = safe(() => Forma.passportSync?.state?.(), null);
    if (state && Number.isFinite(Number(state.points))) return state;

    const pass = root.querySelector("[data-fh-pass]");
    const points = Number(pass?.querySelector("[data-fh-pass-points]")?.textContent);
    if (!Number.isFinite(points)) return null;

    const tiers = [
      { id: "member", name: "Forma Member", points: 0 },
      { id: "plus", name: "Forma Plus", points: 1000 },
      { id: "prive", name: "Forma Privé", points: 3000 }
    ];
    const tierId = pass.dataset.tier || "member";
    const index = Math.max(0, tiers.findIndex((tier) => tier.id === tierId));
    return { points, tier: tiers[index], next: tiers[index + 1] || null, tiers };
  }

  /* ========================================================
     MEMORY: what things looked like at the last visit
     ======================================================== */

  function loadMemory() {
    const memory = readJSON(MEMORY_KEY, {});
    const now = Date.now();
    if (memory.latest && now - (memory.lastSeen || 0) > SESSION_GAP) {
      memory.baseline = memory.latest;
    }
    return memory;
  }

  function saveMemory(memory, snapshot) {
    memory.latest = snapshot;
    memory.lastSeen = Date.now();
    writeJSON(MEMORY_KEY, memory);
  }

  /* ========================================================
     1. GREETING
     ======================================================== */

  function renderGreeting(person, pass, news) {
    const hour = new Date().getHours();
    const part = hour < 5 ? "Good night" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const name = person.firstName ? `, ${person.firstName}` : "";
    root.querySelector("[data-fh-greeting]").textContent = `${part}${name}.`;
    const date = root.querySelector("[data-fh-date]");
    if (date) date.textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    const day = new Date().toLocaleDateString("en-GB", { weekday: "long" });
    const context = [
      person.city ? `${day} in ${person.city}` : day,
      pass?.tier?.name,
      pass ? `${formatNumber(pass.points)} points` : ""
    ].filter(Boolean);
    root.querySelector("[data-fh-context]").textContent = context.join(" · ");

    const lead = root.querySelector("[data-fh-lead]");
    if (news.length && news.some((item) => item.sinceVisit)) {
      const count = news.filter((item) => item.sinceVisit).length;
      lead.textContent = `${countWord(count)} ${count === 1 ? "thing has" : "things have"} happened since you were last here.`;
    } else if (news.length) {
      lead.textContent = "Here is what is worth your attention today.";
    } else {
      lead.textContent = "Your Forma, shaped by everything you love.";
    }
  }

  function renderPass(pass) {
    const element = root.querySelector("[data-fh-pass]");
    if (!element || !pass) return;
    element.dataset.tier = pass.tier?.id || "member";
    element.querySelector("[data-fh-pass-tier]").textContent = pass.tier?.name || "Forma Member";
    element.querySelector("[data-fh-pass-points]").textContent = formatNumber(pass.points);

    const next = pass.next;
    const tierPoints = asArray(pass.tiers).find((tier) => tier.id === pass.tier?.id)?.points || 0;
    const share = next ? (pass.points - tierPoints) / Math.max(1, next.points - tierPoints) : 1;
    element.querySelector("[data-fh-pass-bar]").style.width = `${Math.max(3, Math.min(100, share * 100)).toFixed(1)}%`;
    element.querySelector("[data-fh-pass-next]").textContent = next
      ? `${formatNumber(next.points - pass.points)} points to ${next.name}`
      : "You are at the highest level";
  }

  /* ========================================================
     2. SINCE YOUR LAST VISIT
     ======================================================== */

  function buildNews({ person, pass, desires, edit, memory }) {
    const baseline = memory.baseline || null;
    const before = baseline?.desires || {};
    const news = [];

    /* Price drops and sales on what you desire */
    const dropped = desires.filter((product) => {
      const old = before[product.handle];
      return !product.missing && old && product.price && product.price < old.price;
    });
    const reduced = desires.filter(
      (product) => !product.missing && product.compareAt > product.price && !dropped.includes(product)
    );
    if (dropped.length) {
      news.push({
        kind: "price",
        sinceVisit: true,
        title: `${countWord(dropped.length)} of your desires ${dropped.length === 1 ? "has" : "have"} dropped in price`,
        text: dropped
          .slice(0, 2)
          .map((product) => `${product.title}, now ${formatPrice(product.price)}`)
          .join(" · "),
        product: dropped[0],
        href: "/pages/your-forma-my-desires"
      });
    } else if (reduced.length) {
      news.push({
        kind: "price",
        title: `${countWord(reduced.length)} of your desires ${reduced.length === 1 ? "is" : "are"} reduced right now`,
        text: reduced
          .slice(0, 2)
          .map((product) => `${product.title}, ${formatPrice(product.price)}`)
          .join(" · "),
        product: reduced[0],
        href: "/pages/your-forma-my-desires"
      });
    }

    /* Back in stock */
    const back = desires.filter((product) => product.available && before[product.handle]?.available === false);
    if (back.length) {
      news.push({
        kind: "stock",
        sinceVisit: true,
        title: `${back[0].title} is back`,
        text: back.length > 1 ? `And ${back.length - 1} more of your desires are available again.` : `From ${back[0].vendor}, available again.`,
        product: back[0],
        href: `/products/${encodeURIComponent(back[0].handle)}`
      });
    }

    /* New from the brands you follow */
    const since = baseline?.at || Date.now() - 14 * DAY;
    const fresh = asArray(edit?.rails?.newFromFollowed).filter((product) => product.publishedAt > since);
    if (fresh.length) {
      const brands = [...new Set(fresh.map((product) => product.vendor))].slice(0, 2);
      news.push({
        kind: "brands",
        sinceVisit: Boolean(baseline),
        title: `${countWord(Math.min(fresh.length, 10))}${fresh.length > 10 ? "+" : ""} new ${fresh.length === 1 ? "piece" : "pieces"} from ${listWords(brands)}`,
        text: baseline ? "Arrived since your last visit." : "New in the last two weeks from brands you follow.",
        product: fresh[0],
        href: "#fh-brands"
      });
    }

    /* Passport: a new level, or close to the next one */
    if (pass) {
      if (baseline?.tier && pass.tier?.id && baseline.tier !== pass.tier.id) {
        news.push({
          kind: "passport",
          sinceVisit: true,
          title: `Welcome to ${pass.tier.name}`,
          text: "Your Passport has reached a new level.",
          href: "/pages/your-forma-passport"
        });
      } else if (pass.next && pass.next.points - pass.points <= 200) {
        news.push({
          kind: "passport",
          title: `${formatNumber(pass.next.points - pass.points)} points to ${pass.next.name}`,
          text: "Follow a brand or save a few pieces to get there.",
          href: "/pages/your-forma-passport"
        });
      }
    }

    /* Personal moments */
    const now = new Date();
    const birthday = person.birthday ? new Date(person.birthday) : null;
    if (birthday && !Number.isNaN(birthday.getTime()) && birthday.getMonth() === now.getMonth()) {
      news.push({
        kind: "moment",
        title: `It is your birthday month${person.firstName ? `, ${person.firstName}` : ""}`,
        text: "Happy birthday from all of us at Forma.",
        href: "/pages/your-forma-passport"
      });
    }
    if (person.createdAt) {
      const joined = new Date(person.createdAt);
      const years = now.getFullYear() - joined.getFullYear();
      const sameWeek = Math.abs(new Date(now.getFullYear(), joined.getMonth(), joined.getDate()) - now) < 4 * DAY;
      if (years >= 1 && sameWeek) {
        news.push({
          kind: "moment",
          title: `${years === 1 ? "One year" : `${years} years`} with Forma`,
          text: "Thank you for being part of it.",
          href: "/pages/your-forma-passport"
        });
      }
    }

    return news.slice(0, 4);
  }

  const NEWS_ICONS = {
    price: "↓",
    stock: "↺",
    brands: "✦",
    passport: "◆",
    moment: "✧"
  };

  function renderNews(news) {
    const element = root.querySelector("[data-fh-news]");
    if (!news.length) {
      element.hidden = true;
      return;
    }
    element.hidden = false;
    element.innerHTML = `
      <div class="fh-head fh-head--count">
        <p class="fy-eyebrow">${news.some((item) => item.sinceVisit) ? "Since your last visit" : "Worth knowing"}</p>
      </div>
      <div class="fh-news__grid fh-news__grid--${Math.min(news.length, 4)}">
        ${news
          .map(
            (item, index) => `
          <a class="fh-news__item fh-news__item--${item.kind}" href="${escapeHTML(item.href)}" style="--fy-index:${index}">
            ${
              item.product?.image
                ? `<span class="fh-news__media"><img src="${escapeHTML(sizedImage(item.product.image, 300))}" alt="" loading="lazy"></span>`
                : `<span class="fh-news__icon" aria-hidden="true">${NEWS_ICONS[item.kind] || "•"}</span>`
            }
            <span class="fh-news__body">
              <span class="fh-news__title">${escapeHTML(item.title)}</span>
              ${item.text ? `<span class="fh-news__text">${escapeHTML(item.text)}</span>` : ""}
            </span>
          </a>`
          )
          .join("")}
      </div>
    `;
  }

  /* ========================================================
     3. YOUR STYLE IN WORDS
     ======================================================== */

  function renderTaste(taste) {
    const element = root.querySelector("[data-fh-taste]");
    if (!element) return;

    if (!taste || taste.isNew) {
      element.innerHTML = `<span class="fh-style__label">Your style</span> Still getting to know you. <a href="/pages/your-membership#preferences">Tell us your taste</a>`;
      return;
    }

    const brands = asArray(taste.brands).slice(0, 2);
    const types = asArray(taste.types).slice(0, 2).map(lower);
    const range = asArray(taste.priceRange);
    const middle = range.length === 2 ? (range[0] + range[1]) / 2 : 0;

    const parts = [
      listWords(brands),
      listWords(types),
      middle ? `around ${formatPrice(Math.round(middle / 50) * 50)}` : ""
    ].filter(Boolean);
    if (!parts.length) {
      element.hidden = true;
      return;
    }

    element.hidden = false;
    element.innerHTML = `<span class="fh-style__label">Your style</span> ${parts
      .map((part) => `<span>${escapeHTML(part)}</span>`)
      .join('<span class="fh-style__dot" aria-hidden="true">·</span>')} <a href="/pages/your-membership#preferences">Adjust</a>`;
  }

  /* ========================================================
     4. CARDS
     ======================================================== */

  const isSaved = (product) => safe(() => Boolean(Forma.savedProducts?.isSaved?.(product.id)), false);

  /* The same heart as everywhere else (forma-saved-products-ui.js handles clicks) */
  const saveButton = (product) => {
    const saved = isSaved(product);
    return `
    <button class="forma-save-button forma-save-button--card" type="button" data-forma-save
      data-product-id="${escapeHTML(product.id)}" data-product-handle="${escapeHTML(product.handle)}"
      data-product-title="${escapeHTML(product.title)}" data-product-brand="${escapeHTML(product.vendor)}"
      aria-pressed="${saved}" aria-label="${saved ? "Remove from Your Forma" : "Save to Your Forma"}">
      <span class="forma-save-button__icon">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-4.35-9.5-8C.5 9.5 2.4 5 6.8 5c2.1 0 3.5 1.2 5.2 3 1.7-1.8 3.1-3 5.2-3C21.6 5 23.5 9.5 21.5 13 19 16.65 12 21 12 21z"/></svg>
      </span>
    </button>`;
  };

  const CLOSE = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

  function card(product, { index = 0, dismissable = true, reason = "", status = "", size = "md" } = {}) {
    const info = product.forYou || {};
    const onSale = product.compareAt > product.price;
    const url = `/products/${encodeURIComponent(product.handle)}`;
    const badges = [status, info.isNewSinceVisit ? "New since your visit" : "", onSale && status !== "Reduced" ? "Reduced" : ""].filter(Boolean);
    const why = reason || info.reason || "";

    return `
      <article class="fy-card fy-card--${size}${product.available === false ? " is-sold-out" : ""}" data-fh-card="${escapeHTML(product.handle)}" style="--fy-index:${index}">
        <a class="fy-card__media${product.image2 ? " fy-card__media--swap" : ""}" href="${url}">
          ${product.image ? `<img class="fy-card__img" src="${sizedImage(product.image, size === "lg" ? 1100 : 600)}" alt="${escapeHTML(product.title)}" loading="lazy">` : ""}
          ${product.image2 ? `<img class="fy-card__img fy-card__img--hover" src="${sizedImage(product.image2, size === "lg" ? 1100 : 600)}" alt="" loading="lazy" aria-hidden="true">` : ""}
          ${badges.length ? `<span class="fy-card__badges">${badges.map((badge) => `<span>${escapeHTML(badge)}</span>`).join("")}</span>` : ""}
        </a>
        ${saveButton(product)}
        ${dismissable ? `<button class="fy-card__dismiss" type="button" data-fh-dismiss aria-label="Not for me">${CLOSE}</button>` : ""}
        <div class="fy-card__body">
          <div class="fy-card__top">
            <p class="fy-card__brand">${escapeHTML(product.vendor)}</p>
            ${info.match ? `<p class="fy-card__match" title="How well this matches your Forma profile">${info.match}%</p>` : ""}
          </div>
          <h3 class="fy-card__title"><a href="${url}">${escapeHTML(product.title)}</a></h3>
          <p class="fy-card__price">${onSale ? `<s>${formatPrice(product.compareAt)}</s> ` : ""}${formatPrice(product.price)}</p>
          ${why ? `<p class="fy-card__reason">${escapeHTML(why)}</p>` : ""}
        </div>
      </article>`;
  }

  function sectionHead(eyebrow, title, link) {
    return `
      <div class="fh-head fh-head--row fh-head--count">
        <div>
          <p class="fy-eyebrow">${escapeHTML(eyebrow)}</p>
          <h2 class="fh-head__title">${title}</h2>
        </div>
        ${link ? `<a class="fh-link" href="${escapeHTML(link.href)}">${escapeHTML(link.label)} →</a>` : ""}
      </div>`;
  }

  /* ========================================================
     5. TODAY'S EDIT
     ======================================================== */

  let edit = null;
  const EDIT_SIZE = 5;

  function editProducts() {
    const seen = new Set();
    const picks = [];
    const add = (product) => {
      if (!product || seen.has(product.handle)) return;
      seen.add(product.handle);
      picks.push(product);
    };
    asArray(edit?.rails?.todaysEdit).forEach(add);
    asArray(edit?.rails?.because?.products).slice(0, 2).forEach(add);
    asArray(edit?.rails?.more).forEach((product) => picks.length < EDIT_SIZE && add(product));
    return picks.slice(0, EDIT_SIZE);
  }

  function renderEdit(person) {
    const element = root.querySelector("[data-fh-edit]");
    const products = editProducts();
    const day = new Date().toLocaleDateString("en-GB", { weekday: "long" });

    if (!products.length) {
      element.innerHTML = `${sectionHead("Today's edit", "Your edit is on its way.", null)}<p class="fh-empty">We could not load the collection right now. Try again in a moment.</p>`;
      return;
    }

    element.innerHTML = `
      ${sectionHead(
        "Today's edit",
        `${escapeHTML(day)}'s picks${person.firstName ? `, chosen for ${escapeHTML(person.firstName)}` : ""}.`,
        { label: "See your full edit", href: "/pages/your-forma-for-you" }
      )}
      <div class="fy-today__grid fh-edit__grid">
        ${card(products[0], { size: "lg" })}
        <div class="fy-today__rest">${products.slice(1).map((product, index) => card(product, { index: index + 1 })).join("")}</div>
      </div>
      <p class="fh-note">Every pick says why it is here. Tap × on anything that is not you, and your edit learns from it.</p>
    `;
  }

  /* ========================================================
     6. YOUR DESIRES
     ======================================================== */

  function desireStatus(product) {
    if (product.available === false) return "Sold out";
    if (product.compareAt > product.price) return "Reduced";
    return "";
  }

  function renderDesires(person, desires) {
    const element = root.querySelector("[data-fh-desires]");
    const live = desires.filter((product) => !product.missing).slice(0, 4);

    if (!live.length) {
      element.innerHTML = `
        ${sectionHead("My Desires", "Nothing saved yet.", null)}
        <p class="fh-empty">Tap the heart on anything you love. It lands here, and we let you know when the price drops.</p>`;
      return;
    }

    const savedAt = new Map();
    safe(() => Forma.activity?.get?.(), []).forEach((entry) => {
      if (entry?.type === "product_saved" && entry.handle && !savedAt.has(entry.handle)) {
        savedAt.set(entry.handle, Date.parse(entry.createdAt) || 0);
      }
    });

    const reason = (product) => {
      const time = savedAt.get(product.handle);
      if (!time) return "In your desires";
      const days = Math.floor((Date.now() - time) / DAY);
      return days < 1 ? "Saved today" : days === 1 ? "Saved yesterday" : `Saved ${days} days ago`;
    };

    element.innerHTML = `
      ${sectionHead(
        "My Desires",
        "What you keep coming back to.",
        { label: `All ${person.saved.length} desires`, href: "/pages/your-forma-my-desires" }
      )}
      <div class="fy-grid fh-grid fh-grid--4">${live
        .map((product, index) =>
          card(product, { index, dismissable: false, reason: reason(product), status: desireStatus(product) })
        )
        .join("")}</div>
    `;
  }

  /* ========================================================
     7. NEW FROM YOUR BRANDS
     ======================================================== */

  function renderBrands(person) {
    const element = root.querySelector("[data-fh-brands]");
    element.id = "fh-brands";
    const products = asArray(edit?.rails?.newFromFollowed).slice(0, 4);

    if (!person.followed.length) {
      element.innerHTML = `
        ${sectionHead("Your brands", "Follow the brands you love.", { label: "Discover brands", href: "/pages/brands" })}
        <p class="fh-empty">When you follow a brand, everything new from it shows up here first.</p>`;
      return;
    }
    if (!products.length) {
      element.hidden = true;
      return;
    }

    const names = [...new Set(products.map((product) => product.vendor))].slice(0, 3);
    element.hidden = false;
    element.innerHTML = `
      ${sectionHead("Your brands", `New from ${escapeHTML(listWords(names))}.`, { label: "See all", href: "/pages/your-forma-for-you" })}
      <div class="fy-grid fh-grid fh-grid--4">${products.map((product, index) => card(product, { index })).join("")}</div>
    `;
  }

  /* ========================================================
     COVER: an editorial image chosen for the member today
     ======================================================== */

  function renderCover() {
    const cover = root.querySelector("[data-fh-cover]");
    if (!cover) return;
    const img = cover.querySelector("[data-fh-cover-img]");
    const title = cover.querySelector("[data-fh-cover-title]");

    /* 1. One of the member's favourite brands, rotating daily */
    const brands = asArray(edit?.taste?.brands)
      .map((name) => ({ name, brand: findBrand(name) }))
      .filter((item) => item.brand?.image);
    const followed = asArray(safe(() => Forma.followedBrands?.getAll?.(), []))
      .map((item) => ({ name: item.name, brand: findBrand(item.handle || item.name) }))
      .filter((item) => item.brand?.image && !brands.some((known) => known.brand === item.brand));
    const candidates = [...brands, ...followed];

    let image = "";
    let label = "";
    let href = "/pages/your-forma-for-you";

    if (candidates.length) {
      const pick = candidates[dayIndex % candidates.length];
      image = pick.brand.image;
      label = pick.brand.title || pick.name;
      href = pick.brand.url || href;
    } else {
      /* 2. Otherwise the top pick of today's edit */
      const top = editProducts()[0];
      if (top?.image) {
        image = sizedImage(top.image2 || top.image, 1400);
        label = `${top.vendor} — ${top.title}`;
        href = `/products/${encodeURIComponent(top.handle)}`;
      }
    }

    if (!image) {
      cover.classList.add("is-empty");
      return;
    }

    cover.classList.remove("is-empty");
    cover.href = href;
    title.textContent = label;
    if (img.getAttribute("src") !== image) {
      img.onload = () => cover.classList.add("is-loaded");
      img.src = image;
      img.alt = label;
    }
    img.hidden = false;
  }

  function renderNavMedia(person) {
    const set = (key, src) => {
      const node = root.querySelector(`[data-fh-nav-media="${key}"]`);
      if (!node) return;
      const tile = node.closest(".fh-nav__item");
      if (src) {
        node.style.backgroundImage = `url("${String(src).replace(/"/g, "%22")}")`;
        tile?.classList.add("has-media");
      } else {
        node.style.backgroundImage = "";
        tile?.classList.remove("has-media");
      }
    };

    const top = editProducts()[0];
    set("edit", top?.image ? sizedImage(top.image, 700) : "");

    const desire = desires.find((product) => !product.missing && product.image);
    set("saved", desire ? sizedImage(desire.image, 700) : "");

    const collection = person.collections.find((item) => item?.coverImage || asArray(item?.products).some((product) => product?.image));
    const collectionImage = collection?.coverImage || asArray(collection?.products).find((product) => product?.image)?.image;
    set("collections", collectionImage ? sizedImage(collectionImage, 700) : "");
  }

  /* ========================================================
     REVEAL: sections ease in as they come into view
     ======================================================== */

  function setupReveal() {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
    );
    root.querySelectorAll(".fh > section, .fh-nav").forEach((node) => {
      node.classList.add("fh-reveal");
      observer.observe(node);
    });
  }

  /* ========================================================
     NAVIGATION COUNTS
     ======================================================== */

  function renderCounts(person, pass) {
    const set = (key, text) => {
      const node = root.querySelector(`[data-fh-count="${key}"]`);
      if (node && text) node.textContent = text;
    };
    if (person.saved.length) set("saved", `${person.saved.length} saved ${person.saved.length === 1 ? "piece" : "pieces"}`);
    if (person.collections.length) set("collections", `${person.collections.length} ${person.collections.length === 1 ? "collection" : "collections"}`);
    if (pass) set("passport", `${pass.tier?.name || "Forma Member"} · ${formatNumber(pass.points)} points`);
    const picks = asArray(edit?.rails?.todaysEdit).length;
    if (picks) set("edit", `${picks} new picks today`);
  }

  /* ========================================================
     LOAD + RENDER
     ======================================================== */

  let desires = [];
  let memory = null;

  async function load() {
    const person = member();
    const engine = Forma.forYou;

    if (!engine) {
      root.classList.remove("is-loading");
      renderAll(person);
      return;
    }

    const saved = person.saved.slice().reverse();
    const [built, resolved] = await Promise.all([
      engine.build().catch(() => null),
      saved.length ? engine.resolve(saved).catch(() => []) : Promise.resolve([])
    ]);

    edit = built;
    desires = asArray(resolved);
    memory = loadMemory();

    renderAll(person);
    root.classList.remove("is-loading");

    /* Remember how things look now, for the next visit */
    const pass = passport();
    saveMemory(memory, {
      at: Date.now(),
      tier: pass?.tier?.id || null,
      desires: Object.fromEntries(
        desires
          .filter((product) => !product.missing)
          .map((product) => [product.handle, { price: product.price, available: product.available !== false }])
      )
    });
  }

  function renderAll(person = member()) {
    const pass = passport();
    const news = buildNews({ person, pass, desires, edit, memory: memory || {} });

    renderGreeting(person, pass, news);
    renderPass(pass);
    renderNews(news);
    renderTaste(edit?.taste);
    renderEdit(person);
    renderDesires(person, desires);
    renderBrands(person);
    renderCounts(person, pass);
    renderCover();
    renderNavMedia(person);
  }

  /* ========================================================
     EVENTS
     ======================================================== */

  root.addEventListener("click", (event) => {
    const dismiss = event.target.closest("[data-fh-dismiss]");
    if (!dismiss) return;
    event.preventDefault();

    const handle = dismiss.closest("[data-fh-card]")?.dataset.fhCard;
    const product = editProducts().find((item) => item.handle === handle) ||
      asArray(edit?.rails?.newFromFollowed).find((item) => item.handle === handle);
    if (!product) return;

    Forma.forYou?.dismiss?.(product);
    Forma.toast?.info?.("Got it. We will show you less like this.");

    /* Rebuild so the edit fills the gap and the taste adjusts */
    Forma.forYou
      ?.build?.()
      .then((built) => {
        edit = built || edit;
        renderAll();
      })
      .catch(() => {});
  });

  let timer = null;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => load().catch(() => renderAll()), 250);
  };

  document.addEventListener("forma:saved-products-updated", later);
  document.addEventListener("forma:followed-brands-updated", later);
  document.addEventListener("forma:profile-updated", () => renderAll());
  document.addEventListener("forma:passport-updated", () => renderAll());
  window.addEventListener("forma:wishlists-updated", () => renderAll());

  setupReveal();

  load().catch((error) => {
    console.warn("[Forma Home] Could not load", error);
    root.classList.remove("is-loading");
    renderAll();
  });
})();
