/* FORMA – mega menu flyout
   - viser underpunkterne for den kategori, musen er over
   - lukker selv menuen (i stedet for temaets egen, forsinkede lukning), uanset om musen forlader
     menupunktet i toppen eller selve menuen. Lukningen er åbne-animationen baglæns:
     kolonnerne glider 8px ned og fader ud én ad gangen (sidste kolonne først), til sidst fader baggrunden ud. */
(function () {
  if (window.__formaMegaFlyout) return;
  window.__formaMegaFlyout = true;

  var EASE = 'ease';
  var COLUMN_DURATION = 300;   /* samme som når menuen åbner */
  var COLUMN_STAGGER = 100;
  var PANEL_DURATION = 250;
  var LEAVE_TOLERANCE = 40;   /* tid til at flytte musen fra menupunktet ned i menuen */
  var RESET_DELAY = 0;         /* kategorier bliver hvide igen med det samme, hvis man ikke går til underpunkterne */

  function parts(menu) {
    var details = menu.closest('details');
    return {
      details: details,
      summary: details ? details.querySelector(':scope > summary') : null,
      disclosure: menu.closest('mega-menu-disclosure')
    };
  }

  function activate(menu, index, fromUser) {
    if (!menu) return;
    menu.__fmCurrent = index;
    clearTimeout(menu.__fmResetTimer);
    menu.querySelectorAll('[data-fm-panel]').forEach(function (panel) {
      panel.classList.toggle('is-active', panel.getAttribute('data-fm-panel') === index);
    });
    var list = menu.querySelector('.fm-mm-grouplist');
    if (list) list.classList.toggle('has-sel', !!fromUser);
    menu.classList.toggle('fm-has-sel', !!fromUser);
    menu.querySelectorAll('[data-fm-group]').forEach(function (group) {
      group.classList.toggle('is-on', !!fromUser && group.getAttribute('data-fm-group') === index);
    });
  }

  function onGroup(event) {
    var group = event.target.closest && event.target.closest('[data-fm-group]');
    if (group) activate(group.closest('.fm-mm'), group.getAttribute('data-fm-group'), true);
  }

  document.addEventListener('mouseover', onGroup);
  document.addEventListener('focusin', onGroup);

  function cancelAnimations(menu) {
    (menu.__fmAnims || []).forEach(function (animation) { animation.cancel(); });
    menu.__fmAnims = [];
  }

  function resetClosing(menu) {
    menu.__fmClosing = false;
    menu.__fmFinishing = false;
    clearTimeout(menu.__fmCloseTimer);
    clearTimeout(menu.__fmLeaveTimer); menu.__fmLeaveTimer = null;
    cancelAnimations(menu);
    menu.classList.remove('fm-closing', 'fm-closed');
  }

  function openMenu(menu) {
    var p = parts(menu);
    if (p.disclosure && typeof p.disclosure.toggle === 'function') p.disclosure.toggle(true);
    else if (p.details) p.details.open = true;
  }

  function finishClose(menu) {
    if (!menu.__fmClosing) return;
    menu.__fmFinishing = true;
    menu.classList.add('fm-closed');
    var p = parts(menu);
    /* Luk direkte (vores egen animation er allerede færdig) og ryd temaets tilstand op */
    if (p.details) p.details.removeAttribute('open');
    if (p.disclosure && typeof p.disclosure.close === 'function') p.disclosure.close();
    else if (p.details) p.details.setAttribute('aria-expanded', 'false');
  }

  function closeMenu(menu) {
    var p = parts(menu);
    if (!p.details || !p.details.open || menu.__fmClosing) return;
    menu.__fmClosing = true;
    menu.classList.add('fm-closing');

    if (typeof menu.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishClose(menu);
      return;
    }

    var columns = Array.prototype.slice.call(menu.querySelectorAll('.mega-menu__linklist > li')).reverse();
    var anims = columns.map(function (column, i) {
      return column.animate(
        [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(8px)' }],
        { duration: COLUMN_DURATION, delay: i * COLUMN_STAGGER, easing: EASE, fill: 'forwards' }
      );
    });
    var columnsEnd = Math.max(0, columns.length - 1) * COLUMN_STAGGER + COLUMN_DURATION;
    var panel = menu.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration: PANEL_DURATION, delay: Math.max(0, columnsEnd - PANEL_DURATION), easing: EASE, fill: 'forwards' }
    );
    menu.__fmAnims = anims.concat([panel]);
    menu.__fmCloseTimer = setTimeout(function () { finishClose(menu); }, columnsEnd);
  }

  /* Når en menu åbnes, vises den første kategori. Når den er helt lukket, ryddes der op –
     og står musen stadig på menupunktet, åbnes den igen. */
  document.addEventListener('toggle', function (event) {
    var details = event.target;
    if (details.tagName !== 'DETAILS') return;
    var menu = details.querySelector(':scope > .fm-mm');
    if (!menu) return;
    if (details.open) {
      if (!menu.__fmFinishing) {
        resetClosing(menu);
        activate(menu, '1');
      }
    } else {
      var wasFinishing = menu.__fmFinishing;
      resetClosing(menu);
      activate(menu, '1');
      var summary = details.querySelector(':scope > summary');
      if (wasFinishing && summary && summary.matches(':hover')) openMenu(menu);
    }
  }, true);

  function bind(menu) {
    if (menu.__fmBound) return;
    menu.__fmBound = true;
    var p = parts(menu);
    if (!p.details) return;
    var details = p.details;
    var guard = p.disclosure || details.parentElement;

    /* Temaets egen hover-lukning (forsinket og med en anden fade) slås fra – vi lukker selv */
    guard.addEventListener('mouseout', function (event) {
      if (!details.contains(event.relatedTarget)) event.stopPropagation();
    }, true);

    /* Mens menuen er ved at lukke helt, må temaet ikke åbne den halvvejs igen */
    guard.addEventListener('mouseover', function (event) {
      if (menu.__fmFinishing) event.stopPropagation();
    }, true);

    /* Menuen lukker kun, når musen forlader selve menuen – ud af bunden, ud til siden,
       over på et andet menupunkt/ikon i toppen eller helt ud af vinduet.
       Det tomme stykke af headeren omkring fx WARDROBE tæller som en del af menuen. */
    function scheduleClose() {
      if (menu.__fmLeaveTimer) return;
      menu.__fmLeaveTimer = setTimeout(function () { menu.__fmLeaveTimer = null; closeMenu(menu); }, LEAVE_TOLERANCE);
    }
    function cancelClose() {
      clearTimeout(menu.__fmLeaveTimer);
      menu.__fmLeaveTimer = null;
    }
    function shouldClose(x, y, target) {
      if (target && details.contains(target)) return false;
      var box = menu.getBoundingClientRect();
      if (y > box.bottom) return true;
      if (y >= box.top) return x < box.left || x > box.right;
      /* Oppe i headeren: luk kun, hvis musen er på et andet link/knap end vores eget menupunkt */
      var hit = target && target.closest ? target.closest('a, button, summary, details, input, [role="button"]') : null;
      return !!hit && !details.contains(hit);
    }
    function evaluate(event, target) {
      if (!details.open || menu.__fmClosing) return;
      if (shouldClose(event.clientX, event.clientY, target)) scheduleClose();
      else cancelClose();
    }

    details.addEventListener('mouseenter', function () {
      cancelClose();
      if (menu.__fmClosing && !menu.__fmFinishing) resetClosing(menu);
    });

    details.addEventListener('mouseleave', function (event) {
      evaluate(event, event.relatedTarget);
    });

    document.addEventListener('mousemove', function (event) {
      if (!details.open || details.contains(event.target)) return;
      evaluate(event, event.target);
    }, { passive: true });

    /* Musen helt ud af browservinduet */
    document.documentElement.addEventListener('mouseleave', function () {
      if (details.open && !menu.__fmClosing) scheduleClose();
    });

    /* Forlader man Men/Women/Accessories uden at gå over til underpunkterne eller billedet,
       bliver kategorierne hvide igen med det samme (ligesom venstre kolonne) */
    var zones = menu.querySelectorAll('.fm-mm-groups, .fm-mm-panels, .fm-mm-images');
    function inZones(node) {
      if (!node) return false;
      for (var i = 0; i < zones.length; i++) { if (zones[i].contains(node)) return true; }
      return false;
    }
    /* I Men/Women/Accessories-kolonnen: er musen ikke på et ord, nulstilles markeringen med det samme
       (ligesom venstre kolonne) – medmindre musen er på vej til højre mod underpunkterne */
    var groupsColumn = menu.querySelector('.fm-mm-groups');
    var panelsColumn = menu.querySelector('.fm-mm-panels');
    var leavePoint = null;

    function sign(p1, p2, p3) {
      return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
    }
    function inTriangle(p, a, b, c) {
      var d1 = sign(p, a, b), d2 = sign(p, b, c), d3 = sign(p, c, a);
      var hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
      var hasPos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(hasNeg && hasPos);
    }

    /* Husk hvor musen sidst var på ordet – så kan vi se, om den er på vej mod underpunkterne */
    menu.querySelectorAll('[data-fm-group]').forEach(function (group) {
      group.addEventListener('mousemove', function (event) {
        leavePoint = { x: event.clientX, y: event.clientY };
      });
    });

    if (groupsColumn) {
      groupsColumn.addEventListener('mousemove', function (event) {
        if (event.target.closest('[data-fm-group]')) return;
        if (!menu.classList.contains('fm-has-sel')) return;
        var point = { x: event.clientX, y: event.clientY };
        if (leavePoint && panelsColumn) {
          var target = panelsColumn.getBoundingClientRect();
          /* Musen er inden for "trekanten" fra ordet hen mod underpunkterne: den er på vej derover */
          if (inTriangle(point,
                { x: leavePoint.x - 4, y: leavePoint.y },
                { x: target.left + 20, y: target.top - 40 },
                { x: target.left + 20, y: target.bottom + 40 })) return;
        }
        activate(menu, menu.__fmCurrent || '1', false);
      });
    }

    zones.forEach(function (zone) {
      zone.addEventListener('mouseenter', function () {
        clearTimeout(menu.__fmResetTimer);
        /* Tilbage på underpunkter/billede: fold den senest valgte kategori ud igen */
        if (!zone.classList.contains('fm-mm-groups') && menu.__fmCurrent) activate(menu, menu.__fmCurrent, true);
      });
      zone.addEventListener('mouseleave', function (event) {
        if (inZones(event.relatedTarget)) return;
        /* Mellemrummet mellem kolonnerne tæller ikke som at forlade menuen */
        if (event.relatedTarget && event.relatedTarget.classList && event.relatedTarget.classList.contains('mega-menu__linklist')) return;
        clearTimeout(menu.__fmResetTimer);
        menu.__fmResetTimer = setTimeout(function () {
          if (menu.classList.contains('fm-has-sel')) activate(menu, menu.__fmCurrent || '1', false);
        }, RESET_DELAY);
      });
    });
  }

  function bindAll() {
    document.querySelectorAll('.fm-mm').forEach(bind);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAll);
  } else {
    bindAll();
  }
})();

