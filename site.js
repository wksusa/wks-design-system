(function () {
  var root = document.documentElement;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var FILES = JSON.parse($('#files').textContent);
  var drawer = $('#drawer');
  var pages = $$('[data-page]');

  /* Routing: one page per #name */
  function route() {
    var name = location.hash.slice(1);
    if (!pages.some(function (p) { return p.dataset.page === name; })) name = 'overview';
    pages.forEach(function (p) { p.hidden = p.dataset.page !== name; });
    $$('.nav a').forEach(function (a) {
      if (a.getAttribute('href') === '#' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (drawer.open) drawer.close();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  route();

  /* Drawer */
  $('.menu-btn').addEventListener('click', function () { drawer.showModal(); });
  drawer.addEventListener('click', function (e) { if (e.target === drawer || e.target.closest('[data-close]')) drawer.close(); });

  /* Theme */
  $('#theme').addEventListener('click', function () {
    var dark = root.dataset.colorScheme ? root.dataset.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.classList.add('theme-switching');
    root.dataset.colorScheme = dark ? 'light' : 'dark';
    requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.remove('theme-switching'); }); });
  });

  /* Toast: UI SDK's toast(), set on window by the module script in the head */
  function toast(msg, action) {
    if (!window.wksToast) return;
    if (action) window.wksToast(msg, { duration: Infinity, action: { label: action, onAction: function () {} } });
    else window.wksToast(msg);
  }
  function copy(text, label) {
    var ok = function () { toast('Copied ' + label); };
    var fail = function () { toast('Couldn’t copy. Select the text and copy it yourself.'); };
    try { navigator.clipboard.writeText(text).then(ok, fail); } catch (e) { fail(); }
  }

  /* File viewer */
  var current = 'llms.txt';
  function showFile(path) {
    if (!(path in FILES)) return;
    current = path;
    $('#file-name').textContent = '/' + path;
    $('#file-body').textContent = FILES[path];
    $('#file-body').scrollTop = 0;
    $$('.files button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.file === path)); });
    var sel = $('#file-select'); if (sel.value !== path) sel.value = path;
  }
  showFile(current);
  $('#file-select').addEventListener('valuechange', function (e) { showFile(e.detail.value); });

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-toast],[data-copy],[data-file],[data-copy-file],[data-copy-from],[role="switch"]');
    if (!el) return;
    if (el.dataset.toast) toast(el.dataset.toast, el.dataset.toastAction);
    else if (el.dataset.copy) copy(el.dataset.copy, el.dataset.copy);
    else if (el.hasAttribute('data-copy-file')) copy(FILES[current], '/' + current);
    else if (el.dataset.copyFrom) copy($(el.dataset.copyFrom).textContent, el.dataset.copyLabel || 'the prompt');
    else if (el.dataset.file) {
      showFile(el.dataset.file);
      if (!el.closest('.files')) return; /* links fall through to the hash change */
      if (window.innerWidth < 768) $('#viewer').scrollIntoView({ block: 'start' });
    }
    else if (el.getAttribute('role') === 'switch') el.setAttribute('aria-checked', String(el.getAttribute('aria-checked') !== 'true'));
  });

  /* Tabs and segmented controls: selection only */
  $$('[data-group]').forEach(function (g) {
    var attr = g.dataset.group;
    g.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('button', g).forEach(function (x) { x.setAttribute(attr, String(x === b)); });
    });
  });
})();
