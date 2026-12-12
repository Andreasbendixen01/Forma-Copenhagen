/* ==========================================================
   FORMA — STYLE EDITION
   One Forma word for the member's style, published every
   Monday and opened as a story that can be shared on
   Instagram. Lives in "Your style this week" on For You.

   Renders into [data-forma-style-edition]:
     [data-fse-card]   the edition in the champagne box
     [data-fh-story]   the story overlay
   ========================================================== */

(function () {
  "use strict";

  const root = document.querySelector("[data-forma-style-edition]");
  if (!root) return;

  const Forma = (window.Forma = window.Forma || {});
  const DAY = 86400000;
  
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

  const formatNumber = (value) => new Intl.NumberFormat("en-GB").format(Math.round(value));

  function sizedImage(src, width) {
    if (!src) return "";
    const url = src.startsWith("//") ? `https:${src}` : src;
    return `${url}${url.includes("?") ? "&" : "?"}width=${width}`;
  }


  function listWords(items) {
    const list = items.filter(Boolean);
    if (list.length <= 1) return list[0] || "";
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  }

  const lower = (value) => String(value || "").toLowerCase();

  /* ========================================================
     MEMBER
     ======================================================== */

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
        <button class="fh-slide__link" type="button" data-fh-story-close>Back to your edit →</button>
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
    safe(() => Forma.activity?.add?.("style_edition_opened", { entityType: "edition", entityId: reading.edition.week, source: "for-you" }));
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
      safe(() => Forma.activity?.add?.("style_edition_shared", { entityType: "edition", entityId: reading.edition.week, source: "for-you" }));
    } catch (error) {
      if (error?.name === "AbortError") return;
      /* Sharing refused (e.g. the tap expired while drawing): save the image instead */
      download(file);
    }
  }

  /* ========================================================
     LOAD + RENDER

  /* ========================================================
     THE CARD: "Your style this week"
     ======================================================== */

  let edit = null;
  let desires = [];

  function renderEdition(person = member()) {
    const element = root.querySelector("[data-fse-card]");
    if (!element) return;
    reading = currentEdition(person);
    const nextDay = weekRange().nextMonday.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

    const showIntro = howOpen === true || (howOpen === null && !reading.isNew && !readJSON(INTRO_KEY, null));
    element.dataset.state = showIntro ? "intro" : reading.isNew ? "new" : "ready";

    if (showIntro) {
      element.innerHTML = `
        <p class="fse-label">How the Style Edition works</p>
        <ol class="fse-steps">
          <li><strong>We read your week.</strong> What you saved, followed and told us you love.</li>
          <li><strong>We name your style.</strong> One of seven Forma styles: ${Object.values(STYLES)
            .map((style) => escapeHTML(style.name))
            .join(", ")}.</li>
          <li><strong>You open it.</strong> Like a story, ready to share on Instagram.</li>
        </ol>
        <button class="fse-link" type="button" data-fh-edition-reveal>${reading.isNew ? "Got it" : "Show my style"} <span aria-hidden="true">→</span></button>`;
      return;
    }

    if (reading.isNew) {
      element.innerHTML = `
        <p class="fse-label">Your style this week</p>
        <p class="fse-word fse-word--soft">Coming <br>soon.</p>
        <p class="fse-words">Save a few pieces you love and follow your brands. Every Monday we give your style a name.</p>
        <div class="fse-actions">
          <button class="fse-link" type="button" data-fh-edition-how>How it works</button>
        </div>`;
      return;
    }

    const { edition, previous } = reading;
    const style = STYLES[edition.style];
    element.dataset.style = edition.style;
    element.innerHTML = `
      <p class="fse-label">Your style this week</p>
      <p class="fse-word">The <br>${escapeHTML(style.name)}.</p>
      <p class="fse-words">${style.words.map(escapeHTML).join(" · ")}${
        edition.second ? `<span class="fse-edge">with a ${escapeHTML(styleName(edition.second))} edge</span>` : ""
      }</p>
      <p class="fse-meta">${previous ? `Last week: ${escapeHTML(styleName(previous.style))}` : "Your first edition"} · Next on ${escapeHTML(nextDay)}</p>
      <div class="fse-actions">
        <button class="fse-link" type="button" data-fh-story-open>Your Style Edition <span aria-hidden="true">→</span></button>
        <button class="fse-link fse-link--quiet" type="button" data-fh-edition-how>How it works</button>
      </div>`;
  }

  async function load() {
    const person = member();
    const engine = Forma.forYou;
    if (engine) {
      const saved = person.saved.slice().reverse();
      const [built, resolved] = await Promise.all([
        engine.build().catch(() => null),
        saved.length ? engine.resolve(saved).catch(() => []) : Promise.resolve([])
      ]);
      edit = built;
      desires = asArray(resolved);
    }
    renderEdition(person);
    root.classList.remove("is-loading");
  }

  /* ========================================================
     EVENTS
     ======================================================== */

  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-fh-edition-how]")) {
      howOpen = true;
      renderEdition();
      root.querySelector("[data-fh-edition-reveal]")?.focus();
      return;
    }
    if (event.target.closest("[data-fh-edition-reveal]")) {
      writeJSON(INTRO_KEY, { seenAt: new Date().toISOString() });
      howOpen = false;
      renderEdition();
      (root.querySelector("[data-fh-story-open]") || root.querySelector("[data-fh-edition-how]"))?.focus();
      return;
    }

    const share = event.target.closest("[data-fh-share]");
    if (share) return shareEdition(share);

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
    timer = setTimeout(() => load().catch(() => renderEdition()), 400);
  };
  document.addEventListener("forma:saved-products-updated", later);
  document.addEventListener("forma:followed-brands-updated", later);
  document.addEventListener("forma:profile-updated", later);

  load().catch((error) => {
    console.warn("[Forma Style Edition] Could not load", error);
    root.classList.remove("is-loading");
    renderEdition();
  });
})();
