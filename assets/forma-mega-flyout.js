/* FORMA – rettelse af menuskift i headeren (indsæt nederst i assets/forma-mega-flyout.js)
   1) Når man går fra én menu til en anden, lukkes den forrige med det samme i stedet for at fade ud
      ovenpå den nye (fjerner den dobbelte kant i bunden). Baggrunden bliver stående, og kun indholdet
      i den nye menu toner ind.
   2) Alle menuer får samme højde. */
(function () {
  if (window.__formaMegaSwitchFix) return;
  window.__formaMegaSwitchFix = true;

  function closeNow(menu) {
    var details = menu.closest('details');
    (menu.__fmAnims || []).forEach(function (a) { a.cancel(); });
    menu.__fmAnims = [];
    clearTimeout(menu.__fmCloseTimer);
    clearTimeout(menu.__fmLeaveTimer);
    menu.__fmLeaveTimer = null;
    menu.__fmClosing = true;
    menu.__fmFinishing = true;
    menu.classList.add('fm-closed');
    if (!details) return;
    details.removeAttribute('open');
    var disclosure = menu.closest('mega-menu-disclosure');
    if (disclosure && typeof disclosure.close === 'function') {
      try { disclosure.close(); } catch (e) {}
    }
  }

  function closeOthers(current) {
    var closed = 0;
    document.querySelectorAll('.fm-mm').forEach(function (menu) {
      if (menu === current) return;
      var details = menu.closest('details');
      if ((details && details.open) || menu.__fmClosing) { closeNow(menu); closed++; }
    });
    if (closed) current.__fmSwitchAt = Date.now();
    return closed;
  }

  /* Ved skift mellem menuer: vis baggrunden med det samme (ingen blink), indholdet toner stadig ind */
  function keepBackground(menu) {
    var run = function () {
      if (typeof menu.getAnimations !== 'function') return;
      menu.getAnimations().forEach(function (a) {
        if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation) return;
        try { a.finish(); } catch (e) {}
      });
    };
    run();
    requestAnimationFrame(run);
  }

  /* Samme højde på alle menuer: den højeste menu bestemmer højden for dem alle. */
  function equalize(menu) {
    var list = menu.querySelector('.mega-menu__linklist');
    if (!list) return;
    var root = document.documentElement;
    var current = parseFloat(root.style.getPropertyValue('--fm-mm-list-h')) || 0;
    list.style.minHeight = '0px';
    var h = Math.ceil(list.getBoundingClientRect().height);
    list.style.minHeight = '';
    if (h > current) root.style.setProperty('--fm-mm-list-h', h + 'px');
  }

  function measureAll() {
    document.querySelectorAll('.fm-mm').forEach(function (menu) {
      var details = menu.closest('details');
      if (!details || details.open) { equalize(menu); return; }
      /* Mål de lukkede menuer usynligt, så højden er rigtig allerede første gang */
      var old = menu.getAttribute('style') || '';
      details.setAttribute('open', '');
      menu.style.cssText = old + ';visibility:hidden!important;transition:none!important;animation:none!important;';
      equalize(menu);
      details.removeAttribute('open');
      menu.setAttribute('style', old);
    });
  }

  /* Luk den forrige menu i samme øjeblik, som musen rammer et nyt menupunkt */
  document.addEventListener('mouseover', function (event) {
    var summary = event.target.closest && event.target.closest('summary');
    if (!summary) return;
    var menu = summary.parentElement && summary.parentElement.querySelector(':scope > .fm-mm');
    if (menu) closeOthers(menu);
  }, true);

  /* ... og også når en menu åbnes på anden vis (tastatur, klik) */
  document.addEventListener('toggle', function (event) {
    var details = event.target;
    if (details.tagName !== 'DETAILS' || !details.open) return;
    var menu = details.querySelector(':scope > .fm-mm');
    if (!menu) return;
    var switched = closeOthers(menu) || (menu.__fmSwitchAt && Date.now() - menu.__fmSwitchAt < 500);
    if (switched) keepBackground(menu);
    equalize(menu);
  }, true);

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      document.documentElement.style.removeProperty('--fm-mm-list-h');
      measureAll();
    }, 200);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', measureAll);
  } else {
    measureAll();
  }
  window.addEventListener('load', measureAll);
})();