/* FORMA — Cities & Places pages: filter chips on the place grid.
   Each card carries data-kind and data-tags (lower case, "|" separated).
   One choice per row; rows combine. */
(function () {
  if (window.FormaPlaces) return;
  window.FormaPlaces = true;

  function init(root) {
    if (root.dataset.fcpReady) return;
    root.dataset.fcpReady = '1';
    var items = root.querySelectorAll('[data-fcp-item]');
    var none = root.querySelector('[data-fcp-none]');
    var count = root.querySelector('[data-fcp-count]');
    var state = {};

    function apply() {
      var shown = 0;
      items.forEach(function (li) {
        var ok = Object.keys(state).every(function (row) {
          var v = state[row];
          if (!v) return true;
          var have = (li.getAttribute('data-' + row) || '').split('|');
          return have.indexOf(v) !== -1;
        });
        li.hidden = !ok;
        if (ok) shown++;
      });
      if (none) none.hidden = shown > 0;
      if (count) count.textContent = shown;
    }

    root.querySelectorAll('[data-fcp-row]').forEach(function (row) {
      var key = row.getAttribute('data-fcp-row');
      row.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-fcp-value]');
        if (!chip) return;
        row.querySelectorAll('[data-fcp-value]').forEach(function (c) {
          c.setAttribute('aria-pressed', c === chip ? 'true' : 'false');
        });
        state[key] = chip.getAttribute('data-fcp-value');
        apply();
      });
    });
  }

  function run() {
    document.querySelectorAll('[data-fcp-grid]').forEach(init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
  else run();
  document.addEventListener('shopify:section:load', function (e) {
    var g = e.target.querySelector('[data-fcp-grid]');
    if (g) init(g);
  });
})();
