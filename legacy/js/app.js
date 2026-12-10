/* =========================================================
   app.js — 앱 상태(설정·고객·관심·메모)와 초기화
   ========================================================= */
window.AW = window.AW || {};
AW.pages = AW.pages || {};

AW.state = (function () {
  const clone = (o) => JSON.parse(JSON.stringify(o, (k, v) => (v === Infinity ? 'Infinity' : v)),
    (k, v) => (v === 'Infinity' ? Infinity : v));

  /* 기본 CONFIG 위에 설정 화면에서 바꾼 값을 덮어쓴다 */
  function cfg() {
    const base = clone(AW.CONFIG);
    const o = AW.store.get('config', {});
    if (o.rights) Object.assign(base.rights, o.rights);
    if (o.price) Object.assign(base.price, o.price);
    if (o.costs) Object.assign(base.costs, o.costs);
    if (o.loan) Object.assign(base.loan, o.loan);
    if (o.model) {
      const { correction, ...rest } = o.model;
      Object.assign(base.model, rest);
      if (correction) Object.assign(base.model.correction, correction);
    }
    return base;
  }
  function setCfg(section, patch) {
    const o = AW.store.get('config', {});
    o[section] = Object.assign(o[section] || {}, patch);
    AW.store.set('config', o);
  }

  const clients = () => AW.store.get('clients', null) || clone(AW.SAMPLE_CLIENTS);
  const saveClients = (list) => AW.store.set('clients', list);
  const activeClient = () => {
    const id = AW.store.get('activeClient', null);
    return clients().find((c) => c.id === id) || null;
  };
  const setActiveClient = (id) => AW.store.set('activeClient', id || null);

  const favs = () => AW.store.get('fav', []);
  const isFav = (id) => favs().includes(id);
  const toggleFav = (id) => {
    const f = favs(); const i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.push(id);
    AW.store.set('fav', f);
  };

  const memo = (id) => AW.store.get('memo', {})[id] || { text: '', checks: {} };
  const saveMemo = (id, m) => { const all = AW.store.get('memo', {}); all[id] = m; AW.store.set('memo', all); };

  const properties = () => AW.SAMPLE.properties;
  const comps = () => AW.SAMPLE.comps;
  const find = (id) => properties().find((p) => p.id === id);

  /* 전체 분석 — client를 넘기지 않으면 현재 선택 고객 기준 */
  function analyzeAll(client) {
    const c = client === undefined ? activeClient() : client;
    const conf = cfg();
    return properties().map((p) => AW.screen.analyze(p, c, conf, comps()));
  }
  function analyzeOne(id, client) {
    const p = find(id); if (!p) return null;
    return AW.screen.analyze(p, client === undefined ? activeClient() : client, cfg(), comps());
  }

  return { cfg, setCfg, clients, saveClients, activeClient, setActiveClient, favs, isFav, toggleFav,
    memo, saveMemo, properties, comps, find, analyzeAll, analyzeOne };
})();

/* 상단바 고객 선택기 */
AW.renderClientPicker = function () {
  const sel = document.getElementById('client-picker');
  const active = AW.state.activeClient();
  sel.innerHTML = `<option value="">고객 미선택 (자금 게이트 생략)</option>` +
    AW.state.clients().map((c) => `<option value="${c.id}" ${active && active.id === c.id ? 'selected' : ''}>${AW.ui.esc(c.name)}</option>`).join('');
};

AW.applyTheme = function () {
  const t = AW.store.get('theme', 'system');
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
};

document.addEventListener('DOMContentLoaded', () => {
  AW.applyTheme();
  document.getElementById('brand-name').textContent = AW.CONFIG.appName;
  const d = AW.TODAY;
  document.getElementById('today').textContent =
    `오늘 ${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

  AW.renderClientPicker();
  document.getElementById('client-picker').addEventListener('change', (e) => {
    AW.state.setActiveClient(e.target.value);
    AW.router.render();
  });
  document.querySelector('.menu-btn').addEventListener('click', () => document.querySelector('.app').classList.toggle('nav-open'));
  document.querySelector('.app').addEventListener('click', (e) => {
    if (e.target.classList.contains('app')) e.target.classList.remove('nav-open');
  });
  AW.router.start();
});
