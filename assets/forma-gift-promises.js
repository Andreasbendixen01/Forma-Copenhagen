/* ==========================================================
   FORMA — MY PROMISES
   Lists what the member reserved on others' wish lists, from
   the Forma app. Buying happens on the brand's own site; when
   they come back, they are asked once if they bought it.
   Changes go through /apps/forma/shared, like the shared page.
   ========================================================== */

(function () {
  "use strict";

  const section = document.querySelector("[data-forma-promises]");
  if (!section) return;

  const listsElement = section.querySelector("[data-promises-lists]");
  const totalElement = section.querySelector("[data-promises-total]");
  const BUY_KEY = "formaPromiseBuying";
  let lists = [];
  /* Which lists are unfolded; null until the first render picks the soonest */
  let openKeys = null;

  const escapeHtml = value =>
    String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

  const formatPrice = value => {
    if (window.Forma?.formatPrice) return window.Forma.formatPrice(value);
    const price = Number(value);
    if (!price) return "";
    return new Intl.NumberFormat("da-DK", {
      style: "currency",
      currency: "DKK",
      maximumFractionDigits: 0
    }).format(price);
  };

  const toast = (kind, message) => window.Forma?.toast?.[kind]?.(message);

  const countdown = list => window.Forma?.wishlists?.countdown?.(list.occasionDate) || null;

  function occasionLine(list) {
    const parts = [];
    if (list.occasion && list.occasion !== "other") {
      parts.push(list.occasion.charAt(0).toUpperCase() + list.occasion.slice(1));
    }
    const left = countdown(list);
    if (left) parts.push(left.dateLabel);
    return parts.join(" · ");
  }

  function countdownMarkup(list) {
    const left = countdown(list);
    if (!left) return "";
    const toBuy = list.items.some(item => item.status !== "bought");
    return `<p class="forma-promise-list__countdown${left.soon && toBuy ? " is-soon" : ""}">
      ${escapeHtml(left.label.charAt(0).toUpperCase() + left.label.slice(1))}${left.soon && toBuy && left.days > 0 ? " · order in good time" : ""}
    </p>`;
  }

  /* Soonest occasion first; lists without a date keep their order after */
  function sortLists() {
    const order = list => countdown(list)?.days ?? Infinity;
    lists = lists
      .map((list, index) => ({ list, index }))
      .sort((a, b) => order(a.list) - order(b.list) || a.index - b.index)
      .map(entry => entry.list);
  }

  function actionsFor(item) {
    if (item.status === "bought") {
      return `
        <p class="forma-promise__state is-bought"><span aria-hidden="true">✓</span> Bought</p>
        <div class="forma-promise__links">
          <button type="button" data-promise-action="release">Undo</button>
        </div>`;
    }

    if (item.ask) {
      return `
        <div class="forma-wish-reserve__ask">
          <p>Did you buy it?</p>
          <div class="forma-wish-reserve__ask-row">
            <button type="button" data-promise-action="bought">Yes, bought it</button>
            <button type="button" data-promise-later>Not yet</button>
          </div>
        </div>`;
    }

    return `
      ${
        item.brandUrl
          ? `<a class="forma-wish-reserve__buy" href="${escapeHtml(item.brandUrl)}" target="_blank" rel="noopener sponsored" data-promise-buy>
        Buy at ${escapeHtml(item.brand || "the brand")} <span aria-hidden="true">↗</span>
      </a>`
          : `<a class="forma-wish-reserve__buy" href="${escapeHtml(item.url)}">View the piece <span aria-hidden="true">→</span></a>`
      }
      <div class="forma-promise__links">
        <button type="button" data-promise-action="bought">Mark as bought</button>
        <button type="button" data-promise-action="release">Release</button>
      </div>`;
  }

  function itemMarkup(list, item) {
    return `
      <li class="forma-promise${item.status === "bought" ? " is-bought" : ""}" data-promise="${escapeHtml(list.s)}|${escapeHtml(item.handle)}">
        <a class="forma-promise__image" href="${escapeHtml(item.url)}">
          ${item.image ? `<img src="${escapeHtml(item.image)}" alt="" loading="lazy">` : "<span>FORMA</span>"}
        </a>
        <div class="forma-promise__info">
          <p class="forma-promise__brand">${escapeHtml(item.brand)}</p>
          <p class="forma-promise__title"><a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a></p>
          ${item.price ? `<p class="forma-promise__price">${formatPrice(item.price)}</p>` : ""}
        </div>
        <div class="forma-promise__actions">${actionsFor(item)}</div>
      </li>`;
  }

  function render() {
    lists = lists.filter(list => list.items.length);

    if (!lists.length) {
      section.hidden = true;
      return;
    }

    const items = lists.flatMap(list => list.items);
    const toBuy = items.filter(item => item.status !== "bought").length;
    const bought = items.length - toBuy;
    totalElement.textContent = [
      toBuy ? `${toBuy} to buy` : "",
      bought ? `${bought} bought` : ""
    ]
      .filter(Boolean)
      .join(" · ");

    /* Compact by default: only the soonest list with something left to buy
       is unfolded, so the member's own collections stay close below */
    if (!openKeys) {
      const first = lists.find(list => list.items.some(item => item.status !== "bought"));
      openKeys = new Set(first ? [first.s] : []);
    }

    listsElement.innerHTML = lists
      .map(list => {
        const left = list.items.filter(item => item.status !== "bought").length;
        const state = left ? `${left} to buy` : "All bought";
        return `
        <details class="forma-promise-list" data-promise-list="${escapeHtml(list.s)}"${openKeys.has(list.s) ? " open" : ""}>
          <summary class="forma-promise-list__header">
            <div>
              <p class="forma-promise-list__for">For ${escapeHtml(list.owner || "a friend")}${occasionLine(list) ? ` · ${escapeHtml(occasionLine(list))}` : ""}</p>
              <h3 class="forma-promise-list__title">${escapeHtml(list.title)}</h3>
              ${countdownMarkup(list)}
            </div>
            <span class="forma-promise-list__state${left ? "" : " is-done"}">${escapeHtml(state)}<span class="forma-promise-list__chevron" aria-hidden="true"></span></span>
          </summary>
          <ul class="forma-promise-list__items">
            ${list.items.map(item => itemMarkup(list, item)).join("")}
          </ul>
          <a class="forma-promise-list__open" href="${escapeHtml(list.url)}">See the whole wish list <span aria-hidden="true">→</span></a>
        </details>`;
      })
      .join("");

    section.hidden = false;
  }

  function find(row) {
    const [s, handle] = row.dataset.promise.split("|");
    const list = lists.find(entry => entry.s === s);
    const item = list?.items.find(entry => entry.handle === handle);
    return { list, item };
  }

  async function change(row, action) {
    const { list, item } = find(row);
    if (!list || !item) return;

    row.querySelectorAll("button").forEach(button => {
      button.disabled = true;
    });

    let response = null;
    let body = {};
    try {
      response = await fetch("/apps/forma/shared", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ m: list.m, s: list.s, handle: item.handle, action })
      });
      body = await response.json().catch(() => ({}));
    } catch (error) {
      response = null;
    }

    if (!response?.ok) {
      toast("info", "We could not save that. Please try again.");
      render();
      return;
    }

    item.ask = false;

    if (!body.reservation) {
      list.items = list.items.filter(entry => entry !== item);
      toast("success", "Released. Someone else can get it now.");
    } else {
      item.status = body.reservation.status;
      if (action === "bought") {
        toast("success", body.points ? `Marked as bought. +${body.points} Passport points.` : "Marked as bought. Nice choice.");
      }
    }

    render();
  }

  listsElement.addEventListener(
    "toggle",
    event => {
      const list = event.target.closest?.("[data-promise-list]");
      if (!list || !openKeys) return;
      if (list.open) openKeys.add(list.dataset.promiseList);
      else openKeys.delete(list.dataset.promiseList);
    },
    true
  );

  listsElement.addEventListener("click", event => {
    const row = event.target.closest("[data-promise]");
    if (!row) return;

    if (event.target.closest("[data-promise-buy]")) {
      try {
        sessionStorage.setItem(BUY_KEY, row.dataset.promise);
      } catch (error) {
        /* ignore */
      }
      return;
    }

    if (event.target.closest("[data-promise-later]")) {
      const { item } = find(row);
      if (item) item.ask = false;
      render();
      return;
    }

    const button = event.target.closest("[data-promise-action]");
    if (button && !button.disabled) change(row, button.dataset.promiseAction);
  });

  /* Back from the brand's site */
  function askIfBought() {
    if (document.visibilityState === "hidden") return;
    let key = "";
    try {
      key = sessionStorage.getItem(BUY_KEY) || "";
      sessionStorage.removeItem(BUY_KEY);
    } catch (error) {
      key = "";
    }
    if (!key) return;
    const row = [...listsElement.querySelectorAll("[data-promise]")].find(element => element.dataset.promise === key);
    if (!row) return;
    const { item } = find(row);
    if (!item || item.status === "bought") return;
    item.ask = true;
    openKeys?.add(key.split("|")[0]);
    render();
  }

  document.addEventListener("visibilitychange", askIfBought);
  window.addEventListener("pageshow", askIfBought);

  async function load() {
    try {
      const response = await fetch("/apps/forma/promises", { headers: { Accept: "application/json" } });
      if (!response.ok) return;
      const body = await response.json();
      lists = Array.isArray(body.lists) ? body.lists : [];
      sortLists();
    } catch (error) {
      lists = [];
    }
    render();
    askIfBought();
  }

  load();
})();