/* FORMA – menuskift i headeren (indsæt nederst i assets/forma-mega-flyout.js)
   Når en ny menu åbner, bliver den forrige skjult med det samme, så de ikke ligger ovenpå hinanden
   (ingen dobbelt kant i bunden). Selve åbning og lukning styres stadig af den eksisterende kode ovenfor.
   Desuden får alle menuer samme højde. */
(function () {
  if (window.__formaMegaSwitchFix2) return;
  window.__formaMegaSwitchFix2 = true;

  function menuOf(details) {
    return details && details.querySelector ? details.querySelector(':scope > .fm-mm') : null;
  }

  /* Skjul alle andre menuer end den, der lige er åbnet. Returnerer true, hvis en anden menu var synlig. */
  function hideOthers(current) {
    var hid = false;
    document.querySelectorAll('.fm-mm').forEach(function (menu) {
      if (menu === current) return;
      var details = menu.closest('details');
      if ((details && details.open) || menu.__fmClosing) {
        if (!menu.classList.contains('fm-closed')) hid = true;
        menu.classList.add('fm-closed');
      }
    });
    return hid;
  }

  /* Ved skift fra en anden menu: baggrunden vises med det samme (intet blink), indholdet toner stadig ind */
  function keepBackground(menu) {
    if (typeof menu.getAnimations !== 'function') return;
    var run = function () {
      menu.getAnimations().forEach(function (a) {
        if (typeof CSSAnimation !== 'undefined' && a instanceof CSSAnimation) return;
        try { a.finish(); } catch (e) {}
      });
    };
    run();
    requestAnimationFrame(run);
  }

  /* Samme højde: den højeste menu, der har været åbnet, bestemmer højden */
  function equalize(menu) {
    var list = menu.querySelector('.mega-menu__linklist');
    if (!list) return;
    var h = Math.ceil(list.scrollHeight);
    var root = document.documentElement;
    var current = parseFloat(root.style.getPropertyValue('--fm-mm-list-h')) || 0;
    if (h > current) root.style.setProperty('--fm-mm-list-h', h + 'px');
  }

  document.addEventListener('toggle', function (event) {
    var details = event.target;
    if (details.tagName !== 'DETAILS') return;
    var menu = menuOf(details);
    if (!menu || !details.open) return;
    /* Den nye menu må aldrig selv være skjult */
    if (!menu.__fmFinishing) menu.classList.remove('fm-closed');
    if (hideOthers(menu)) keepBackground(menu);
    equalize(menu);
  }, true);

  /* Går man tilbage til et menupunkt, før dets menu er nået at lukke, skal den vises igen */
  document.addEventListener('mouseover', function (event) {
    var summary = event.target.closest && event.target.closest('summary');
    if (!summary) return;
    var menu = menuOf(summary.parentElement);
    if (menu && !menu.__fmFinishing && summary.parentElement.open) menu.classList.remove('fm-closed');
  }, true);
})();