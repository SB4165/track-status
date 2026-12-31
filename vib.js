// FAT 테스트 > 진동 — 진동 측정 CSV(보통 20개)를 브라우저에서 한 번에 읽어 파일별 MIN-MAX(P-P)를 계산 (CSV는 전송하지 않음)
// CSV: '#-OVER…' 머리/구분 줄 + 값(mm) 1열. 절댓값 ABN_LIMIT 이상은 센서 범위 초과로 보고 제외하고, 진동 구간의 MAX − MIN을 구함.
// 핸드(X1/X2) × 방향(LONG 또는 LEFT / SHORT 또는 RIGHT) 4칸마다 MIN-MAX가 가장 큰 파일의 값을 저장 (app.js VibTab.upload)
(function (root) {
  'use strict';
  const ABN_LIMIT = 10; // mm
  const KINDS = [['L', 'LONG/LEFT'], ['S', 'SHORT/RIGHT']];
  const HANDS = ['X1', 'X2'];
  const KLBL = Object.fromEntries(KINDS);
  const KORD = (k) => { const i = KINDS.findIndex(x => x[0] === k); return i < 0 ? 99 : i; };
  // ---- pure core (tests/vib.test.js) ----
  function parseName(name) {
    const base = String(name || '').replace(/\.[^.]*$/, '');
    const sm = base.match(/LONG|SHORT|LEFT|RIGHT/i); const side = sm ? sm[0].toUpperCase() : '';
    const kind = !side ? '' : side === 'LONG' || side === 'LEFT' ? 'L' : 'S';
    const hm = base.match(/(?:^|[^A-Z0-9])X([12])(?:[^0-9]|$)/i);
    const nm = base.match(/(\d+)\s*$/);
    const pm = base.match(/^(.*?)[_\s-]*X[12](?:[^0-9]|$)/i);
    return { base, kind, side, hand: hm ? 'X' + hm[1] : '', no: nm ? nm[1] : '', prefix: pm ? pm[1] : '' };
  }
  // 진동 구간만 계산 (v90, PC 계산기 1.2 Core.cs 와 같은 규칙 — 한쪽을 고치면 다른 쪽도 맞출 것)
  // 1) '#' 줄과 ABN_LIMIT 이상 값에서 끊어 가장 길게 이어진 값만 사용
  // 2) 중심선 = 중앙값. 중심선을 처음 지나는 점 ~ 마지막으로 지나는 점 = 진동 구간 (센서 진입·이탈 제외)
  // 3) 구간을 믿을 수 없으면 값을 내지 않고 check 에 이유를 남김
  const MIN_RUN = 0.9, MAX_HEAD = 0.05, MAX_TAIL = 0.2, MIN_CROSS = 4;
  function calcText(text) {
    const v = [], ln = []; let total = 0, from = 0, bs = 0, bn = 0;
    const cut = () => { if (v.length - from > bn) { bs = from; bn = v.length - from; } from = v.length; };
    const none = (check) => ({ n: 0, excl: total, min: null, max: null, pp: null, range: '', check });
    const lines = String(text || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (!l) continue;
      if (l.charCodeAt(0) === 35) { cut(); continue; } // '#'
      const t = l.slice(l.lastIndexOf(',') + 1).trim(); if (!t) continue;
      const x = Number(t); if (!isFinite(x)) { cut(); continue; }
      total++; if (Math.abs(x) >= ABN_LIMIT) { cut(); continue; }
      v.push(x); ln.push(i + 1);
    }
    cut(); if (!v.length) return none('');
    if (bn < v.length * MIN_RUN) return none('측정값이 중간에 끊김');
    const a = v.slice(bs, bs + bn), o = Float64Array.from(a).sort(), mid = (o[(bn - 1) >> 1] + o[bn >> 1]) / 2;
    let first = -1, last = -1, cross = 0, side = 0;
    for (let i = 0; i < bn; i++) { const s = Math.sign(a[i] - mid); if (!s) continue; if (side && s !== side) { cross++; if (first < 0) first = i; last = i - 1; } side = s; }
    if (cross < MIN_CROSS) return none('진동 구간을 찾지 못함');
    if (first > bn * MAX_HEAD || bn - 1 - last > bn * MAX_TAIL) return none('신호가 기울었거나 진입·이탈 구간이 김');
    let min = a[first], max = a[first]; for (let i = first; i <= last; i++) { if (a[i] < min) min = a[i]; if (a[i] > max) max = a[i]; }
    const n = last - first + 1;
    return { n, excl: total - n, min, max, pp: Math.round((max - min) * 1e6) / 1e6, range: `${ln[bs + first]}~${ln[bs + last]}`, check: '' };
  }
  const f4 = (v) => (v == null ? '' : (Math.round(v * 1e4) / 1e4).toFixed(4));
  // largest P-P per hand × kind; tie -> lower file number (first in sorted order)
  function best(files) {
    const out = { X1: {}, X2: {} };
    HANDS.forEach(h => KINDS.forEach(([k]) => {
      let b = null;
      files.filter(f => f.hand === h && f.kind === k && f.pp != null).forEach(f => { if (!b || Number(f4(f.pp)) > Number(f4(b.pp))) b = f; });
      out[h][k] = b;
    }));
    return out;
  }
  const sortFiles = (a, b) => (a.hand || 'Z').localeCompare(b.hand || 'Z') || KORD(a.kind) - KORD(b.kind) || a.side.localeCompare(b.side) || (Number(a.no) || 0) - (Number(b.no) || 0) || a.name.localeCompare(b.name);
  const fileLabel = (f) => `${f.side || ''}_${f.no || '?'}`;
  // 파일명 앞부분 ↔ 프로젝트명: 글자/숫자 토막이 연속으로 같아야 함 (ITR1 은 ITR12 와 다름, '01' = '1')
  const toks = (s) => (String(s || '').toUpperCase().match(/[A-Z]+|\d+/g) || []).map(t => (/^\d/.test(t) ? String(Number(t)) : t));
  function matchProj(prefix, name) {
    const a = toks(prefix), b = toks(name);
    if (!a.some(t => /^[A-Z]/.test(t)) || !a.some(t => /^\d/.test(t))) return false;
    for (let i = 0; i + a.length <= b.length; i++) if (a.every((t, j) => b[i + j] === t)) return true;
    return false;
  }

  if (typeof document === 'undefined') { root.VibCore = { parseName, calcText, best, f4, fileLabel, matchProj, sortFiles, ABN_LIMIT, KINDS }; return; }

  // ---- UI ----
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, err) => { const t = $('#toast'); if (!t) return; t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2600); };
  let PROJECTS = null; // { qa: [{name,label}], mfg: [...] }
  const st = { track: '', proj: '', auto: false, hand: '', files: [], busy: false }; // 프로젝트·구분은 저장하지 않음 (이전 장비에 잘못 저장 방지)
  const view = () => $('#viewVib');

  function build() {
    const v = view(); if (!v || v.dataset.built) return; v.dataset.built = '1';
    v.innerHTML = `
      <div class="vib-grid">
        <section class="fat-card">
          <div class="fat-h"><h3>진동 측정값 계산</h3><span class="fat-hint">CSV는 이 브라우저 안에서만 계산됩니다 (결과값만 저장)</span></div>
          <label class="vib-drop" id="vbDrop"><input type="file" id="vbFile" accept=".csv,.txt,text/csv,text/plain" multiple hidden>
            <b>CSV 파일 20개를 한 번에 선택하거나 끌어다 놓기</b><span>파일명의 X1/X2, LONG·LEFT / SHORT·RIGHT, 끝 번호(_001)를 자동 인식</span></label>
          <div class="fat-info" id="vbInfo">
            <label><span>구분</span><span class="seg" data-vb="track"><button type="button" data-v="qa">품질</button><button type="button" data-v="mfg">제조</button></span></label>
            <label class="fi-w"><span>프로젝트</span><select class="in" id="vbProj"></select></label>
            <label id="vbHandL" hidden><span>파일명에 없는 핸드</span><span class="seg" data-vb="hand"><button type="button" data-v="X1">X1</button><button type="button" data-v="X2">X2</button></span></label>
          </div>
          <div class="vib-act"><span class="hint" id="vbMeta"></span><button type="button" class="btn ghost" id="vbClear">초기화</button></div>
          <div class="hint vib-rule">MIN-MAX = 진동 구간의 (최대값 − 최소값). 센서에 들어오고 나가는 구간과 절댓값 ${ABN_LIMIT}mm 이상인 값은 제외합니다.</div>
        </section>
        <section class="fat-card">
          <div class="fat-h"><h3>대시보드 입력값</h3><button type="button" class="btn primary" id="vbUpload" disabled>대시보드에 저장</button></div>
          <div id="vbSum"></div>
          <div id="vbTbl"></div>
        </section>
      </div>`;
    v.addEventListener('click', onClick);
    $('#vbProj').addEventListener('change', e => { st.proj = e.target.value; st.auto = false; paint(); });
    $('#vbFile').addEventListener('change', e => { const l = Array.from(e.target.files); e.target.value = ''; addFiles(l); });
    const dz = $('#vbDrop');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('on'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('on'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('on'); addFiles(e.dataTransfer.files); });
    renderProj(); paint();
  }
  function onClick(e) {
    const sb = e.target.closest('[data-vb] button');
    if (sb) { const k = sb.parentElement.dataset.vb; st[k] = k === 'track' && st[k] === sb.dataset.v ? '' : sb.dataset.v;
      if (k === 'track') renderProj(); else { st.files.forEach(f => { if (!f.hand) f.hand = st.hand; }); st.files.sort(sortFiles); }
      paint(); return; }
    if (e.target.closest('#vbClear')) { Object.assign(st, { files: [], hand: '', proj: '', auto: false }); renderProj(); paint(); return; }
    const hb = e.target.closest('[data-hand]'); if (hb) { const f = st.files.find(x => x.id === hb.dataset.hand); if (f) { f.hand = f.hand === 'X1' ? 'X2' : 'X1'; paint(); } return; }
    const rm = e.target.closest('[data-rm]'); if (rm) { st.files = st.files.filter(x => x.id !== rm.dataset.rm); paint(); return; }
    if (e.target.closest('#vbUpload')) upload();
  }
  const projList = () => (PROJECTS ? PROJECTS[st.track || 'qa'] || [] : []);
  const prefixes = () => [...new Set(st.files.map(f => f.prefix).filter(Boolean).map(p => toks(p).join(' ')).filter(Boolean))];
  function renderProj() {
    const sel = $('#vbProj'); if (!sel) return;
    const list = projList();
    if (PROJECTS && st.proj && !list.some(x => x.name === st.proj)) st.proj = '';
    autoProj();
    sel.innerHTML = `<option value="">${!PROJECTS ? '프로젝트 불러오는 중…' : !st.track ? '구분을 먼저 선택하세요' : list.length ? `프로젝트 선택 (${list.length})` : '선택 가능한 프로젝트 없음'}</option>`
      + (st.track ? list.map(x => `<option value="${esc(x.name)}" ${x.name === st.proj ? 'selected' : ''}>${esc(x.label)}</option>`).join('') : '');
  }
  // 파일명 앞부분(X1/X2 앞)과 맞는 프로젝트가 정확히 1건일 때만 자동 선택. 직접 고른 값은 바꾸지 않음
  function autoProj() {
    if (!st.track || (st.proj && !st.auto)) return;
    const pre = prefixes(); const hit = pre.length === 1 ? projList().filter(x => matchProj(pre[0], x.name)) : [];
    st.proj = hit.length === 1 ? hit[0].name : ''; st.auto = !!st.proj;
  }
  let seq = 0;
  async function addFiles(fl) {
    const arr = Array.from(fl || []); if (!arr.length) return;
    st.busy = true; paint(); let dup = 0;
    for (const file of arr) {
      if (st.files.some(f => f.name === file.name && f.size === file.size && f.mt === file.lastModified)) { dup++; continue; }
      try { const r = calcText(await file.text()); const n = parseName(file.name); st.files.push(Object.assign({ id: 'f' + (++seq), name: file.name, size: file.size, mt: file.lastModified }, n, { named: !!n.hand, hand: n.hand || st.hand }, r)); }
      catch (e) { toast(`${file.name} 읽기 실패: ${e.message}`, true); }
    }
    st.files.sort(sortFiles); st.busy = false;
    if (dup) toast(`이미 추가된 파일 ${dup}개는 건너뛰었습니다`);
    renderProj(); paint();
  }
  const TBL = () => [
    { k: 'hand', label: '핸드', w: 72, get: f => f.hand || '미지정', html: f => (f.named ? `<b>${f.hand}</b>` : `<button type="button" class="btn sm${f.hand ? '' : ' danger'}" data-hand="${f.id}" title="눌러서 X1/X2 변경">${f.hand || '선택'}</button>`) },
    { k: 'kind', label: '구분', w: 118, get: f => KLBL[f.kind] || '구분 불가' },
    { k: 'name', label: '파일', w: 300, get: f => f.name },
    { k: 'pp', label: 'MIN-MAX', w: 122, cls: 'num', get: f => (f.check ? '확인 필요' : f4(f.pp)), sort: f => (f.pp == null ? -1 : f.pp), html: f => `<b${f.check ? ' class="ex"' : ''}>${f.check ? '확인 필요' : f4(f.pp) || '-'}</b>${f.top ? ' <em class="mx-tag">최대</em>' : ''}` },
    { k: 'min', label: 'MIN', w: 88, cls: 'num', get: f => f4(f.min), sort: f => (f.min == null ? -99 : f.min) },
    { k: 'max', label: 'MAX', w: 88, cls: 'num', get: f => f4(f.max), sort: f => (f.max == null ? -99 : f.max) },
    { k: 'n', label: '값 개수', w: 92, cls: 'num', get: f => f.n.toLocaleString(), sort: f => f.n },
    { k: 'excl', label: '제외', w: 72, cls: 'num', get: f => f.excl.toLocaleString(), sort: f => f.excl },
    { k: 'range', label: '계산 구간(줄)', w: 170, get: f => f.check || f.range },
    { k: 'act', label: '', w: 60, act: 1, html: f => `<button type="button" class="ib" data-rm="${f.id}" title="목록에서 빼기" aria-label="${esc(f.name)} 목록에서 빼기">×</button>` },
  ];
  function paint() {
    if (!view() || !view().dataset.built) return;
    const fs = st.files; const b = best(fs);
    const noHand = fs.some(f => !f.named);
    $('#vbHandL').hidden = !noHand;
    document.querySelectorAll('#vbInfo [data-vb]').forEach(g => g.querySelectorAll('button').forEach(x => x.classList.toggle('on', st[g.dataset.vb] === x.dataset.v)));
    $('#vbMeta').textContent = st.busy ? '계산 중…' : fs.length ? `파일 ${fs.length}개${st.auto ? ' · 프로젝트 자동 선택됨' : ''}` : '';
    fs.forEach(f => { f.top = !!f.hand && !!f.kind && b[f.hand][f.kind] === f; });
    const inCell = (h, k) => fs.filter(f => f.hand === h && f.kind === k);
    const warn = [];
    const pre = prefixes();
    if (pre.length > 1) warn.push('파일명 앞부분이 서로 다릅니다 — 다른 장비 파일이 섞였는지 확인하세요: ' + pre.join(' / '));
    if (st.proj && pre.length === 1 && !matchProj(pre[0], st.proj)) warn.push(`파일명(${pre[0]})과 선택한 프로젝트(${st.proj})가 다릅니다 — 확인하세요`);
    const un = fs.filter(f => !f.hand).length; if (un) warn.push(`파일명에 X1/X2가 없는 파일 ${un}개 — 핸드를 선택해야 저장할 수 있습니다`);
    const nk = fs.filter(f => !f.kind).length; if (nk) warn.push(`LONG/LEFT/SHORT/RIGHT를 알 수 없는 파일 ${nk}개는 제외됩니다`);
    const ck = fs.filter(f => f.check); if (ck.length) warn.push(`확인 필요 ${ck.length}개는 계산에서 빠졌습니다. 원 프로그램에서 확인하세요: ${ck.slice(0, 4).map(f => `${f.hand} ${fileLabel(f)}`.trim()).join(', ')}${ck.length > 4 ? ' 외' : ''}`);
    const bad = fs.filter(f => f.n === 0 && !f.check).length; if (bad) warn.push(`값을 읽지 못한 파일 ${bad}개`);
    HANDS.forEach(h => KINDS.forEach(([k, l]) => { if (new Set(inCell(h, k).map(f => f.side)).size > 1) warn.push(`${h} ${l}에 두 종류 파일이 함께 있어 그중 큰 값을 사용합니다`); }));
    const cell = (h, k) => { const f = b[h][k]; const all = inCell(h, k), n = all.filter(x => x.pp != null).length, c = all.filter(x => x.check).length; return `<div class="vc${f ? ' on' : ''}"><b>${f ? f4(f.pp) : '-'}</b><small>${f ? `${esc(fileLabel(f))} · ${n}개 중 최대${c ? ` · 확인 필요 ${c}개` : ''}` : c ? `확인 필요 ${c}개` : '파일 없음'}</small></div>`; };
    $('#vbSum').innerHTML = fs.length ? `<div class="vib-mx"><span></span>${KINDS.map(([, l]) => `<span class="vl">${l}</span>`).join('')}${HANDS.map(h => `<span class="vhn">${h}</span>${KINDS.map(([k]) => cell(h, k)).join('')}`).join('')}</div>${warn.map(w => `<div class="fat-warn">${esc(w)}</div>`).join('')}` : '<div class="fat-none">진동 CSV를 선택하면 대시보드에 입력할 4개 값이 표시됩니다</div>';
    if (fs.length) root.TGrid($('#vbTbl'), { key: 'vib', cols: TBL(), rows: fs, file: '진동_측정값', sheet: '진동', empty: '표시할 파일이 없습니다', card: { top: ['hand', 'kind'], title: 'pp' } }); else $('#vbTbl').innerHTML = '';
    const up = $('#vbUpload');
    up.disabled = st.busy || !!un || !HANDS.some(h => KINDS.some(([k]) => b[h][k]));
    up.textContent = st.track ? `대시보드에 저장 (${st.track === 'mfg' ? '제조' : '품질'})` : '대시보드에 저장';
    up.title = '선택한 프로젝트의 진동 공정에 표시된 값을 함께 저장 — 저장할 때마다 비밀번호 입력';
  }
  async function upload() {
    const miss = [];
    if (!st.track) miss.push(['track', '구분']); if (!st.proj) miss.push(['proj', '프로젝트']);
    document.querySelectorAll('#vbInfo .miss').forEach(x => x.classList.remove('miss'));
    if (miss.length) { miss.forEach(([k]) => { const el = k === 'proj' ? $('#vbProj') : $(`#vbInfo [data-vb="${k}"]`); if (el) el.classList.add('miss'); }); toast('선택해 주세요: ' + miss.map(x => x[1]).join(', '), true); return; }
    if (!root.VibTab.upload) { toast('저장 기능을 불러오지 못했습니다', true); return; }
    const b = best(st.files); const u = { track: st.track, proj: st.proj, hands: { X1: {}, X2: {} } };
    HANDS.forEach(h => KINDS.forEach(([k]) => { const f = b[h][k]; if (f) u.hands[h][k] = { v: f4(f.pp), f: fileLabel(f) }; }));
    await root.VibTab.upload(u);
  }
  root.VibTab = { setProjects(l) { PROJECTS = l || { qa: [], mfg: [] }; renderProj(); paint(); }, show() { build(); }, upload: null };
  root.VibCore = { parseName, calcText, best, f4, fileLabel, matchProj, sortFiles, ABN_LIMIT, KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
