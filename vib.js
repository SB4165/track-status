// FAT 테스트 > 진동 — 진동 측정 CSV 여러 개를 브라우저에서 읽어 파일별 MIN-MAX(P-P)를 계산 (서버 전송 없음)
// CSV: '#-OVER…' 머리/구분 줄 + 값(mm) 1열. 절댓값 ABN_LIMIT 이상은 센서 범위 초과로 보고 제외.
// LONG / SHORT / LEFT / RIGHT 각각 MIN-MAX가 가장 큰 파일의 값과 파일 번호를 진동 공정 X1/X2 측정값으로 업로드 (app.js VibTab.upload)
// 파일명 구분 그대로 기록: LONG·SHORT 파일은 LONG·SHORT, LEFT·RIGHT 파일은 LEFT·RIGHT (서로 변환하지 않음)
(function (root) {
  'use strict';
  const ABN_LIMIT = 10; // mm
  const LSK = 'track.vib';
  const KINDS = [['L', 'LONG'], ['S', 'SHORT'], ['LT', 'LEFT'], ['RT', 'RIGHT']]; // detail keys (L/S = 기존 데이터 호환)
  const KLBL = Object.fromEntries(KINDS);
  const KORD = (k) => { const i = KINDS.findIndex(x => x[0] === k); return i < 0 ? 99 : i; };
  // ---- pure core (tests/vib.test.js) ----
  function parseName(name) {
    const base = String(name || '').replace(/\.[^.]*$/, '');
    const kind = /LONG/i.test(base) ? 'L' : /SHORT/i.test(base) ? 'S' : /LEFT/i.test(base) ? 'LT' : /RIGHT/i.test(base) ? 'RT' : '';
    const hm = base.match(/(?:^|[^A-Z0-9])X([12])(?:[^0-9]|$)/i);
    const nm = base.match(/(\d+)\s*$/);
    const pm = base.match(/^(.*?)[_\s-]*X[12](?:[^0-9]|$)/i);
    return { base, kind, hand: hm ? 'X' + hm[1] : '', no: nm ? nm[1] : '', prefix: pm ? pm[1] : '' };
  }
  function calcText(text) {
    let n = 0, excl = 0, min = Infinity, max = -Infinity;
    const lines = String(text || '').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i]; if (!l || l.charCodeAt(0) === 35) continue; // '#'
      const c = l.lastIndexOf(','); const t = (c >= 0 ? l.slice(c + 1) : l).trim(); if (!t) continue;
      const v = Number(t); if (!isFinite(v)) continue;
      if (Math.abs(v) >= ABN_LIMIT) { excl++; continue; }
      n++; if (v < min) min = v; if (v > max) max = v;
    }
    if (!n) return { n: 0, excl, min: null, max: null, pp: null };
    return { n, excl, min, max, pp: Math.round((max - min) * 1e6) / 1e6 };
  }
  const f4 = (v) => (v == null ? '' : (Math.round(v * 1e4) / 1e4).toFixed(4));
  // largest P-P per kind; tie -> lower file number (first in sorted order)
  function best(files) {
    const out = {};
    KINDS.forEach(([k]) => {
      let b = null;
      files.filter(f => f.kind === k && f.pp != null).forEach(f => { if (!b || Number(f4(f.pp)) > Number(f4(b.pp))) b = f; });
      out[k] = b;
    });
    return out;
  }
  const sortFiles = (a, b) => KORD(a.kind) - KORD(b.kind) || (Number(a.no) || 0) - (Number(b.no) || 0) || a.name.localeCompare(b.name);
  const fileLabel = (f) => `${KLBL[f.kind] || ''}_${f.no || '?'}`;

  if (typeof document === 'undefined') { root.VibCore = { parseName, calcText, best, f4, fileLabel, ABN_LIMIT, KINDS }; return; }

  // ---- UI ----
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toast = (m, err) => { const t = $('#toast'); if (!t) return; t.textContent = m; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2600); };
  const LS = { get() { try { return JSON.parse(localStorage.getItem(LSK) || '{}'); } catch (_) { return {}; } }, set(o) { try { localStorage.setItem(LSK, JSON.stringify(o)); } catch (_) { /* ignore */ } } };
  let PROJECTS = null; // { qa: [{name,label}], mfg: [...] }
  const st = { track: '', proj: '', hand: '', files: [], busy: false };
  const view = () => $('#viewVib');
  const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  function build() {
    const v = view(); if (!v || v.dataset.built) return; v.dataset.built = '1';
    v.innerHTML = `
      <div class="vib-grid">
        <section class="fat-card">
          <div class="fat-h"><h3>진동 측정값 계산</h3><span class="fat-hint">파일은 이 브라우저 안에서만 계산됩니다 (서버 전송 없음)</span></div>
          <div class="fat-info" id="vbInfo">
            <label><span>구분</span><span class="seg" data-vb="track"><button type="button" data-v="qa">품질</button><button type="button" data-v="mfg">제조</button></span></label>
            <label class="fi-w"><span>프로젝트</span><select class="in" id="vbProj"></select></label>
            <label><span>핸드</span><span class="seg" data-vb="hand"><button type="button" data-v="X1">X1</button><button type="button" data-v="X2">X2</button></span></label>
          </div>
          <label class="vib-drop" id="vbDrop"><input type="file" id="vbFile" accept=".csv,.txt,text/csv,text/plain" multiple hidden>
            <b>CSV 파일 선택 또는 끌어다 놓기</b><span>여러 개 선택 가능 · 파일명의 LONG/SHORT/LEFT/RIGHT, X1/X2, 끝 번호(_001)를 자동 인식</span></label>
          <div class="vib-act"><span class="hint" id="vbMeta"></span><button type="button" class="btn ghost" id="vbClear">초기화</button></div>
          <div class="hint vib-rule">MIN-MAX = 파일 안의 (최대값 − 최소값). 절댓값 ${ABN_LIMIT}mm 이상인 값은 센서 범위 초과로 보고 제외합니다.</div>
        </section>
        <section class="fat-card">
          <div class="fat-h"><h3>결과</h3><button type="button" class="btn primary" id="vbUpload" disabled>측정값 업로드</button></div>
          <div id="vbSum"></div>
          <div class="vib-tw"><table class="vib-tbl" id="vbTbl"></table></div>
        </section>
      </div>`;
    const saved = LS.get(); st.track = ''; st.hand = ''; st.proj = saved.proj || ''; // 구분은 매번 직접 선택
    v.addEventListener('click', onClick);
    $('#vbProj').addEventListener('change', e => { st.proj = e.target.value; LS.set({ proj: st.proj }); paint(); });
    $('#vbFile').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
    const dz = $('#vbDrop');
    dz.addEventListener('dragover', e => { e.preventDefault(); dz.classList.add('on'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('on'));
    dz.addEventListener('drop', e => { e.preventDefault(); dz.classList.remove('on'); addFiles(e.dataTransfer.files); });
    renderProj(); paint();
  }
  function onClick(e) {
    const sb = e.target.closest('[data-vb] button');
    if (sb) { const k = sb.parentElement.dataset.vb; st[k] = st[k] === sb.dataset.v ? '' : sb.dataset.v; if (k === 'track') renderProj(); paint(); return; }
    if (e.target.closest('#vbClear')) { st.files = []; paint(); return; }
    const rm = e.target.closest('[data-rm]'); if (rm) { st.files.splice(Number(rm.dataset.rm), 1); paint(); return; }
    if (e.target.closest('#vbUpload')) upload();
  }
  const projList = () => (PROJECTS ? PROJECTS[st.track || 'qa'] || [] : []);
  function renderProj() {
    const sel = $('#vbProj'); if (!sel) return;
    const list = projList();
    if (PROJECTS && st.proj && !list.some(x => x.name === st.proj)) st.proj = '';
    if (!st.proj && st.files.length) autoProj();
    sel.innerHTML = `<option value="">${!PROJECTS ? '프로젝트 불러오는 중…' : !st.track ? '구분을 먼저 선택하세요' : list.length ? `프로젝트 선택 (${list.length})` : '선택 가능한 프로젝트 없음'}</option>`
      + (st.track ? list.map(x => `<option value="${esc(x.name)}" ${x.name === st.proj ? 'selected' : ''}>${esc(x.label)}</option>`).join('') : '');
  }
  // 파일명 앞부분(X1 앞)과 프로젝트명이 한 건만 맞으면 자동 선택
  function autoProj() {
    const pre = norm((st.files[0] || {}).prefix); if (!pre || !st.track) return;
    const hit = projList().filter(x => norm(x.name).startsWith(pre)); if (hit.length === 1) st.proj = hit[0].name;
  }
  async function addFiles(fl) {
    const arr = Array.from(fl || []); if (!arr.length) return;
    st.busy = true; paint();
    for (const file of arr) {
      if (st.files.some(f => f.name === file.name && f.size === file.size)) continue;
      try { const r = calcText(await file.text()); st.files.push(Object.assign({ name: file.name, size: file.size }, parseName(file.name), r)); }
      catch (e) { toast(`${file.name} 읽기 실패: ${e.message}`, true); }
    }
    st.files.sort(sortFiles); st.busy = false;
    const hands = [...new Set(st.files.map(f => f.hand).filter(Boolean))];
    if (hands.length === 1 && !st.hand) st.hand = hands[0];
    if (!st.proj) autoProj();
    renderProj(); paint();
  }
  function paint() {
    if (!view() || !view().dataset.built) return;
    document.querySelectorAll('#vbInfo [data-vb]').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('on', st[g.dataset.vb] === b.dataset.v)));
    const fs = st.files; const b = best(fs);
    const hands = [...new Set(fs.map(f => f.hand).filter(Boolean))];
    $('#vbMeta').textContent = st.busy ? '계산 중…' : fs.length ? `${fs.length}개 파일${KINDS.filter(([k]) => fs.some(f => f.kind === k)).map(([k, l]) => ` · ${l} ${fs.filter(f => f.kind === k).length}`).join('')}${fs.some(f => !f.kind) ? ` · 구분 불가 ${fs.filter(f => !f.kind).length}` : ''}` : '';
    const card = (k) => { const f = b[k]; return `<div class="fs ${f ? 'key' : ''}"><span>${KLBL[k]} 최대 MIN-MAX</span><b>${f ? f4(f.pp) : '<span class="muted">-</span>'}</b>${f ? `<small>${esc(fileLabel(f))} · ${esc(f.name)}</small>` : ''}</div>`; };
    const warn = [];
    if (hands.length > 1) warn.push('X1·X2 파일이 섞여 있습니다 — 한 핸드씩 올려 주세요');
    if (st.hand && hands.length === 1 && hands[0] !== st.hand) warn.push(`파일명은 ${hands[0]}인데 핸드가 ${st.hand}로 선택되어 있습니다`);
    if (fs.some(f => !f.kind)) warn.push('파일명에 LONG/SHORT/LEFT/RIGHT가 없는 파일은 업로드에서 제외됩니다');
    if (fs.some(f => f.n === 0)) warn.push('값을 읽지 못한 파일이 있습니다');
    $('#vbSum').innerHTML = fs.length ? `<div class="vib-cards">${KINDS.filter(([k]) => fs.some(f => f.kind === k)).map(([k]) => card(k)).join('')}</div>${warn.map(w => `<div class="fat-warn">${esc(w)}</div>`).join('')}` : '<div class="fat-none">진동 CSV 파일을 선택하면 파일별 MIN-MAX와 최대값이 표시됩니다</div>';
    $('#vbTbl').innerHTML = fs.length ? `<thead><tr><th>구분</th><th>번호</th><th>파일</th><th>값 개수</th><th>제외</th><th>MIN</th><th>MAX</th><th>MIN-MAX</th><th></th></tr></thead><tbody>${fs.map((f, i) => `<tr class="${b[f.kind] === f ? 'top' : ''}"><td>${KLBL[f.kind] || '<span class="muted">?</span>'}</td><td>${esc(f.no || '-')}</td><td class="fn" title="${esc(f.name)}">${esc(f.name)}</td><td>${f.n.toLocaleString()}</td><td>${f.excl ? `<span class="ex">${f.excl}</span>` : '0'}</td><td>${f4(f.min)}</td><td>${f4(f.max)}</td><td><b>${f4(f.pp)}</b>${b[f.kind] === f ? ' <em class="mx-tag">최대</em>' : ''}</td><td><button type="button" class="ib" data-rm="${i}" title="목록에서 빼기" aria-label="목록에서 빼기">×</button></td></tr>`).join('')}</tbody>` : '';
    const up = $('#vbUpload'); const ready = KINDS.some(([k]) => b[k]) && hands.length <= 1;
    up.disabled = !ready;
    up.textContent = st.track ? `측정값 업로드 (${st.track === 'mfg' ? '제조' : '품질'})` : '측정값 업로드 (구분 선택)';
    up.title = '진동 공정의 선택한 핸드(X1/X2)에 파일 구분(LONG·SHORT / LEFT·RIGHT)별 최대값과 파일 번호를 저장 — 업로드할 때마다 비밀번호 입력';
  }
  async function upload() {
    const miss = [];
    if (!st.track) miss.push(['track', '구분']); if (!st.proj) miss.push(['proj', '프로젝트']); if (!st.hand) miss.push(['hand', '핸드']);
    document.querySelectorAll('#vbInfo .miss').forEach(x => x.classList.remove('miss'));
    if (miss.length) { miss.forEach(([k]) => { const el = k === 'proj' ? $('#vbProj') : $(`#vbInfo [data-vb="${k}"]`); if (el) el.classList.add('miss'); }); toast('입력해 주세요: ' + miss.map(x => x[1]).join(', '), true); return; }
    if (!root.VibTab.upload) { toast('업로드 기능을 불러오지 못했습니다', true); return; }
    const b = best(st.files); const one = (f) => (f ? { v: f4(f.pp), f: fileLabel(f) } : { v: '', f: '' });
    const u = { track: st.track, proj: st.proj, hand: st.hand }; KINDS.forEach(([k]) => { u[k] = one(b[k]); });
    await root.VibTab.upload(u);
  }
  root.VibTab = { setProjects(l) { PROJECTS = l || { qa: [], mfg: [] }; renderProj(); }, show() { build(); }, upload: null };
  root.VibCore = { parseName, calcText, best, f4, fileLabel, ABN_LIMIT, KINDS };
})(typeof window !== 'undefined' ? window : globalThis);
