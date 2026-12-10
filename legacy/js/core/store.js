/* =========================================================
   store.js — localStorage 래퍼
   사생활 모드·저장소 차단 시에도 메모리로 동작한다.
   ========================================================= */
window.AW = window.AW || {};

AW.store = (function () {
  const PREFIX = 'aw.v1.';
  const mem = {};
  function get(key, def) {
    try {
      const raw = window.localStorage.getItem(PREFIX + key);
      if (raw != null) return JSON.parse(raw);
    } catch (e) { /* 차단됨 → 메모리 사용 */ }
    return key in mem ? mem[key] : def;
  }
  function set(key, val) {
    mem[key] = val;
    try { window.localStorage.setItem(PREFIX + key, JSON.stringify(val)); } catch (e) { /* 무시 */ }
  }
  function remove(key) {
    delete mem[key];
    try { window.localStorage.removeItem(PREFIX + key); } catch (e) { /* 무시 */ }
  }
  return { get, set, remove };
})();
