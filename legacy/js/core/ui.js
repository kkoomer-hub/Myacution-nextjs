/* =========================================================
   ui.js — 공통 포맷터 · 작은 UI 조각
   ========================================================= */
window.AW = window.AW || {};

AW.ui = (function () {
  /* 원 → '12억 3,400만' */
  function won(v) {
    if (v == null || isNaN(v)) return '—';
    const neg = v < 0; v = Math.abs(Math.round(v));
    const eok = Math.floor(v / 100000000);
    const man = Math.floor((v % 100000000) / 10000);
    let s = '';
    if (eok) s += `${eok.toLocaleString('ko-KR')}억`;
    if (man) s += `${eok ? ' ' : ''}${man.toLocaleString('ko-KR')}만`;
    if (!s) s = `${v.toLocaleString('ko-KR')}`;
    return (neg ? '−' : '') + s;
  }
  /* 원 → '1,234,567,777원' (입찰가처럼 끝자리까지 보여야 할 때) */
  const wonFull = (v) => (v == null ? '—' : `${Math.round(v).toLocaleString('ko-KR')}원`);
  const pct = (v, d = 1) => (v == null || isNaN(v) ? '—' : `${(v * 100).toFixed(d)}%`);
  const pyeong = (m2) => (m2 / 3.3058).toFixed(1);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function dday(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    const n = Math.round((d - AW.TODAY) / 86400000);
    return n === 0 ? 'D-DAY' : n > 0 ? `D-${n}` : `D+${-n}`;
  }
  function dateLabel(s) {
    const d = new Date(s + 'T00:00:00');
    return `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, '0')} (${'일월화수목금토'[d.getDay()]})`;
  }

  function verdictBadge(v) {
    const label = AW.screen.VERDICT[v].label;
    return `<span class="badge badge-${v}"><span class="dot" aria-hidden="true"></span>${label}</span>`;
  }
  const tag = (t, kind = '') => `<span class="tag ${kind}">${esc(t)}</span>`;

  function rightTags(p, cfg) {
    return p.rights.map((r) => tag(r, cfg.rights[r] === 'exclude' ? 'tag-bad' : 'tag-warn')).join('');
  }

  return { won, wonFull, pct, pyeong, esc, dday, dateLabel, verdictBadge, tag, rightTags };
})();
