/* =========================================================
   router.js — 해시 라우터  (#/dashboard, #/detail/2025-10231 …)
   ========================================================= */
window.AW = window.AW || {};

AW.router = (function () {
  function parse() {
    const h = (location.hash || '#/dashboard').replace(/^#\/?/, '');
    const [name, ...rest] = h.split('/');
    return { name: name || 'dashboard', params: rest.map(decodeURIComponent) };
  }
  function go(path) { location.hash = '#/' + path; }
  function render() {
    const { name, params } = parse();
    const page = AW.pages[name] || AW.pages.dashboard;
    const view = document.getElementById('view');
    document.getElementById('page-title').textContent = page.title(params);
    document.title = `${page.title(params)} · ${AW.CONFIG.appName}`;
    document.querySelectorAll('.nav a').forEach((a) => {
      const target = a.getAttribute('href').replace('#/', '');
      a.classList.toggle('active', target === name || (name === 'detail' && target === 'list'));
      a.setAttribute('aria-current', a.classList.contains('active') ? 'page' : 'false');
    });
    view.innerHTML = '';
    page.render(view, params);
    document.querySelector('.app').classList.remove('nav-open');
  }
  function start() { window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); }); render(); }
  return { start, go, render, parse };
})();
