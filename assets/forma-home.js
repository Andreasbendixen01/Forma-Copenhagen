/* ==========================================================
   FORMA — YOUR FORMA (home)
   The member's personal front page, built on the For You
   engine (assets/forma-for-you-engine.js).

   Layers:
   1. Who you are     greeting, day, city, level, points
   2. Style Edition   one Forma word for your style, published
                      every Monday, opened as a story
   3. Since last time what changed: price drops on desires,
                      back in stock, new from your brands,
                      Passport progress, personal moments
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
  const formatPrice = (value) => (window.Forma?.formatPrice ? window.Forma.formatPrice(value) : value ? priceFormat.format(value) : "");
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
  const plural = (n, one, many) => `${formatNumber(Number(n) || 0)} ${Number(n) === 1 ? one : many}`;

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

    const raw = String(root.dataset.points ?? "").trim();
    const points = Number(raw);
    if (!raw || !Number.isFinite(points)) return null;

    const tiers = [
      { id: "member", name: "Forma Member", points: 0 },
      { id: "plus", name: "Forma Plus", points: 1000 },
      { id: "prive", name: "Forma Privé", points: 3000 }
    ];
    const tierId = root.dataset.tier || "member";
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
      pass?.tier?.name
    ].filter(Boolean);
    root.querySelector("[data-fh-context]").textContent = context.join(" · ");
  }

  /* ========================================================
     SINCE YOUR LAST VISIT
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

    return news.slice(0, 3);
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
        <p class="fy-eyebrow">${
          news.some((item) => item.sinceVisit)
            ? `Since your last visit · ${news.filter((item) => item.sinceVisit).length} new`
            : "Worth knowing today"
        }</p>
      </div>
      <div class="fh-news__grid">
        ${news
          .map(
            (item, index) => `
          <a class="fh-news__item fh-news__item--${item.kind}" href="${escapeHTML(item.href)}" style="--fy-index:${index}">
            <span class="fh-news__icon" aria-hidden="true">${NEWS_ICONS[item.kind] || "•"}</span>
            <span class="fh-news__body">
              <span class="fh-news__title">${escapeHTML(item.title)}</span>
              ${item.text ? `<span class="fh-news__text">${escapeHTML(item.text)}</span>` : ""}
            </span>
            <span class="fh-news__arrow" aria-hidden="true">→</span>
          </a>`
          )
          .join("")}
      </div>
    `;
  }

  /* ========================================================
     3. YOUR STYLE, IN FORMA'S OWN WORDS
     Every member is read as one of seven Forma styles. The word
     comes from what they love (desires, explicit taste, the edit
     the engine ranks for them), never from a product name. It is
     published as a weekly Style Edition every Monday.
     ======================================================== */

  const STYLES = {
    purist: {
      name: "Purist",
      words: ["Clean", "Precise", "Quiet"],
      line: "Less, but better. You choose pieces that outlast the season.",
      keys: ["black", "white", "grey", "gray", "ecru", "clean", "essential", "basic", "plain", "monochrome", "merino", "minimal", "simple", "tonal"]
    },
    romantic: {
      name: "Romantic",
      words: ["Soft", "Textured", "Expressive"],
      line: "Fabric that moves and details that whisper. You dress for a feeling.",
      keys: ["ruffle", "lace", "floral", "flower", "silk", "satin", "dress", "skirt", "bow", "pleated", "pink", "frill", "sheer", "mesh", "blouse", "romantic", "embroidered"]
    },
    utilitarian: {
      name: "Utilitarian",
      words: ["Functional", "Robust", "Considered"],
      line: "Form follows function. Every pocket has a purpose.",
      keys: ["cargo", "parka", "nylon", "technical", "rain", "outdoor", "workwear", "canvas", "olive", "pocket", "utility", "shell", "waterproof", "fleece", "hiking", "gore"]
    },
    classicist: {
      name: "Classicist",
      words: ["Tailored", "Timeless", "Refined"],
      line: "Heritage, done your way. Quality you can feel in the hand.",
      keys: ["wool", "cashmere", "knit", "knitwear", "oxford", "shirt", "blazer", "loafer", "navy", "camel", "trench", "coat", "tailored", "suit", "cardigan", "polo", "chino"]
    },
    naturalist: {
      name: "Naturalist",
      words: ["Relaxed", "Organic", "Easy"],
      line: "Natural fibres and easy shapes. Comfort, without compromise.",
      keys: ["linen", "relaxed", "oversized", "sweat", "sweatshirt", "jersey", "tee", "wide", "organic", "hemp", "beige", "sand", "brown", "earth", "loose", "hoodie"]
    },
    maximalist: {
      name: "Maximalist",
      words: ["Bold", "Graphic", "Playful"],
      line: "Colour, print and character. You are never in the background.",
      keys: ["print", "printed", "pattern", "snake", "leopard", "sequin", "red", "graphic", "check", "stripe", "striped", "yellow", "orange", "jacquard", "colour", "color", "statement"]
    },
    modernist: {
      name: "Modernist",
      words: ["Sharp", "Sculptural", "Forward"],
      line: "Contemporary lines and a sense of what comes next.",
      keys: ["sculptural", "contemporary", "sneaker", "sneakers", "sport", "asymmetric", "structured", "leather", "boxy", "cropped", "modern", "metallic", "chrome"]
    }
  };

  /* Taste chosen at sign-up, translated into Forma styles */
  const CHOSEN_STYLE = {
    minimal: "purist",
    scandinavian: "purist",
    classic: "classicist",
    timeless: "classicist",
    contemporary: "modernist",
    relaxed: "naturalist",
    functional: "utilitarian",
    statement: "maximalist"
  };

  const MATERIALS = ["wool", "cashmere", "merino", "linen", "cotton", "silk", "satin", "leather", "suede", "denim", "nylon", "mohair", "alpaca", "corduroy", "jersey", "canvas"];
  const COLOURS = ["black", "white", "ecru", "cream", "grey", "navy", "blue", "camel", "beige", "sand", "brown", "olive", "green", "red", "pink", "burgundy", "yellow"];
  const capitalise = (value) => value.charAt(0).toUpperCase() + value.slice(1);

  function tokens(product) {
    const text = [product.title, product.type, ...asArray(product.tags)].join(" ").toLowerCase();
    const set = new Set();
    text.split(/[^a-zæøåé0-9]+/).forEach((token) => {
      if (!token) return;
      set.add(token);
      if (token.endsWith("es")) set.add(token.slice(0, -2));
      if (token.endsWith("s")) set.add(token.slice(0, -1));
    });
    return set;
  }

  function computeStyle(person) {
    const scores = Object.fromEntries(Object.keys(STYLES).map((id) => [id, 0]));
    const materials = new Map();
    const colours = new Map();
    const brands = new Map();
    const pieces = [];
    /* Only what the member did themselves decides if there is enough to read */
    let signal = 0;

    const read = (product, weight) => {
      if (!product || product.missing) return;
      const found = tokens(product);
      let matched = false;
      Object.entries(STYLES).forEach(([id, style]) => {
        const hits = style.keys.filter((key) => found.has(key)).length;
        if (hits) {
          scores[id] += Math.min(hits, 2) * weight;
          matched = true;
        }
      });
      if (product.price >= 2500) scores.modernist += 0.5 * weight;
      MATERIALS.forEach((key) => found.has(key) && materials.set(key, (materials.get(key) || 0) + weight));
      COLOURS.forEach((key) => found.has(key) && colours.set(key, (colours.get(key) || 0) + weight));
      if (product.vendor) brands.set(product.vendor, (brands.get(product.vendor) || 0) + weight);
      return matched;
    };

    /* What they keep: the strongest signal */
    desires.forEach((product) => {
      if (product.missing) return;
      read(product, 3);
      signal += 2;
      if (product.image && pieces.length < 4 && !product.missing) pieces.push(product);
    });

    /* What they told us */
    const chosen = asArray(safe(() => Forma.profile?.get?.()?.preferences?.styles, []));
    chosen.forEach((value) => {
      const id = CHOSEN_STYLE[lower(value)];
      if (id) {
        scores[id] += 4;
        signal += 2;
      }
    });

    /* Who they follow */
    signal += Math.min(person.followed.length, 3);

    /* What the engine sees in them */
    const ranked = asArray(edit?.ranked).slice(0, 20);
    if (!edit?.taste?.isNew) ranked.forEach((product) => read(product, 1));
    ranked.forEach((product) => {
      if (product.image && pieces.length < 4 && !pieces.some((piece) => piece.handle === product.handle)) pieces.push(product);
    });

    if (signal < 3) return { isNew: true };

    const order = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    let [primary, primaryScore] = order[0];
    if (primaryScore <= 0) {
      /* Nothing to read from the words: let the price level speak */
      const prices = desires.map((product) => product.price).filter(Boolean);
      const average = prices.reduce((sum, price) => sum + price, 0) / Math.max(1, prices.length);
      primary = average >= 2500 ? "modernist" : "purist";
      primaryScore = 1;
    }
    const [secondId, secondScore] = order.find(([id]) => id !== primary) || [];
    const second = secondScore >= primaryScore * 0.5 && secondScore > 0 ? secondId : null;

    const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([key]) => key);

    return {
      isNew: false,
      style: primary,
      second,
      materials: top(materials, 3),
      colours: top(colours, 3),
      brands: top(brands, 3),
      pieces: pieces.slice(0, 4).map((product) => ({
        handle: product.handle,
        title: product.title,
        vendor: product.vendor,
        image: product.image
      }))
    };
  }

  /* ---------- The weekly Style Edition ---------- */

  const EDITIONS_KEY = "forma_style_editions_v1";

  function isoWeek(date = new Date()) {
    const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const weekday = day.getUTCDay() || 7;
    day.setUTCDate(day.getUTCDate() + 4 - weekday);
    const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((day - yearStart) / DAY + 1) / 7);
    return { year: day.getUTCFullYear(), week, key: `${day.getUTCFullYear()}-W${String(week).padStart(2, "0")}` };
  }

  function weekRange(date = new Date()) {
    const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    const nextMonday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 7);
    return { monday, sunday, nextMonday };
  }

  function rangeLabel({ monday, sunday }) {
    const month = (date) => date.toLocaleDateString("en-GB", { month: "long" });
    return monday.getMonth() === sunday.getMonth()
      ? `${monday.getDate()}–${sunday.getDate()} ${month(sunday)}`
      : `${monday.getDate()} ${month(monday)} – ${sunday.getDate()} ${month(sunday)}`;
  }

  /* One edition per week: written on the first visit of the week, then kept */
  function currentEdition(person) {
    const week = isoWeek();
    const store = readJSON(EDITIONS_KEY, {});
    const editions = asArray(store.editions).filter((item) => item && STYLES[item.style]);
    let current = editions.find((item) => item.week === week.key);

    if (!current) {
      const reading = computeStyle(person);
      if (reading.isNew) return { isNew: true, week, editions };
      current = { week: week.key, createdAt: new Date().toISOString(), ...reading };
      delete current.isNew;
      editions.push(current);
      writeJSON(EDITIONS_KEY, { editions: editions.slice(-26) });
    }

    const index = editions.indexOf(current);
    const previous = editions.slice(0, index).reverse().find((item) => item.week !== current.week) || null;
    return { isNew: false, week, edition: current, number: index + 1, previous };
  }

  function weekInNumbers() {
    const { monday } = weekRange();
    const since = monday.getTime();
    const count = { saved: 0, viewed: 0, followed: 0 };
    asArray(safe(() => Forma.activity?.get?.(), [])).forEach((entry) => {
      if ((Date.parse(entry?.createdAt) || 0) < since) return;
      if (entry.type === "product_saved") count.saved += 1;
      if (entry.type === "product_viewed") count.viewed += 1;
      if (entry.type === "brand_followed") count.followed += 1;
    });
    return count;
  }

  const styleName = (id) => STYLES[id]?.name || "";
  const styleTitle = (edition) =>
    edition.second ? `${styleName(edition.style)}, with a ${styleName(edition.second)} edge` : `The ${styleName(edition.style)}`;

  let reading = null;

  /* ---------- How it works: shown once before the first edition, then on request ---------- */

  const INTRO_KEY = "forma_style_edition_intro_v1";
  let howOpen = null; /* null: decide by whether the member has seen it */

  function introHTML(isNew) {
    const steps = [
      ["We read your week", "Every Monday, Forma looks at what you saved, followed and told us you love."],
      ["We name your style", "One of seven Forma styles, with three words that describe how you dress."],
      ["You open it", "Like a story: your brands, materials and pieces of the week. Share it on Instagram if you like."]
    ];
    return `
      <div class="fh-edition__top">
        <span>Style Edition</span>
        <span>How it works</span>
      </div>
      <p class="fh-edition__intro-title">Your style, named every&nbsp;Monday.</p>
      <ol class="fh-edition__steps">${steps
        .map(
          ([title, text], index) => `
        <li><span>${String(index + 1).padStart(2, "0")}</span><strong>${title}</strong><em>${text}</em></li>`
        )
        .join("")}</ol>
      <div class="fh-edition__styles">
        <span>The seven Forma styles</span>
        <p>${Object.values(STYLES)
          .map((style) => `<b>${escapeHTML(style.name)}</b>`)
          .join("")}</p>
      </div>
      <div class="fh-edition__foot">
        <span>A new edition every Monday</span>
        <button class="fh-edition__open" type="button" data-fh-edition-reveal>${
          isNew ? "Got it" : "Show my edition"
        } <span aria-hidden="true">→</span></button>
      </div>`;
  }

  function renderEdition(person) {
    const element = root.querySelector("[data-fh-edition]");
    if (!element) return;
    reading = currentEdition(person);
    const range = weekRange();
    const nextDay = range.nextMonday.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    const showIntro = howOpen === true || (howOpen === null && !reading.isNew && !readJSON(INTRO_KEY, null));
    if (showIntro) {
      element.dataset.state = "intro";
      delete element.dataset.style;
      element.innerHTML = introHTML(reading.isNew);
      return;
    }

    if (reading.isNew) {
      element.dataset.state = "new";
      delete element.dataset.style;
      element.innerHTML = `
        <div class="fh-edition__top">
          <span>Style Edition · Week ${reading.week.week}</span>
          <button class="fh-edition__how" type="button" data-fh-edition-how>How it works</button>
        </div>
        <p class="fh-edition__kicker">Your first edition</p>
        <p class="fh-edition__word fh-edition__word--soft">Coming soon</p>
        <p class="fh-edition__words">Save a few pieces you love and follow your brands. Every Monday we read your taste and give it a name.</p>
        <div class="fh-edition__foot">
          <span>A new edition every Monday</span>
          <a class="fh-edition__open" href="/pages/your-forma-for-you">Start with your edit <span aria-hidden="true">→</span></a>
        </div>`;
      return;
    }

    const { edition, number, previous } = reading;
    const style = STYLES[edition.style];
    element.dataset.state = "ready";
    element.dataset.style = edition.style;
    element.innerHTML = `
      <div class="fh-edition__top">
        <span>Style Edition No. ${number} · Week ${reading.week.week}</span>
        <button class="fh-edition__how" type="button" data-fh-edition-how>How it works</button>
      </div>
      <p class="fh-edition__kicker">This week, you are</p>
      <p class="fh-edition__word">${escapeHTML(style.name)}</p>
      <p class="fh-edition__words">${style.words.map(escapeHTML).join('<span aria-hidden="true"> · </span>')}${
        edition.second ? `<span class="fh-edition__edge">with a ${escapeHTML(styleName(edition.second))} edge</span>` : ""
      }</p>
      <div class="fh-edition__foot">
        <span>${previous ? `Last week: ${escapeHTML(styleName(previous.style))}` : "Your first edition"} · Next on ${escapeHTML(nextDay)}</span>
        <button class="fh-edition__open" type="button" data-fh-story-open>Open your edition <span aria-hidden="true">→</span></button>
      </div>`;
  }

  /* ---------- The edition as a story, slide by slide ---------- */

  let storySlides = [];
  let storyIndex = 0;
  let storyReturn = null;

  function buildSlides() {
    if (!reading || reading.isNew) return [];
    const { edition, number, previous } = reading;
    const style = STYLES[edition.style];
    const range = weekRange();
    const numbers = weekInNumbers();
    const nextDay = range.nextMonday.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
    const slides = [];

    slides.push(`
      <p class="fh-slide__kicker">Style Edition No. ${number} · Week ${reading.week.week}</p>
      <p class="fh-slide__lead">This week, you are</p>
      <p class="fh-slide__word">${escapeHTML(style.name)}</p>
      <p class="fh-slide__words">${style.words.map(escapeHTML).join(" · ")}</p>
      <p class="fh-slide__text">${escapeHTML(style.line)}</p>`);

    const stats = [
      [numbers.saved, "pieces saved"],
      [numbers.viewed, "pieces explored"],
      [numbers.followed, numbers.followed === 1 ? "brand followed" : "brands followed"]
    ].filter(([value]) => value > 0);
    slides.push(`
      <p class="fh-slide__kicker">Your week in numbers</p>
      ${
        stats.length
          ? `<ul class="fh-slide__stats">${stats
              .map(([value, label]) => `<li><strong>${formatNumber(value)}</strong><span>${escapeHTML(label)}</span></li>`)
              .join("")}</ul>`
          : `<p class="fh-slide__lead">A quiet week.</p><p class="fh-slide__text">Your edition draws on everything you have loved so far.</p>`
      }`);

    if (edition.brands?.length) {
      slides.push(`
        <p class="fh-slide__kicker">The brands that defined it</p>
        <ol class="fh-slide__list">${edition.brands
          .map((brand, index) => `<li><span>${String(index + 1).padStart(2, "0")}</span>${escapeHTML(brand)}</li>`)
          .join("")}</ol>`);
    }

    if (edition.materials?.length || edition.colours?.length) {
      slides.push(`
        <p class="fh-slide__kicker">What you reached for</p>
        ${edition.materials?.length ? `<p class="fh-slide__pair"><span>Materials</span>${escapeHTML(listWords(edition.materials.map(capitalise)))}</p>` : ""}
        ${edition.colours?.length ? `<p class="fh-slide__pair"><span>Colours</span>${escapeHTML(listWords(edition.colours.map(capitalise)))}</p>` : ""}`);
    }

    if (edition.pieces?.length) {
      slides.push(`
        <p class="fh-slide__kicker">The pieces that said it best</p>
        <div class="fh-slide__pieces">${edition.pieces
          .map(
            (piece) => `
          <a href="/products/${encodeURIComponent(piece.handle)}">
            <img src="${escapeHTML(sizedImage(piece.image, 400))}" alt="${escapeHTML(piece.title)}" loading="lazy">
            <span>${escapeHTML(piece.vendor)}</span>
          </a>`
          )
          .join("")}</div>`);
    }

    slides.push(`
      <p class="fh-slide__kicker">Until next week</p>
      ${
        previous
          ? `<p class="fh-slide__lead">Last week you were ${escapeHTML(styleName(previous.style))}.${previous.style === edition.style ? " You stayed true." : ""}</p>`
          : `<p class="fh-slide__lead">This is your first edition.</p>`
      }
      <p class="fh-slide__word fh-slide__word--sm">${escapeHTML(styleTitle(edition))}</p>
      <p class="fh-slide__text">Your next edition arrives ${escapeHTML(nextDay)}. Everything you save and follow until then shapes it.</p>
      <div class="fh-slide__actions">
        <button class="fh-button fh-button--light" type="button" data-fh-share>
          <span data-fh-share-label>${canShareFiles ? "Share to Instagram" : "Save for Instagram"}</span><span aria-hidden="true">↗</span>
        </button>
        <a class="fh-slide__link" href="/pages/your-forma-for-you">See your edit →</a>
      </div>
      <p class="fh-slide__hint">${
        canShareFiles
          ? "Opens your share menu. Choose Instagram to add it to your story."
          : "Saves a story-sized image you can post to Instagram."
      }</p>`);

    return slides;
  }

  function showSlide(index) {
    const story = root.querySelector("[data-fh-story]");
    storyIndex = Math.max(0, Math.min(storySlides.length - 1, index));
    story.querySelector("[data-fh-story-content]").innerHTML = `<div class="fh-slide" data-style="${escapeHTML(reading.edition.style)}">${storySlides[storyIndex]}</div>`;
    story.querySelector("[data-fh-story-progress]").innerHTML = storySlides
      .map((_, i) => `<span class="${i < storyIndex ? "is-done" : i === storyIndex ? "is-current" : ""}"></span>`)
      .join("");
    story.querySelector("[data-fh-story-prev]").disabled = storyIndex === 0;
    story.querySelector("[data-fh-story-next]").disabled = storyIndex === storySlides.length - 1;
    story.querySelector("[data-fh-story-count]").textContent = `${storyIndex + 1} / ${storySlides.length}`;
  }

  function openStory(trigger) {
    const story = root.querySelector("[data-fh-story]");
    storySlides = buildSlides();
    if (!story || !storySlides.length) return;
    storyReturn = trigger || document.activeElement;
    story.hidden = false;
    document.documentElement.classList.add("fh-story-open");
    showSlide(0);
    prepareShare();
    story.querySelector("[data-fh-story-close]").focus();
    safe(() => Forma.activity?.add?.("style_edition_opened", { entityType: "edition", entityId: reading.edition.week, source: "your-forma" }));
  }

  function closeStory() {
    const story = root.querySelector("[data-fh-story]");
    if (!story || story.hidden) return;
    story.hidden = true;
    document.documentElement.classList.remove("fh-story-open");
    /* The edition card may have re-rendered meanwhile */
    const target = storyReturn?.isConnected ? storyReturn : root.querySelector("[data-fh-story-open]");
    target?.focus?.();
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

  const ARROWS = `
    <span class="fh-arrows">
      <button type="button" data-fh-rail-dir="-1" aria-label="Previous" disabled>←</button>
      <button type="button" data-fh-rail-dir="1" aria-label="Next">→</button>
    </span>`;

  function sectionHead(eyebrow, title, link, { arrows = false } = {}) {
    return `
      <div class="fh-head fh-head--row fh-head--count">
        <div>
          <p class="fy-eyebrow">${escapeHTML(eyebrow)}</p>
          <h2 class="fh-head__title">${title}</h2>
        </div>
        <div class="fh-head__actions">
          ${link ? `<a class="fh-link" href="${escapeHTML(link.href)}">${escapeHTML(link.label)} →</a>` : ""}
          ${arrows ? ARROWS : ""}
        </div>
      </div>`;
  }

  /* A horizontal rail: a few cards in view, the rest a swipe away */
  const rail = (cards, visible) =>
    `<div class="fh-rail" style="--fh-visible:${visible}"><div class="fh-rail__track" data-fh-rail-track>${cards}</div></div>`;

  /* An editorial split: words on the left, pieces on the right */
  function split({ eyebrow, title, meta, link, body, arrows }) {
    return `
      <div class="fh-split">
        <div class="fh-split__intro">
          <p class="fy-eyebrow fh-count">${escapeHTML(eyebrow)}</p>
          <h2 class="fh-split__title">${title}</h2>
          ${meta ? `<p class="fh-split__meta">${meta}</p>` : ""}
          <div class="fh-split__actions">
            ${link ? `<a class="fh-link" href="${escapeHTML(link.href)}">${escapeHTML(link.label)} →</a>` : ""}
            ${arrows ? ARROWS : ""}
          </div>
        </div>
        <div class="fh-split__body">${body}</div>
      </div>`;
  }

  function updateArrows(track) {
    const scope = track.closest("section");
    if (!scope) return;
    const max = track.scrollWidth - track.clientWidth - 2;
    const prev = scope.querySelector('[data-fh-rail-dir="-1"]');
    const next = scope.querySelector('[data-fh-rail-dir="1"]');
    if (prev) prev.disabled = track.scrollLeft <= 2;
    if (next) next.disabled = track.scrollLeft >= max;
    scope.querySelector(".fh-arrows")?.classList.toggle("is-static", max <= 0);
  }

  const refreshRails = () => root.querySelectorAll("[data-fh-rail-track]").forEach(updateArrows);

  /* ========================================================
     5. TODAY'S EDIT
     ======================================================== */

  let edit = null;
  const EDIT_SIZE = 8;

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
        { label: "See your full edit", href: "/pages/your-forma-for-you" },
        { arrows: products.length > 4 }
      )}
      ${rail(products.map((product, index) => card(product, { index })).join(""), 4)}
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
    const live = desires.filter((product) => !product.missing);

    if (!live.length) {
      /* Real pieces to start with, not an empty frame: the ones after today's edit */
      const shown = new Set(asArray(edit?.rails?.todaysEdit).map((product) => product.handle));
      const starters = [...asArray(edit?.rails?.more), ...asArray(edit?.rails?.todaysEdit)]
        .filter((product, index, list) => product?.handle && list.findIndex((item) => item.handle === product.handle) === index)
        .sort((a, b) => Number(shown.has(a.handle)) - Number(shown.has(b.handle)))
        .slice(0, 3);

      element.innerHTML = split({
        eyebrow: "My Desires",
        title: "Nothing saved yet.",
        meta: "Tap the heart on anything you love. It lands here, and we let you know when the price drops.",
        link: { label: "Start with your edit", href: "/pages/your-forma-for-you" },
        body: starters.length
          ? rail(
              starters
                .map((product, index) => card(product, { index, dismissable: false, reason: "Tap ♡ to keep it here" }))
                .join(""),
              3
            )
          : ""
      });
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

    const reduced = live.filter((product) => product.compareAt > product.price).length;
    const soldOut = live.filter((product) => product.available === false).length;
    const meta = [
      `${formatNumber(person.saved.length)} saved`,
      reduced ? `${reduced} reduced` : "",
      soldOut ? `${soldOut} sold out` : ""
    ]
      .filter(Boolean)
      .map((part) => `<span>${escapeHTML(part)}</span>`)
      .join("");

    const shown = live.slice(0, 8);
    element.innerHTML = split({
      eyebrow: "My Desires",
      title: "What you keep coming back to.",
      meta,
      link: { label: `All ${person.saved.length} desires`, href: "/pages/your-forma-my-desires" },
      arrows: shown.length > 3,
      body: rail(
        shown
          .map((product, index) =>
            card(product, { index, dismissable: false, reason: reason(product), status: desireStatus(product) })
          )
          .join(""),
        3
      )
    });
  }

  /* ========================================================
     7. NEW FROM YOUR BRANDS
     ======================================================== */

  function renderBrands(person) {
    const element = root.querySelector("[data-fh-brands]");
    element.id = "fh-brands";
    const products = asArray(edit?.rails?.newFromFollowed).slice(0, 8);

    /* Not following anyone yet: the houses below invite them to */
    if (!person.followed.length) {
      element.hidden = true;
      return;
    }
    if (!products.length) {
      element.hidden = true;
      return;
    }

    const names = [...new Set(products.map((product) => product.vendor))].slice(0, 3);
    element.hidden = false;
    element.innerHTML = split({
      eyebrow: "Your brands",
      title: `New from ${escapeHTML(listWords(names))}.`,
      meta: `<span>${escapeHTML(plural(person.followed.length, "brand followed", "brands followed"))}</span>`,
      link: { label: "See all", href: "/pages/your-forma-for-you" },
      arrows: products.length > 3,
      body: rail(products.map((product, index) => card(product, { index })).join(""), 3)
    });
  }

  /* ========================================================
     THE HOUSES OF FORMA: the brands members find on Forma
     ======================================================== */

  function renderHouses(person) {
    const element = root.querySelector("[data-fh-houses]");
    if (!element) return;

    /* The brands behind today's edit, with the first piece of each as its picture */
    const houses = new Map();
    asArray(edit?.ranked).forEach((product) => {
      const name = product?.vendor;
      if (!name) return;
      const house = houses.get(name) || { name, count: 0, image: "" };
      house.count += 1;
      if (!house.image && product.image) house.image = product.image;
      houses.set(name, house);
    });

    const followed = new Set(person.followed.map((brand) => lower(brand.name || brand.handle)));
    const isFollowed = (house) => followed.has(lower(house.name));
    const shown = [...houses.values()]
      .sort((a, b) => isFollowed(b) - isFollowed(a) || b.count - a.count)
      .slice(0, 4);

    if (shown.length < 2) {
      element.hidden = true;
      return;
    }

    const following = [...houses.values()].filter(isFollowed).length;
    const tile = (house) => `
      <a class="fh-house" href="/collections/vendors?q=${encodeURIComponent(house.name)}">
        <span class="fh-house__media">
          ${house.image
            ? `<img src="${escapeHTML(sizedImage(house.image, 600))}" alt="" loading="lazy">`
            : `<span class="fh-house__initial" aria-hidden="true">${escapeHTML(house.name.charAt(0))}</span>`}
        </span>
        <span class="fh-house__name">${escapeHTML(house.name)}</span>
        <span class="fh-house__meta">
          ${isFollowed(house) ? `<span class="fh-house__following">Following</span>` : ""}
          <span>${formatNumber(house.count)} ${house.count === 1 ? "piece" : "pieces"} for you</span>
        </span>
      </a>`;

    element.hidden = false;
    element.innerHTML = split({
      eyebrow: "The houses of Forma",
      title: "The brands behind your edit.",
      meta: [
        `${formatNumber(houses.size)} ${houses.size === 1 ? "brand" : "brands"} in your edit`,
        following ? `You follow ${formatNumber(following)}` : ""
      ]
        .filter(Boolean)
        .map((part) => `<span>${escapeHTML(part)}</span>`)
        .join(""),
      link: following
        ? { label: "Discover every brand", href: "/pages/brands" }
        : { label: "Follow your first brand", href: "/pages/brands" },
      body: `<div class="fh-houses__grid">${shown.map(tile).join("")}</div>`
    });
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
    root.querySelectorAll(".fh > section, .fh-index").forEach((node) => {
      node.classList.add("fh-reveal");
      observer.observe(node);
    });
  }

  /* ========================================================
     NAVIGATION COUNTS
     ======================================================== */

  function profileCompleteness() {
    const profile = safe(() => Forma.profile?.get?.(), null);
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

  /* The menu shows one live figure per function; the words say what it is for */
  function renderCounts(person, pass) {
    const figure = (key, value) => {
      const node = root.querySelector(`[data-fh-figure="${key}"]`);
      if (!node) return;
      node.textContent = value ?? "";
      node.classList.toggle("is-empty", value == null || value === "");
    };
    const pad = (n) => (Number(n) ? String(n).padStart(2, "0") : "0");

    figure("edit", editProducts().length ? pad(editProducts().length) : null);
    figure("saved", pad(person.saved.length));
    figure("collections", pad(person.collections.length));
    figure("passport", pass ? formatNumber(pass.points) : null);

    const { monday } = weekRange();
    figure(
      "activity",
      pad(asArray(safe(() => Forma.activity?.get?.(), [])).filter((entry) => (Date.parse(entry?.createdAt) || 0) >= monday.getTime()).length)
    );

    const complete = profileCompleteness();
    figure("membership", complete == null ? null : `${complete}%`);
  }

  /* ========================================================
     DOCK: the menu stays at hand once it scrolls away
     ======================================================== */

  function setupDock() {
    const nav = root.querySelector("[data-fh-nav]");
    const dock = root.querySelector("[data-fh-dock]");
    if (!nav || !dock || !("IntersectionObserver" in window)) return;
    new IntersectionObserver(
      ([entry]) => {
        const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        dock.classList.toggle("is-shown", show);
        dock.inert = !show;
      },
      { threshold: 0 }
    ).observe(nav);
  }

  /* ========================================================
     SHARE: the edition as an Instagram story image (1080×1920)
     ======================================================== */

  const canShareFiles = (() => {
    try {
      return Boolean(
        navigator.canShare?.({ files: [new File([""], "edition.png", { type: "image/png" })] })
      );
    } catch (error) {
      return false;
    }
  })();

  function loadLogo() {
    return new Promise((resolve) => {
      const src = root.dataset.logo;
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function fitFont(ctx, text, family, max, width, weight = 400) {
    let size = max;
    do {
      ctx.font = `${weight} ${size}px ${family}`;
      size -= 4;
    } while (ctx.measureText(text).width > width && size > 40);
    return size + 4;
  }

  function spaced(ctx, text, x, y, spacing, align = "left") {
    const chars = [...text];
    const width = chars.reduce((sum, char) => sum + ctx.measureText(char).width + spacing, -spacing);
    let cursor = align === "right" ? x - width : x;
    ctx.textAlign = "left";
    chars.forEach((char) => {
      ctx.fillText(char, cursor, y);
      cursor += ctx.measureText(char).width + spacing;
    });
  }

  function wrap(ctx, text, x, y, width, lineHeight) {
    const wordsList = text.split(" ");
    let line = "";
    wordsList.forEach((word) => {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > width && line) {
        ctx.fillText(line, x, y);
        line = word;
        y += lineHeight;
      } else {
        line = test;
      }
    });
    if (line) ctx.fillText(line, x, y);
    return y + lineHeight;
  }

  async function drawEdition(withLogo = true) {
    const { edition, number, week } = reading;
    const style = STYLES[edition.style];
    const W = 1080;
    const H = 1920;
    const M = 96;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    const family = getComputedStyle(root).fontFamily || "Helvetica, Arial, sans-serif";
    const ink = "#f5f4ef";
    const muted = "rgba(245, 244, 239, 0.56)";
    const line = "rgba(245, 244, 239, 0.18)";

    ctx.fillStyle = "#151514";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W, 0, 0, W, 0, W * 1.1);
    glow.addColorStop(0, "rgba(245, 244, 239, 0.10)");
    glow.addColorStop(1, "rgba(245, 244, 239, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "alphabetic";

    /* Top: edition and week */
    ctx.fillStyle = ink;
    ctx.font = `400 26px ${family}`;
    spaced(ctx, `STYLE EDITION NO. ${number}`, M, 170, 5);
    ctx.fillStyle = muted;
    spaced(ctx, `WEEK ${week.week} · ${rangeLabel(weekRange()).toUpperCase()}`, W - M, 170, 5, "right");
    ctx.fillStyle = line;
    ctx.fillRect(M, 210, W - M * 2, 2);

    /* The word */
    ctx.fillStyle = muted;
    ctx.font = `400 44px ${family}`;
    ctx.fillText("This week, I am", M, 700);
    ctx.fillStyle = ink;
    const size = fitFont(ctx, style.name, family, 250, W - M * 2);
    ctx.font = `400 ${size}px ${family}`;
    ctx.fillText(style.name, M - size * 0.04, 700 + size * 0.95);
    let y = 700 + size * 0.95 + 96;
    ctx.font = `400 50px ${family}`;
    ctx.fillText(style.words.join(" · "), M, y);
    if (edition.second) {
      y += 70;
      ctx.fillStyle = muted;
      ctx.font = `italic 400 40px ${family}`;
      ctx.fillText(`with a ${styleName(edition.second)} edge`, M, y);
    }

    /* What defined it */
    y = Math.max(y + 130, 1240);
    ctx.fillStyle = line;
    ctx.fillRect(M, y - 70, W - M * 2, 2);
    const rows = [
      ["BRANDS", listWords(asArray(edition.brands))],
      ["MATERIALS", listWords(asArray(edition.materials).map(capitalise))],
      ["COLOURS", listWords(asArray(edition.colours).map(capitalise))]
    ].filter(([, value]) => value);
    rows.forEach(([label, value]) => {
      if (y > H - 330) return;
      ctx.fillStyle = muted;
      ctx.font = `400 24px ${family}`;
      spaced(ctx, label, M, y, 4);
      ctx.fillStyle = ink;
      ctx.font = `400 40px ${family}`;
      y = wrap(ctx, value, M, y + 56, W - M * 2, 50) + 40;
    });

    /* Signature */
    ctx.fillStyle = line;
    ctx.fillRect(M, H - 230, W - M * 2, 2);
    const logo = withLogo ? await loadLogo() : null;
    if (logo) {
      const lw = 260;
      const lh = (lw * (logo.naturalHeight || 200)) / (logo.naturalWidth || 976);
      const mark = document.createElement("canvas");
      mark.width = lw;
      mark.height = lh;
      const mctx = mark.getContext("2d");
      mctx.drawImage(logo, 0, 0, lw, lh);
      mctx.globalCompositeOperation = "source-in";
      mctx.fillStyle = ink;
      mctx.fillRect(0, 0, lw, lh);
      ctx.drawImage(mark, M, H - 170 - lh / 2);
    } else {
      ctx.fillStyle = ink;
      ctx.font = `500 52px ${family}`;
      spaced(ctx, "FORMA", M, H - 150, 14);
    }
    ctx.fillStyle = muted;
    ctx.font = `400 28px ${family}`;
    ctx.textAlign = "right";
    ctx.fillText(location.hostname.replace(/^www\./, ""), W - M, H - 182);
    ctx.fillText("A new edition every Monday", W - M, H - 136);

    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("empty"))), "image/png");
      } catch (error) {
        reject(error);
      }
    });
  }

  /* Drawn ahead, when the story opens: Safari only allows sharing straight from the tap */
  let shareFile = null;
  let sharePending = null;

  function prepareShare() {
    shareFile = null;
    if (!reading || reading.isNew) return (sharePending = null);
    const name = `forma-style-edition-week-${reading.week.week}.png`;
    sharePending = drawEdition(true)
      .catch(() => drawEdition(false)) /* a logo from another origin blocks the export */
      .then((blob) => (shareFile = new File([blob], name, { type: "image/png" })))
      .catch(() => null);
    return sharePending;
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    Forma.toast?.info?.("Image saved. Add it to your Instagram story.");
  }

  async function shareEdition(button) {
    if (!reading || reading.isNew || button.disabled) return;
    const label = button.querySelector("[data-fh-share-label]");
    const original = label?.textContent;

    if (!shareFile) {
      button.disabled = true;
      if (label) label.textContent = "Preparing…";
      await (sharePending || prepareShare());
      button.disabled = false;
      if (label) label.textContent = original;
    }
    const file = shareFile;
    if (!file) {
      Forma.toast?.info?.("We could not create the image. Please try again.");
      return;
    }

    try {
      if (canShareFiles && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "My Forma Style Edition",
          text: `This week, I am ${styleName(reading.edition.style)}.`
        });
      } else {
        download(file);
      }
      safe(() => Forma.activity?.add?.("style_edition_shared", { entityType: "edition", entityId: reading.edition.week, source: "your-forma" }));
    } catch (error) {
      if (error?.name === "AbortError") return;
      /* Sharing refused (e.g. the tap expired while drawing): save the image instead */
      download(file);
    }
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
    renderEdition(person);
    renderNews(news);
    renderEdit(person);
    renderDesires(person, desires);
    renderBrands(person);
    renderCounts(person, pass);
    renderHouses(person);
    requestAnimationFrame(refreshRails);
  }

  /* ========================================================
     EVENTS
     ======================================================== */

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-fh-edition-how]")) {
      howOpen = true;
      renderEdition(member());
      root.querySelector("[data-fh-edition-reveal]")?.focus();
      return;
    }
    if (event.target.closest("[data-fh-edition-reveal]")) {
      writeJSON(INTRO_KEY, { seenAt: new Date().toISOString() });
      howOpen = false;
      renderEdition(member());
      root.querySelector("[data-fh-edition]")?.classList.add("is-revealed");
      (root.querySelector("[data-fh-story-open]") || root.querySelector("[data-fh-edition-how]"))?.focus();
      return;
    }

    const share = event.target.closest("[data-fh-share]");
    if (share) return shareEdition(share);
    const dir = event.target.closest("[data-fh-rail-dir]");
    if (dir) {
      const track = dir.closest("section")?.querySelector("[data-fh-rail-track]");
      track?.scrollBy({ left: Number(dir.dataset.fhRailDir) * track.clientWidth * 0.85, behavior: "smooth" });
      return;
    }
    /* Tap the story like on Instagram: left third back, the rest forward */
    const content = event.target.closest("[data-fh-story-content]");
    if (content && !event.target.closest("a, button")) {
      const box = content.getBoundingClientRect();
      return showSlide(storyIndex + (event.clientX - box.left < box.width * 0.33 ? -1 : 1));
    }

    const opener = event.target.closest("[data-fh-story-open]");
    if (opener) return openStory(opener);
    if (event.target.closest("[data-fh-story-close]") || event.target.matches("[data-fh-story]")) return closeStory();
    if (event.target.closest("[data-fh-story-next]")) return showSlide(storyIndex + 1);
    if (event.target.closest("[data-fh-story-prev]")) return showSlide(storyIndex - 1);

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

  document.addEventListener("keydown", (event) => {
    const story = root.querySelector("[data-fh-story]");
    if (!story || story.hidden) return;
    if (event.key === "Escape") closeStory();
    if (event.key === "ArrowRight") showSlide(storyIndex + 1);
    if (event.key === "ArrowLeft") showSlide(storyIndex - 1);
    if (event.key === "Tab") {
      /* keep focus inside the story */
      const focusable = [...story.querySelectorAll("a[href], button:not([disabled])")];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  /* Swipe: sideways between slides, down to close */
  let touch = null;
  root.addEventListener("touchstart", (event) => {
    if (!event.target.closest("[data-fh-story]") || event.touches.length !== 1) return;
    touch = { x: event.touches[0].clientX, y: event.touches[0].clientY };
  }, { passive: true });
  root.addEventListener("touchend", (event) => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.x;
    const dy = event.changedTouches[0].clientY - touch.y;
    touch = null;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) return closeStory();
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) showSlide(storyIndex + (dx < 0 ? 1 : -1));
  }, { passive: true });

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
  setupDock();
  root.addEventListener("scroll", (event) => {
    if (event.target.matches?.("[data-fh-rail-track]")) updateArrows(event.target);
  }, true);
  window.addEventListener("resize", () => refreshRails());

  load().catch((error) => {
    console.warn("[Forma Home] Could not load", error);
    root.classList.remove("is-loading");
    renderAll();
  });
})();
