/* ==========================================================
   FORMA — PAGE INDEX ("On this page")
   A quiet row of links under the header of long Your Forma
   pages, so members see everything a page holds at a glance.

   Markup:
   <nav class="fpi" data-forma-page-index
        data-items='[["[data-fy-today]", "Today’s edit"], ...]'>
   Only sections that exist, are visible and have content are
   listed. Sections rendered later by JavaScript appear as soon
   as they are there.
   ========================================================== */

(() => {
  "use strict";

  document.querySelectorAll("[data-forma-page-index]").forEach((nav) => {
    let items = [];
    try {
      items = JSON.parse(nav.dataset.items || "[]");
    } catch (error) {
      return;
    }
    if (!items.length) return;

    const list = document.createElement("div");
    list.className = "fpi__list";
    nav.appendChild(list);

    const isShown = (element) =>
      element &&
      !element.hidden &&
      !element.closest("[hidden]") &&
      element.textContent.trim().length > 0;

    let last = "";

    function render() {
      const found = items
        .map(([selector, label]) => ({ element: document.querySelector(selector), label }))
        .filter(({ element }) => isShown(element));

      const key = found.map(({ label }) => label).join("|");
      if (key === last) return;
      last = key;

      found.forEach(({ element, label }, index) => {
        if (!element.id) element.id = `fpi-${index}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
        element.style.scrollMarginTop = "24px";
      });

      list.innerHTML = found
        .map(
          ({ element, label }) =>
            `<a class="fpi__link" href="#${element.id}">${label.replace(/[<>&]/g, "")}</a>`
        )
        .join("");
      nav.hidden = found.length < 2;
    }

    let timer = null;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(render, 120);
    };

    const scope = document.querySelector(nav.dataset.scope || "main") || document.body;
    new MutationObserver(schedule).observe(scope, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden"]
    });
    render();

    /* Smooth scroll, without changing the address bar */
    nav.addEventListener("click", (event) => {
      const link = event.target.closest(".fpi__link");
      if (!link) return;
      const target = document.getElementById(link.getAttribute("href").slice(1));
      if (!target) return;
      event.preventDefault();
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    });
  });
})();
