/* ==========================================================
   FORMA — DISCOVER PAGES
   Small helpers only. The pages work without this file;
   it adds numbering, the chapter index, tabs, filters,
   story dots and "Following" marks.
   ========================================================== */

(function () {
  "use strict";

  // Every Discover section links this file; run it once.
  if (window.FormaDiscover) return;
  window.FormaDiscover = true;

  const pad = n => String(n).padStart(2, "0");

  /* Chapters and stories are numbered in page order, so
     moving a section in the theme editor never needs a
     manual renumber. */
  function numberAll() {
    ["chapter", "story"].forEach(kind => {
      document
        .querySelectorAll(`[data-fdx-count="${kind}"]`)
        .forEach((el, i) => {
          el.querySelectorAll("[data-fdx-num]").forEach(slot => {
            slot.textContent = pad(i + 1);
          });
        });
    });
  }

  /* "In this edit": built from the chapters on the page. */
  function buildIndex() {
    document.querySelectorAll("[data-fdx-index]").forEach(index => {
      const list = index.querySelector("[data-fdx-index-list]");
      if (!list) return;

      const chapters = [
        ...document.querySelectorAll('[data-fdx-count="chapter"][id]')
      ].filter(el => el.dataset.fdxName);

      list.innerHTML = "";

      chapters.forEach((chapter, i) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = `#${chapter.id}`;

        const num = document.createElement("span");
        num.className = "fdx-index__num";
        num.textContent = pad(i + 1);

        const name = document.createElement("span");
        name.className = "fdx-index__name";
        name.textContent = chapter.dataset.fdxName;

        a.append(num, name);
        li.append(a);
        list.append(li);
      });

      index.hidden = chapters.length < 2;
    });
  }

  /* Trending: one panel per tab. */
  function initTabs(root) {
    root.querySelectorAll("[data-fdx-tabs]").forEach(tabs => {
      if (tabs.dataset.fdxReady) return;
      tabs.dataset.fdxReady = "1";

      const buttons = [...tabs.querySelectorAll('[role="tab"]')];
      const section = tabs.closest("[data-fdx-trend]");

      const select = button => {
        buttons.forEach(b => {
          const on = b === button;
          b.setAttribute("aria-selected", String(on));
          b.tabIndex = on ? 0 : -1;
          const panel = section.querySelector(`#${b.getAttribute("aria-controls")}`);
          if (panel) panel.hidden = !on;
        });
      };

      buttons.forEach((button, i) => {
        button.addEventListener("click", () => select(button));
        button.addEventListener("keydown", event => {
          const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          event.preventDefault();
          const next = buttons[(i + step + buttons.length) % buttons.length];
          select(next);
          next.focus();
        });
      });
    });
  }

  /* Selected brands: filter by department. */
  function initBrandFilter(root) {
    root.querySelectorAll("[data-fdx-brand-filter]").forEach(bar => {
      if (bar.dataset.fdxReady) return;
      bar.dataset.fdxReady = "1";

      const section = bar.closest("[data-fdx-brands]");
      const chips = [...bar.querySelectorAll("[data-fdx-filter]")];

      chips.forEach(chip => {
        chip.addEventListener("click", () => {
          const value = chip.dataset.fdxFilter;
          chips.forEach(c => c.setAttribute("aria-pressed", String(c === chip)));
          section.querySelectorAll("[data-fdx-dept]").forEach(brand => {
            const depts = brand.dataset.fdxDept.split("|");
            brand.hidden = value !== "all" && !depts.includes(value);
          });
        });
      });
    });
  }

  /* Shop the story: a dot points to its product row. */
  function initDots(root) {
    root.querySelectorAll("[data-fdx-story]").forEach(story => {
      if (story.dataset.fdxReady) return;
      story.dataset.fdxReady = "1";

      const setActive = key => {
        story.querySelectorAll("[data-fdx-key]").forEach(el => {
          el.classList.toggle("is-active", el.dataset.fdxKey === key);
        });
      };

      story.querySelectorAll(".fdx-dot").forEach(dot => {
        dot.addEventListener("click", () => {
          const key = dot.dataset.fdxKey;
          setActive(key);
          const row = story.querySelector(`.fdx-item[data-fdx-key="${key}"]`);
          if (row && window.matchMedia("(max-width: 999px)").matches) {
            row.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
      });

      story.querySelectorAll(".fdx-item").forEach(row => {
        row.addEventListener("mouseenter", () => setActive(row.dataset.fdxKey));
        row.addEventListener("mouseleave", () => setActive(""));
      });
    });
  }

  /* A–Z: mark the brands the visitor follows. */
  function markFollowing() {
    const module = window.Forma && window.Forma.followedBrands;
    document.querySelectorAll("[data-fdx-follow-mark]").forEach(mark => {
      const following = !!(module && module.isFollowing(mark.dataset.fdxFollowMark));
      mark.textContent = following ? "Following" : "→";
    });
  }

  /* Behind the Brands: every film opens in its own player.
     Chapters jump to their time. A #film- link opens the film
     straight away, so other pages can link to it. */
  function playAt(dialog, seconds) {
    const player = dialog.querySelector("[data-fdx-player]");
    if (!player) return;

    const video = player.querySelector("video");
    if (video) {
      try { video.currentTime = seconds; } catch (e) { /* not loaded yet */ }
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
      return;
    }

    const kind = player.dataset.kind;
    const id = player.dataset.id;
    if (!kind || !id) return;

    const t = Math.max(0, Math.floor(seconds || 0));
    const src = kind === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1&start=${t}`
      : `https://player.vimeo.com/video/${encodeURIComponent(id)}?autoplay=1#t=${t}s`;

    let frame = player.querySelector("iframe");
    if (!frame) {
      frame = document.createElement("iframe");
      frame.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.title = player.dataset.title || "";
      player.append(frame);
    }
    frame.src = src;
  }

  function stopFilm(dialog) {
    const player = dialog.querySelector("[data-fdx-player]");
    if (player) {
      const video = player.querySelector("video");
      if (video) video.pause();
      const frame = player.querySelector("iframe");
      if (frame) frame.remove();
    }
    if (location.hash === `#${dialog.id}`) {
      history.replaceState(null, "", location.pathname + location.search);
    }
  }

  function openFilm(id, seconds) {
    const dialog = document.getElementById(id);
    if (!dialog || dialog.tagName !== "DIALOG") return;
    if (!dialog.open) {
      if (dialog.showModal) dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    playAt(dialog, seconds || 0);
    if (location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`);
  }

  function initFilms(root) {
    const sections = root.matches && root.matches("[data-fdx-films]")
      ? [root]
      : [...root.querySelectorAll("[data-fdx-films]")];

    sections.forEach(section => {
      if (section.dataset.fdxReady) return;
      section.dataset.fdxReady = "1";

      section.addEventListener("click", event => {
        const opener = event.target.closest("[data-fdx-film-open]");
        if (!opener || !section.contains(opener)) return;
        event.preventDefault();
        openFilm(opener.dataset.fdxFilmOpen, Number(opener.dataset.fdxT || 0));
      });

      section.querySelectorAll("dialog.fdx-film").forEach(dialog => {
        dialog.addEventListener("close", () => stopFilm(dialog));
        dialog.addEventListener("click", event => {
          if (event.target === dialog) dialog.close();
        });
        dialog.querySelectorAll("[data-fdx-film-close]").forEach(button => {
          button.addEventListener("click", () => dialog.close());
        });
      });

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        section.querySelectorAll("[data-fdx-teaser] video").forEach(video => {
          video.removeAttribute("autoplay");
          video.pause();
        });
      }
    });

    const match = location.hash.match(/^#(film-[\w-]+)$/);
    if (match) openFilm(match[1], 0);
  }

  function init(root = document) {
    numberAll();
    buildIndex();
    initTabs(root);
    initBrandFilter(root);
    initDots(root);
    initFilms(root);
    markFollowing();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init());
  } else {
    init();
  }

  ["shopify:section:load", "shopify:section:unload", "shopify:section:reorder"].forEach(name => {
    document.addEventListener(name, event => {
      // unload fires before the section is gone
      setTimeout(() => init(event.target && event.target.querySelectorAll ? event.target : document), 0);
    });
  });

  // A link to a film on the same page (e.g. from the quote) opens it.
  window.addEventListener("hashchange", () => {
    const match = location.hash.match(/^#(film-[\w-]+)$/);
    if (match) openFilm(match[1], 0);
  });

  const events = window.Forma && window.Forma.events;
  if (events && events.on) {
    events.on("forma:followed-brands-updated", markFollowing);
    events.on("forma:followed-brand-toggled", markFollowing);
  }
})();
