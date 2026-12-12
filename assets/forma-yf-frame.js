/* ==========================================================
   FORMA — YOUR FORMA FRAME
   The shared top of every Your Forma page
   (snippets/forma-yf-frame.liquid):
   - the (i) that explains the page
   - the member's level, kept in step with the Passport
   - the phone dock steps aside while a dialog is open
   ========================================================== */

(() => {
  "use strict";

  const TIERS = { member: "Forma Member", plus: "Forma Plus", prive: "Forma Privé" };

  const safe = (fn, fallback) => {
    try {
      const value = fn();
      return value === undefined ? fallback : value;
    } catch (error) {
      return fallback;
    }
  };

  /* ---------- (i) ---------- */
  function setupInfo(frame) {
    const button = frame.querySelector("[data-yff-info]");
    const panel = frame.querySelector("[data-yff-info-panel]");
    if (!button || !panel) return;

    const set = (open) => {
      panel.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
    };

    button.addEventListener("click", () => set(panel.hidden));
    panel.querySelector("[data-yff-info-close]")?.addEventListener("click", () => {
      set(false);
      button.focus();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) {
        set(false);
        button.focus();
      }
    });
  }

  /* ---------- Level from the Passport ---------- */
  function updateTier(frame) {
    const node = frame.querySelector("[data-yff-tier]");
    if (!node) return;
    const state = safe(() => window.Forma?.passportSync?.state?.(), null);
    const id = typeof state?.tier === "string" ? state.tier : state?.tier?.id;
    if (id && TIERS[id]) node.textContent = TIERS[id];
  }

  /* ---------- The dock steps aside for dialogs ---------- */
  function isCovered() {
    if (document.querySelector("dialog[open]")) return true;
    const open = [...document.querySelectorAll('[aria-modal="true"]')].some((element) => {
      if (element.closest("[hidden]")) return false;
      const style = getComputedStyle(element);
      return style.display !== "none" && style.visibility !== "hidden" && element.getClientRects().length > 0;
    });
    if (open) return true;
    return getComputedStyle(document.body).overflow === "hidden";
  }

  function watchDialogs() {
    if (!document.querySelector(".yff-dock")) return;
    let queued = false;
    const update = () => {
      queued = false;
      document.body.classList.toggle("is-yff-covered", isCovered());
    };
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    };
    new MutationObserver(schedule).observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "open", "class", "style", "aria-hidden"]
    });
    update();
  }

  function init() {
    const frames = [...document.querySelectorAll("[data-yf-frame]")];
    if (!frames.length) return;
    frames.forEach((frame) => {
      setupInfo(frame);
      updateTier(frame);
    });
    const refresh = () => frames.forEach(updateTier);
    window.addEventListener("forma:passport-updated", refresh);
    document.addEventListener("forma:passport-updated", refresh);
    watchDialogs();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
