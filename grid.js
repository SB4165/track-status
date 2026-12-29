// 표 공통 기능 (표 표준) — biz.js Grid와 같은 동작: 틀 고정 · 열별 필터/정렬 · 자동 맞춤 · 엑셀 · 범위 복사 · 휴대폰 카드
(function (root) {
  'use strict';
  const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } } };
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const toast = (m, err) => { const t = $('#toast'); if (!t) return; t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2600); };

  // ===================== Grid (table standard) =====================
  // frozen header + first column, per-column filter (sort, value list with counts, contains search),
  // dbl-click edge = auto-fit, widths saved, Excel of filtered rows, range copy (drag / Shift+click, Ctrl+C), cards on phones
  const GS = {};
  function Grid(el, o) {
    const g = GS[o.key] = GS[o.key] || { sort: null, f: {}, w: (() => { try { return JSON.parse(LS.get('track.w.' + o.key) || '{}'); } catch (_) { return {}; } })() };
    const cols = o.cols, val = (c, r) => String(c.get ? (c.get(r) ?? '') : '');
    const pass = (r, skip) => cols.every(c => { if (c === skip || c.act) return true; const f = g.f[c.k]; if (!f) return true; const v = val(c, r); if (f.set && !f.set.has(v)) return false; if (f.text && !v.toUpperCase().includes(f.text.toUpperCase())) return false; return true; });
    let list = o.rows.filter(r => pass(r));
    const sc = g.sort ? cols.find(c => c.k === g.sort.k) : null, s0 = sc || cols.find(c => c.k === (o.defSort || {}).k), dir = g.sort ? g.sort.dir : (o.defSort || {}).dir || 1;
    const sk = (c, r) => (c.sort ? c.sort(r) : val(c, r));
    if (s0) list.sort((a, b) => { const x = sk(s0, a), y = sk(s0, b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko')) * dir; });
    let groups = null;
    if (o.groupBy) {
      const m = new Map(); list.forEach(r => { const gi = o.groupBy(r); if (!m.has(gi.key)) m.set(gi.key, { gi, rs: [] }); m.get(gi.key).rs.push(r); });
      groups = [...m.values()].sort((a, b) => String(a.gi.key).localeCompare(String(b.gi.key), 'ko') * (o.groupDesc ? -1 : 1));
      list = groups.flatMap(x => x.rs);
    }
    g.list = list;
    const nf = cols.filter(c => g.f[c.k]).length;
    const wOf = c => g.w[c.k] || c.w;
    let body = '', ri = 0;
    const rowHtml = (r) => `<tr data-i="${ri}">${cols.map((c, ci) => `<td data-r="${ri}" data-c="${ci}" data-l="${esc(c.label)}" class="c-${c.k} ${c.cls || ''} ${o.card && o.card.top.includes(c.k) ? 'c-top' : ''} ${o.card && o.card.title === c.k ? 'c-title' : ''}">${c.html ? c.html(r) : esc(val(c, r))}</td>`).join('')}</tr>`;
    const rowsOut = (rs) => rs.map(r => { const h = rowHtml(r); ri++; return h; }).join('');
    if (groups) groups.forEach(x => { body += `<tr class="grp"><td colspan="${cols.length}"><b>${esc(x.gi.label)}</b>${x.gi.sub ? ` <span>${esc(x.gi.sub)}</span>` : ''} <em>${x.rs.length}건</em></td></tr>` + rowsOut(x.rs); });
    else body = rowsOut(list);
    const w0 = $('.dt-wrap', el), pos = w0 ? [w0.scrollTop, w0.scrollLeft] : null; // a redraw keeps the place
    el.innerHTML = `<div class="dt-bar"><span class="dt-n">${list.length}건${nf ? ` · 필터 ${nf}` : ''}</span>${nf ? '<button class="btn sm" data-g="reset">필터 초기화</button>' : ''}
      <button class="btn sm dt-mob" data-g="mfilter">필터 · 정렬</button><button class="btn sm dt-pc" data-g="wreset">열 너비 초기화</button><button class="btn sm dt-pc" data-g="copy">선택 복사</button><button class="btn sm" data-g="xlsx">엑셀 다운로드</button></div>
      <div class="dt-wrap"><table class="bzt"><colgroup>${cols.map(c => `<col style="width:${wOf(c)}px">`).join('')}</colgroup>
      <thead><tr>${cols.map((c, ci) => `<th scope="col" data-c="${ci}" class="${g.f[c.k] ? 'flt' : ''}"><span class="th">${esc(c.label)}${g.sort && g.sort.k === c.k ? (g.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</span>${c.act ? '' : `<button class="fb" data-fc="${ci}" aria-label="${esc(c.label)} 필터">▾</button>`}<span class="rz" data-rz="${ci}" title="드래그: 너비 조절 · 더블클릭: 자동 맞춤"></span></th>`).join('')}</tr></thead>
      <tbody>${body || `<tr><td colspan="${cols.length}" class="dt-none">${esc(o.empty || '표시할 내용이 없습니다')}</td></tr>`}</tbody></table></div>`;
    const tbl = $('table', el); if (pos) Object.assign($('.dt-wrap', el), { scrollTop: pos[0], scrollLeft: pos[1] });
    tbl.style.width = cols.reduce((s, c) => s + wOf(c), 0) + 'px';
    const saveW = () => LS.set('track.w.' + o.key, JSON.stringify(g.w));
    // resize + auto-fit
    $$('[data-rz]', el).forEach(h => {
      const c = cols[h.dataset.rz];
      h.addEventListener('mousedown', e => {
        e.preventDefault(); e.stopPropagation(); const x0 = e.clientX, w0 = wOf(c);
        const mv = ev => { g.w[c.k] = Math.max(44, w0 + ev.clientX - x0); el.querySelectorAll('col')[h.dataset.rz].style.width = g.w[c.k] + 'px'; tbl.style.width = cols.reduce((s, cc) => s + wOf(cc), 0) + 'px'; };
        const up = () => { document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); saveW(); };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
      });
      h.addEventListener('dblclick', e => {
        e.stopPropagation();
        const cv = Grid.cv || (Grid.cv = document.createElement('canvas').getContext('2d')); cv.font = '600 13px Pretendard, "Malgun Gothic", sans-serif';
        let mx = cv.measureText(c.label).width + 40;
        list.forEach(r => { String(c.copy ? c.copy(r) : val(c, r)).split('\n').forEach(t => { mx = Math.max(mx, cv.measureText(t).width + 24); }); });
        g.w[c.k] = Math.min(640, Math.ceil(mx)); saveW(); Grid(el, o);
      });
    });
    // header click = sort toggle; ▾ = filter
    $$('thead th', el).forEach(th => th.addEventListener('click', e => {
      if (e.target.closest('.rz')) return;
      const c = cols[th.dataset.c];
      if (e.target.closest('.fb')) { filterPop(el, o, g, c); return; }
      if (c.act) return;
      g.sort = !g.sort || g.sort.k !== c.k ? { k: c.k, dir: 1 } : g.sort.dir > 0 ? { k: c.k, dir: -1 } : null; Grid(el, o);
    }));
    // range selection + row open
    let anchor = null, drag = false, moved = false;
    const cell = t => t && t.closest && t.closest('td[data-r]');
    const paint = (a, b) => { $$('td.sel', el).forEach(t => t.classList.remove('sel')); if (!a || !b) return; const r1 = Math.min(a.r, b.r), r2 = Math.max(a.r, b.r), c1 = Math.min(a.c, b.c), c2 = Math.max(a.c, b.c); $$('td[data-r]', el).forEach(t => { const r = +t.dataset.r, cc = +t.dataset.c; if (r >= r1 && r <= r2 && cc >= c1 && cc <= c2) t.classList.add('sel'); }); g.range = { r1, r2, c1, c2 }; };
    const tb = $('tbody', el);
    tb.addEventListener('mousedown', e => { const t = cell(e.target); if (!t || e.target.closest('button') || matchMedia('(max-width:760px)').matches) return; const p = { r: +t.dataset.r, c: +t.dataset.c }; if (e.shiftKey && anchor) { e.preventDefault(); paint(anchor, p); moved = true; return; } anchor = p; drag = true; moved = false; document.addEventListener('mouseup', () => { drag = false; }, { once: true }); });
    tb.addEventListener('mouseover', e => { if (!drag) return; const t = cell(e.target); if (!t) return; const p = { r: +t.dataset.r, c: +t.dataset.c }; if (p.r !== anchor.r || p.c !== anchor.c) { moved = true; paint(anchor, p); window.getSelection().removeAllRanges(); } });
    tb.addEventListener('click', e => {
      if (e.target.closest('button')) return; const t = cell(e.target); if (!t) return;
      if (moved || e.shiftKey) { moved = false; return; }
      paint(null, null); g.range = null; if (o.onRow) o.onRow(list[+t.dataset.r]);
    });
    const copy = () => {
      const R = g.range; let out;
      if (R) out = list.slice(R.r1, R.r2 + 1).map(r => cols.slice(R.c1, R.c2 + 1).map(c => cleanT(c.copy ? c.copy(r) : val(c, r))).join('\t')).join('\n');
      else out = [cols.filter(c => !c.act).map(c => c.label).join('\t')].concat(list.map(r => cols.filter(c => !c.act).map(c => cleanT(c.copy ? c.copy(r) : val(c, r))).join('\t'))).join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(out) : Promise.reject(new Error('x'))).then(() => toast(R ? '선택한 범위를 복사했습니다' : '전체 표를 복사했습니다 (범위를 끌어서 선택하면 일부만)')).catch(() => toast('복사하지 못했습니다', true));
    };
    el._copy = copy;
    $('.dt-bar', el).onclick = e => {
      const b = e.target.closest('[data-g]'); if (!b) return;
      const a = b.dataset.g;
      if (a === 'reset') { g.f = {}; Grid(el, o); }
      if (a === 'wreset') { g.w = {}; saveW(); Grid(el, o); }
      if (a === 'copy') copy();
      if (a === 'xlsx') exportXlsx(o.sheet || '목록', o.file, cols.filter(c => !c.act), list, val);
      if (a === 'mfilter') mobileFilter(el, o, g);
    };
    function cleanT(s) { return String(s ?? '').replace(/[\t\r\n]+/g, ' '); }
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !String(window.getSelection())) {
      const el = $$('.dt-wrap').map(w => w.parentElement).find(x => GS && $('td.sel', x)); if (el && el._copy) { e.preventDefault(); el._copy(); }
    }
    if (e.key === 'Escape' && $('#fpop.on')) closePop();
  });
  function closePop() { const p = $('#fpop'); if (p) { p.className = ''; p.innerHTML = ''; } }
  function filterPop(el, o, g, c, mobile) {
    let p = $('#fpop'); if (!p) { p = document.createElement('div'); p.id = 'fpop'; document.body.appendChild(p); }
    const val = r => String(c.get ? (c.get(r) ?? '') : '');
    const others = o.rows.filter(r => o.cols.every(cc => { if (cc === c || cc.act) return true; const f = g.f[cc.k]; if (!f) return true; const v = String(cc.get ? (cc.get(r) ?? '') : ''); return (!f.set || f.set.has(v)) && (!f.text || v.toUpperCase().includes(f.text.toUpperCase())); }));
    const cnt = new Map(); others.forEach(r => { const v = val(r); cnt.set(v, (cnt.get(v) || 0) + 1); });
    const vals = [...cnt.keys()].sort((a, b) => (a === '') - (b === '') || a.localeCompare(b, 'ko'));
    const f = g.f[c.k] || {}; const sel = new Set(f.set ? [...f.set] : vals);
    p.className = 'on' + (mobile || matchMedia('(max-width:760px)').matches ? ' sheet-b' : '');
    p.innerHTML = `<div class="fp-h"><b>${esc(c.label)}</b><button class="icon-btn" data-fx aria-label="닫기">✕</button></div>
      <div class="fp-s"><button class="btn sm" data-sd="1">오름차순 ▲</button><button class="btn sm" data-sd="-1">내림차순 ▼</button></div>
      <input type="search" class="fp-t" placeholder="포함 검색 (입력한 글자가 들어간 값)" value="${esc(f.text || '')}">
      <label class="fp-all"><input type="checkbox" data-all> 전체 선택</label>
      <div class="fp-l">${vals.map((v, i) => `<label data-v="${esc(v.toUpperCase())}"><input type="checkbox" data-i="${i}" ${sel.has(v) ? 'checked' : ''}> <span>${v === '' ? '(빈 값)' : esc(v)}</span><em>${cnt.get(v)}</em></label>`).join('')}</div>
      <div class="fp-f"><button class="btn sm" data-fx>취소</button><button class="btn sm primary" data-ok>확인</button></div>`;
    if (!p.classList.contains('sheet-b')) { const th = $(`th[data-c="${o.cols.indexOf(c)}"]`, el).getBoundingClientRect(); p.style.left = Math.min(window.innerWidth - 290, Math.max(8, th.left)) + 'px'; p.style.top = Math.min(window.innerHeight - 380, th.bottom + 4) + 'px'; } else { p.style.left = ''; p.style.top = ''; }
    const all = $('[data-all]', p), boxes = $$('.fp-l input', p);
    const sync = () => { const vis = boxes.filter(b => !b.closest('label').hidden); all.checked = vis.length > 0 && vis.every(b => b.checked); };
    sync();
    all.onchange = () => { boxes.forEach(b => { if (!b.closest('label').hidden) b.checked = all.checked; }); };
    boxes.forEach(b => b.onchange = sync);
    const t = $('.fp-t', p); t.oninput = () => { const q = t.value.trim().toUpperCase(); $$('.fp-l label', p).forEach(l => { l.hidden = !!q && !l.dataset.v.includes(q); }); sync(); };
    t.oninput(); setTimeout(() => t.focus(), 20);
    p.onclick = e => {
      if (e.target.closest('[data-fx]')) { closePop(); return; }
      const sd = e.target.closest('[data-sd]'); if (sd) { g.sort = { k: c.k, dir: +sd.dataset.sd }; closePop(); Grid(el, o); return; }
      if (e.target.closest('[data-ok]')) {
        const chosen = new Set(boxes.filter(b => b.checked).map(b => vals[+b.dataset.i]));
        const text = t.value.trim();
        const nf = {}; if (chosen.size !== vals.length) nf.set = chosen; if (text) { nf.text = text; nf.set = null; }
        if (nf.set || nf.text) g.f[c.k] = nf; else delete g.f[c.k];
        closePop(); Grid(el, o);
      }
    };
  }
  function mobileFilter(el, o, g) {
    let p = $('#fpop'); if (!p) { p = document.createElement('div'); p.id = 'fpop'; document.body.appendChild(p); }
    p.className = 'on sheet-b';
    p.innerHTML = `<div class="fp-h"><b>필터 · 정렬</b><button class="icon-btn" data-fx aria-label="닫기">✕</button></div><div class="fp-m">${o.cols.filter(c => !c.act).map(c => `<button class="btn" data-mc="${o.cols.indexOf(c)}">${esc(c.label)}${g.f[c.k] ? ' <b class="red">●</b>' : ''}${g.sort && g.sort.k === c.k ? (g.sort.dir > 0 ? ' ▲' : ' ▼') : ''}</button>`).join('')}</div><div class="fp-f"><button class="btn" data-fx>닫기</button></div>`;
    p.onclick = e => { if (e.target.closest('[data-fx]')) { closePop(); return; } const b = e.target.closest('[data-mc]'); if (b) filterPop(el, o, g, o.cols[b.dataset.mc], true); };
  }
  function loadScript(url) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = url; s.onload = res; s.onerror = () => rej(new Error('라이브러리를 불러오지 못했습니다')); document.head.appendChild(s); }); }
  async function exportXlsx(sheet, name, cols, list, val) {
    const aoa = [cols.map(c => c.label)].concat(list.map(r => cols.map(c => String(c.copy ? c.copy(r) : val(c, r)))));
    const fn = `${name}_${ymd(new Date()).replace(/-/g, '').slice(2)}`;
    try {
      if (!window.XLSX) await loadScript(XLSX_URL);
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = cols.map(c => ({ wch: Math.max(8, Math.round((c.w || 100) / 8)) })); ws['!freeze'] = { xSplit: 0, ySplit: 1 };
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, sheet); XLSX.writeFile(wb, fn + '.xlsx');
    } catch (_) {
      const csv = '\ufeff' + aoa.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = fn + '.csv'; a.click(); toast('엑셀 라이브러리를 불러오지 못해 CSV로 저장했습니다');
    }
  }
  root.TGrid = Grid;
})(window);
