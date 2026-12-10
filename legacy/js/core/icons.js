/* =========================================================
   icons.js — Lucide 아이콘 (lucide-static v1.86.0, ISC License)
   https://lucide.dev · 원본 SVG를 그대로 옮겨 CDN 없이 동작한다.
   새 아이콘이 필요하면 https://lucide.dev/icons 에서 SVG 안쪽
   요소만 복사해 아래 목록에 추가한다.

   사용:  AW.icon('star')                 → <svg …> 문자열 (1em 크기)
          AW.icon('menu', { size: 20 })
          HTML: <i data-icon="search"></i>  → 페이지 로드 시 SVG로 교체
   ========================================================= */
window.AW = window.AW || {};

AW.icons = {
  'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
  settings: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  menu: '<path d="M4 5h16"/><path d="M4 12h16"/><path d="M4 19h16"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>'
};

AW.icon = function (name, opts) {
  const o = opts || {};
  const body = AW.icons[name];
  if (!body) return '';
  const size = o.size == null ? '1em' : o.size;
  return `<svg class="icon icon-${name}${o.cls ? ' ' + o.cls : ''}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
};

/* 정적 HTML의 <i data-icon="…" data-size="…"> 자리표시를 SVG로 교체 */
AW.hydrateIcons = function (root) {
  (root || document).querySelectorAll('i[data-icon]').forEach((el) => {
    el.outerHTML = AW.icon(el.dataset.icon, { size: el.dataset.size });
  });
};
document.addEventListener('DOMContentLoaded', () => AW.hydrateIcons());
