// BACKLOG STATUS 전체 프로젝트 검색 (SYSTEM · SYSTEM편성대기 · HISTORY, 연도 무관) + 직접 입력 — 개발 · 비즈타워 공용
// 서버가 매시간 만드는 목록 사본을 창을 처음 열 때 한 번 받아 둡니다.
(function (root) {
  'use strict';
  const norm = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const B = { rows: null, map: {}, at: '', _p: null };
  B.norm = norm;
  // fetcher(params) -> { srcs: [label], rows: [[srcIndex, name, type, ship, site, cat]], at }
  B.load = (fetcher, refresh) => {
    if (B.rows && !refresh) return Promise.resolve(B.rows);
    if (B._p && !refresh) return B._p;
    const p = fetcher(refresh ? { action: 'backlog', refresh: '1' } : { action: 'backlog' }).then(j => {
      const map = {};
      B.rows = j.rows.map(r => { const o = { src: j.srcs[r[0]], name: r[1], type: r[2], ship: r[3], site: r[4], cat: r[5], key: norm(r[1]) }; o.hay = norm(r[1] + r[2]); if (!map[o.key]) map[o.key] = o; return o; });
      B.map = map; B.at = j.at || '';
      return B.rows;
    }).finally(() => { if (B._p === p) B._p = null; });
    B._p = p; return p;
  };
  B.find = (name) => B.map[norm(name)] || null;
  // every word must match (spaces and case ignored); prefer(row) rows come first, sheet order otherwise
  B.search = (rows, q, prefer, limit) => {
    const ws = String(q || '').trim().split(/\s+/).map(norm).filter(Boolean), key = norm(q);
    const hit = (rows || []).filter(r => ws.every(w => (r.hay || norm(r.name + r.type)).includes(w)));
    const rank = r => (key && norm(r.name) === key ? 0 : prefer && prefer(r) ? 1 : 2);
    const list = hit.map((r, i) => [rank(r), i, r]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
    return { total: list.length, list: list.slice(0, limit || 80) };
  };
  B.meta = (r) => [r.src === 'SYSTEM' ? '' : r.src, r.ship ? '출하 ' + r.ship : '출하일 미정'].filter(Boolean).map(esc).join(' · ');
  root.Backlog = B;
})(window);
