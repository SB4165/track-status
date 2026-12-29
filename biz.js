/* 비즈타워 — 성남 프로젝트 장비별 이슈 · 조치현황 (backend: Biz.gs, ws=biz) */
(() => {
  'use strict';
  const CFG = window.TRACK_CONFIG || {};
  const QS = new URLSearchParams(location.search);
  const DEMO = QS.get('demo') === '1' || !String(CFG.API_URL || '').trim();
  const API = String(CFG.API_URL || '').trim();
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } } };
  const SS = { get(k) { try { return sessionStorage.getItem(k); } catch (_) { return SS.m[k] || null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { SS.m[k] = v; } }, del(k) { try { sessionStorage.removeItem(k); } catch (_) { delete SS.m[k]; } }, m: {} };
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  const H2I_URL = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js';
  const TABS = [['all', '통합'], ['1', '1공장'], ['2', '2공장'], ['3', '3공장'], ['in', '수입검사'], ['pm', '프로젝트 관리']];
  const TABN = { '1': '1공장', '2': '2공장', '3': '3공장', in: '수입검사' };
  const SRCN = { io: '수입/공정', qa: '품질검수(제조)', manual: '수기 입력' };
  const ST = { delay: ['지연', 'st-delay'], todo: ['미조치', 'st-todo'], doing: ['조치중', 'st-doing'], hold: ['보류', 'st-hold'], done: ['완료', 'st-done'] };
  const KEYN = 'track.key';

  const S = {
    data: null, tab: TABS.some(t => t[0] === LS.get('biz.tab')) ? LS.get('biz.tab') : 'all',
    group: ['day', 'week', 'month', 'project'].includes(LS.get('biz.group')) ? LS.get('biz.group') : 'week',
    incDone: false, incShip: false, q: '', chip: 'all', pmAll: false, openIssue: null, openProject: null, busy: 0,
  };

  // ===================== API =====================
  async function apiGet(params) {
    if (DEMO) return Demo.get(params);
    const r = await fetch(API + '?' + new URLSearchParams(Object.assign({ ws: 'biz' }, params)).toString(), { redirect: 'follow' });
    const j = await r.json(); if (!j.ok) throw new Error(j.error || '서버 오류'); return j;
  }
  async function apiPost(body) {
    body.ws = 'biz'; body.v2 = 1; body.user = LS.get('biz.user') || '';
    if (!body.key) { const k = SS.get(KEYN); if (k) body.key = k; }
    const j = DEMO ? await Demo.post(body) : await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow' })).json();
    if (!j.ok) { if (/비밀번호/.test(j.error || '')) SS.del(KEYN); throw new Error(j.error || '저장 실패'); }
    return j;
  }
  async function needKey() {
    if (!S.data || !S.data.keyRequired || SS.get(KEYN)) return true;
    return askKey();
  }
  function askKey() {
    return new Promise(res => {
      open2('비밀번호 확인', `<p class="bz-hint">저장·수정에는 품질 비밀번호가 필요합니다 (창을 닫을 때까지 유지).</p>
        <label class="bz-f"><span>비밀번호</span><input type="password" id="kIn" autocomplete="current-password"></label>
        <div class="bz-row end"><button class="btn" data-x>취소</button><button class="btn primary" id="kOk">확인</button></div>`, () => res(false));
      const go = async () => {
        const v = $('#kIn').value; if (!v) return;
        $('#kOk').disabled = true;
        try { await apiPost({ action: 'checkKey', key: v }); SS.set(KEYN, v); close2(true); res(true); } catch (e) { toast(e.message, true); $('#kOk').disabled = false; }
      };
      $('#kOk').onclick = go; $('#kIn').onkeydown = e => { if (e.key === 'Enter') go(); };
      setTimeout(() => { const k = $('#kIn'); if (k) k.focus(); }, 30);
    });
  }
  // ---------- saves: drawn now, sent in order in the background (queue.js: batched, retried, kept after a reload) ----------
  const cid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ACTN = { assign: '프로젝트 배치', unassign: '배치 해제', moveSlot: '칸 이동', addSlot: '칸 추가', delSlot: '칸 삭제', setShip: '출하 표시', saveIssue: '이슈 저장', deleteIssue: '이슈 삭제', addAction: '조치 기록 추가', deleteAction: '조치 기록 삭제', addUser: '사용자 추가', removeUser: '사용자 삭제' };
  let applied = 0; // +1 for every confirmed save: a read that started before it is older than the screen and is ignored
  const SQ = window.SaveQueue({
    prefix: DEMO ? 'biz.pq.demo.' : 'biz.pq.',
    hasKey: () => !S.data || !S.data.keyRequired || !!SS.get(KEYN), askKey: () => askKey(), dropKey: () => SS.del(KEYN),
    label: (b) => { const i = S.data && S.data.issues.find(x => x.id === (b.issueId || b.id || (b.issue || {}).id)); return [ACTN[b.action] || b.action, b.name || (b.issue && b.issue.project) || (i ? i.project : '') || (/^(add|del)Slot$/.test(b.action) ? `${TABN[b.plant]} ${slotLb(b.plant, b.slot)}` : '')].filter(Boolean).join(' · '); },
    text: (b) => (b.action === 'saveIssue' ? [b.issue.content, b.issue.owner && '담당자: ' + b.issue.owner, b.issue.due && '예정일: ' + b.issue.due, b.issue.status && '상태: ' + b.issue.status].filter(Boolean).join('\n') : b.action === 'addAction' ? [b.text, b.status && '상태: ' + b.status, (b.photos || []).length && '사진 ' + b.photos.length + '장'].filter(Boolean).join('\n') : ''),
    onChange: () => showQueue(),
    async send(ops) {
      const list = ops.map(op => Object.assign({}, op.body, { opId: op.opId, key: SS.get(KEYN) || undefined }));
      if (DEMO) return Demo.batch(list);
      const j = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ws: 'biz', action: 'batch', ops: list }), redirect: 'follow' })).json();
      if (!j.ok) throw new Error(j.error || '서버 오류');
      return j;
    },
    onReply(j, done, bad) {
      applied++;
      if (done.some(op => op.result && op.result.syncSoon)) { S.syncSoon = true; clearTimeout(S.syncT); S.syncT = setTimeout(() => { S.syncSoon = false; load(false); }, 60000); }
      if (bad.length) load(false); // back to the server value; the entered text stays in the failed list
    },
    onIdle() { clearTimeout(S.reloadT); S.reloadT = setTimeout(() => { if (!SQ.count()) load(false); }, 1200); },
  });
  try { // saves left by the previous version (v78~v81)
    JSON.parse(LS.get('biz.pending') || '[]').forEach(o => { if (o && o.body && o.body.action) SQ.add(o.body); }); localStorage.removeItem('biz.pending');
  } catch (_) { /* ignore */ }
  function showQueue() {
    const el = $('#bzQueue'); if (!el) return; const st = SQ && SQ.status();
    el.hidden = !st && !S.syncSoon; el.className = 'vi bz-q' + (st ? ' sq-' + st.cls : '');
    el.innerHTML = st ? (st.cls === 'run' ? '<span class="spin" aria-hidden="true"></span>' : '') + esc(st.text) : S.syncSoon ? '<span class="spin" aria-hidden="true"></span>이슈 연동 중…' : '';
    setSync();
  }
  async function mutate(body, okMsg) {
    if (!(await needKey())) return null;
    if (body.action === 'sync') { // needs the server's full answer
      S.busy++; setSync();
      try { const j = await apiPost(body); applied++; setData(j); if (okMsg) toast(okMsg); return j; } catch (e) { toast(e.message, true); return null; } finally { S.busy--; setSync(); }
    }
    try { prepare(body); } catch (e) { toast(e.message, true); return null; }
    body.user = getUser();
    applyLocal(body, S.data);
    SQ.add(body);
    if (okMsg) toast(okMsg);
    render();
    return { ok: true, local: true };
  }
  // fill in what the server would decide, so screen and server agree (ids, free slot)
  function prepare(b) {
    const d = S.data;
    if (b.action === 'assign') {
      if (!b.cid) b.cid = cid('BP');
      const n = d.slots[b.plant], rz = b.zone === 'robot', free = rz ? robotSlots(b.plant) : equipSlots(b.plant);
      if (n && !b.slot) { const used = {}; d.projects.forEach(p => { if (p.plant === b.plant && p.slot && p.name !== b.name) used[p.slot] = 1; }); b.slot = free.find(i => !used[i]) || 0; }
      if (n && !b.slot) throw new Error(TABN[b.plant] + (rz ? ' 로봇 배치존' : '') + '에 빈 칸이 없습니다.');
      const r = Backlog.find(b.name) || d.refs.find(x => x.name === b.name); if (r) { b.type = r.type; b.ship = r.ship; }
      const oc = n && d.projects.find(p => p.plant === b.plant && p.slot === b.slot && p.name !== b.name); b.force = true; b.occ = oc ? oc.id : '';
    }
    if (b.action === 'saveIssue' && !b.issue.id) { b.issue.cid = cid('BI'); b.acid = cid('BA'); }
    if (b.action === 'addAction') b.cid = cid('BA');
  }
  const nowStr = () => { const d = new Date(); return ymd(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  function applyLocal(b, d) {
    if (!d) return;
    const today = d.today, me = LS.get('biz.user') || '';
    const ref = n => d.refs.find(r => r.name === n) || {};
    const P = d.projects, I = d.issues, A = d.actions;
    const iss = id => I.find(x => x.id === id);
    const stTxt = (i, st) => { const prev = i.status; i.status = st; if (st === '완료' && !i.doneAt) i.doneAt = today; if (st !== '완료' && prev === '완료') i.doneAt = ''; return '상태 변경: ' + prev + ' → ' + st; };
    switch (b.action) {
      case 'assign': {
        const n = d.slots[b.plant];
        if (n) P.forEach(p => { if (p.plant === b.plant && p.slot === b.slot && p.name !== b.name) { p.plant = ''; p.slot = null; } });
        let p = P.find(x => x.name === b.name);
        if (!p) { const r = ref(b.name), sd = r.ship || b.ship || ''; p = { id: b.cid, name: b.name, type: r.type || b.type || '', ship: sd, shipMode: sd && sd < today ? 'active' : '' }; P.push(p); }
        p.plant = b.plant; p.slot = n ? b.slot : null;
        d.projects = P.filter(x => x.plant); break;
      }
      case 'unassign': d.projects = P.filter(x => x.id !== b.id); break;
      case 'moveSlot': { const p = P.find(x => x.id === b.id); if (!p) break; const o = P.find(x => x !== p && x.plant === p.plant && x.slot === b.slot); if (o) o.slot = p.slot; p.slot = b.slot; break; }
      case 'addSlot': d.extras = Object.assign({}, d.extras, { [b.plant]: Math.max((d.extras || {})[b.plant] || 0, b.slot - EX) }); break;
      case 'delSlot': if (((d.extras || {})[b.plant] || 0) >= b.slot - EX) d.extras = Object.assign({}, d.extras, { [b.plant]: b.slot - EX - 1 }); break;
      case 'setShip': { const p = P.find(x => x.id === b.id); if (p) p.shipMode = b.mode; break; }
      case 'saveIssue': {
        const f = b.issue;
        if (f.id) {
          const i = iss(f.id); if (!i) break;
          ['date', 'project', 'type', 'content', 'cause', 'blame', 'owner', 'due', 'doneAt'].forEach(k => { if (f[k] !== undefined) i[k] = f[k]; });
          if (f.status && f.status !== i.status) A.push({ id: 'L' + (b.at || '') + f.id, issueId: i.id, at: nowStr(), by: me, text: stTxt(i, f.status), status: f.status, photos: 0 });
        } else {
          if (iss(f.cid)) break;
          const np = (b.photos || []).length;
          I.push({ id: f.cid, src: 'manual', srcNo: '', tab: f.tab, date: f.date || today, project: f.project, type: f.type || '', content: f.content, cause: f.cause || '', blame: f.blame || '', owner: f.owner || '', srcAction: '', due: f.due || '', doneAt: '', status: '미조치', photos: np });
          A.push({ id: b.acid, issueId: f.cid, at: nowStr(), by: me, text: '이슈 등록 (' + TABN[f.tab] + ')', status: '미조치', photos: np });
        }
        break;
      }
      case 'deleteIssue': d.issues = I.filter(x => x.id !== b.id); d.actions = A.filter(a => a.issueId !== b.id); break;
      case 'addAction': {
        const i = iss(b.issueId); if (!i || A.some(a => a.id === b.cid)) break; const np = (b.photos || []).length;
        let text = b.text || ''; if (b.status && b.status !== i.status) text = (text ? text + '\n' : '') + stTxt(i, b.status);
        i.photos = (Number(i.photos) || 0) + np;
        A.push({ id: b.cid, issueId: i.id, at: nowStr(), by: me, text, status: b.status || '', photos: np });
        break;
      }
      case 'deleteAction': d.actions = A.filter(a => a.id !== b.id); break;
      case 'addUser': if (!d.users.includes(b.name)) d.users.push(b.name); break;
      case 'removeUser': d.users = d.users.filter(u => u !== b.name); break;
    }
    const op = openOf(d); d.projects.forEach(p => { p.autoShip = !!(p.ship && p.ship < today); p.shipped = p.shipMode === 'ship' || (p.shipMode !== 'active' && p.autoShip && !op[p.name]); });
  }
  // projects with an open issue: they stay on the board after the ship date (same rule as Biz.gs bizBoot_)
  const openOf = d => { const m = {}; d.issues.forEach(i => { if (i.status !== '완료') m[i.project] = 1; }); return m; };
  // while something is being typed the page behind is updated later (when the field is left), so a background reload never clears it
  const typing = () => { const e = document.activeElement; return !!e && e !== document.body && /^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) && !/^(checkbox|radio|file|button)$/.test(e.type) && !!e.closest('#bzView, #overlay, #fpop'); };
  function setData(j) {
    S.data = j; SQ.live().forEach(o => { try { applyLocal(o.body, S.data); } catch (_) { /* gone on the server */ } });
    Object.keys(thumbCache).forEach(k => delete thumbCache[k]);
    S.loadedAt = new Date();
    if (typing()) { S.stale = true; renderTabs(); setSync(); } else render();
  }
  document.addEventListener('focusout', () => setTimeout(() => { if (S.stale && !typing()) render(); }, 150));

  // ===================== data helpers =====================
  const D = () => S.data || { projects: [], issues: [], actions: [], refs: [], lists: { causes: [], blames: {} }, users: [], slots: { 1: 15, 2: 6, 3: 15 }, robots: { 1: 5 }, today: ymd(new Date()) };
  // 로봇 배치존 (1공장): numbered after the equipment slots, 16-20 = 로봇 1-5
  const robotN = t => (D().robots || {})[t] || 0;
  // added slots (칸 추가): stored as 101, 102 … so the base and robot numbers never move; shown right after the base slots (1공장 101 = 16번)
  const EX = 100, EX_MAX = 15;
  const exN = t => Math.max((D().extras || {})[t] || 0, ...D().projects.map(p => (p.plant === t && p.slot > EX ? p.slot - EX : 0)));
  const seq = (from, n) => Array.from({ length: n }, (_, i) => from + i);
  const equipSlots = t => seq(1, D().slots[t] || 0).concat(seq(EX + 1, exN(t)));
  const robotSlots = t => seq((D().slots[t] || 0) + 1, robotN(t));
  const isRobot = (t, s) => s > (D().slots[t] || 0) && s <= EX;
  const slotNo = (t, s) => (isRobot(t, s) ? 'R' + (s - D().slots[t]) : s > EX ? D().slots[t] + s - EX : s);
  const slotLb = (t, s) => (isRobot(t, s) ? '로봇 ' + (s - (D().slots[t] || 0)) : slotNo(t, s)) + '번';
  const slotOrd = (t, s) => (isRobot(t, s) ? 500 + s : slotNo(t, s)); // equipment, added, robot
  const slotOpts = (t, cur) => equipSlots(t).concat(robotSlots(t)).map(s => `<option value="${s}" ${cur === s ? 'selected' : ''}>${slotLb(t, s)}</option>`).join('');
  function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  const md = (s) => (s ? s.slice(5).replace('-', '/') : '');
  const parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  function monday(s) { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
  function weekInfo(s) {
    const mo = monday(s), su = new Date(mo); su.setDate(mo.getDate() + 6);
    const first = new Date(mo.getFullYear(), mo.getMonth(), 1); const n = Math.ceil((mo.getDate() + ((first.getDay() + 6) % 7)) / 7);
    return { key: ymd(mo), label: `${mo.getMonth() + 1}월 ${n}주`, sub: `${md(ymd(mo))} – ${md(ymd(su))}` };
  }
  const partOf = r => [r.item, r.partNo].filter(x => x && x !== '-').join(' · '); // 품명 · 품번: tells issues with the same text apart
  const projByName = () => { const m = {}; D().projects.forEach(p => { m[p.name] = p; }); return m; };
  const refByName = () => { const m = {}; D().refs.forEach(r => { m[r.name] = r; }); return m; };
  // view rows: tab (current), delay, status key, shipped
  function rows() {
    const today = D().today, pm = projByName(), rm = refByName(), op = openOf(D());
    const last = {}; D().actions.forEach(a => { if (a.by !== '자동 연동' && (!last[a.issueId] || a.at > last[a.issueId].at)) last[a.issueId] = a; });
    return D().issues.map(i => {
      const p = pm[i.project]; let tab = i.tab;
      if (i.src !== 'manual' || i.tab !== 'in') tab = p && D().slots[p.plant] ? p.plant : ''; // follows the equipment: moved -> its new plant, 배치 해제 -> not shown until placed again
      const ref = rm[i.project];
      const shipped = p ? p.shipped : !!(ref && ref.ship && ref.ship < today && !op[i.project]);
      const open = i.status !== '완료';
      const delay = (i.status === '미조치' || i.status === '조치중') && i.due && i.due < today ? Math.round((parse(today) - parse(i.due)) / 864e5) : 0;
      const sk = i.status === '완료' ? 'done' : i.status === '보류' ? 'hold' : delay ? 'delay' : i.status === '조치중' ? 'doing' : 'todo';
      const la = last[i.id];
      return Object.assign({}, i, { tab, shipped, open, delay, sk, stLabel: delay ? `지연 ${delay}일` : ST[sk][0], last: la ? la.text.split('\n')[0] : '', lastAt: la ? la.at : '', type: i.type || (ref ? ref.type : '') });
    }).filter(r => r.tab);
  }
  function visible(list) {
    const q = S.q.trim().toUpperCase();
    return list.filter(r => (S.incDone || r.open) && (S.incShip || !r.shipped) && (!q || [r.project, r.type, r.content, r.item, r.partNo, r.owner, r.cause, r.blame, r.last].join(' ').toUpperCase().includes(q)));
  }
  function stats(list) {
    const wk = weekInfo(D().today).key, o = { open: 0, delay: 0, todo: 0, doing: 0, hold: 0, wNew: 0, wDone: 0 };
    list.filter(r => !r.shipped).forEach(r => {
      if (r.open) { o.open++; o[r.sk]++; }
      if (r.date && weekInfo(r.date).key === wk) o.wNew++;
      if (!r.open && r.doneAt && weekInfo(r.doneAt).key === wk) o.wDone++;
    });
    return o;
  }

  // ===================== chrome =====================
  function renderWs() {
    const W = { track: '트랙(Track)', dev: '개발', biz: '비즈타워' };
    $('#wsSw').innerHTML = `<button type="button" class="ws-cur" aria-haspopup="listbox" aria-expanded="false" title="사이트 전환">비즈타워<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="ws-menu" role="listbox" aria-label="사이트 선택" hidden>${Object.keys(W).map(k => `<button type="button" role="option" class="ws-o ${k === 'biz' ? 'on' : ''}" data-ws="${k}"><span class="ck">${k === 'biz' ? '✓' : ''}</span>${W[k]}</button>`).join('')}</div>`;
    $('#wsSw').addEventListener('click', e => {
      const m = $('#wsSw .ws-menu');
      if (e.target.closest('.ws-cur')) { const r = e.target.closest('.ws-cur').getBoundingClientRect(); m.style.left = Math.max(8, r.left) + 'px'; m.style.top = (r.bottom + 6) + 'px'; m.hidden = !m.hidden; return; }
      const b = e.target.closest('[data-ws]'); if (!b) return; m.hidden = true;
      if (b.dataset.ws === 'biz') return;
      LS.set('track.ws', b.dataset.ws); location.href = 'index.html' + (b.dataset.ws === 'dev' ? '?ws=dev' : '');
    });
    document.addEventListener('click', e => { if (!e.target.closest('#wsSw')) { const m = $('#wsSw .ws-menu'); if (m) m.hidden = true; } });
  }
  function renderTabs() {
    // badge = number of projects (equipment) with open issues, not the number of issues
    const all = rows(), c = {}; ['1', '2', '3', 'in'].forEach(t => { c[t] = new Set(all.filter(r => r.tab === t && r.open && !r.shipped).map(r => r.project)).size; });
    $('#bzTabs').innerHTML = TABS.map(([k, l]) => `<button class="tab ${S.tab === k ? 'on' : ''}" role="tab" aria-selected="${S.tab === k}" data-tab="${k}">${l}${c[k] ? ` <span class="badge bz-b" title="미결 이슈가 있는 프로젝트 ${c[k]}개">${c[k]}</span>` : ''}</button>`).join('');
  }
  $('#bzTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tab = b.dataset.tab; LS.set('biz.tab', S.tab); S.chip = 'all'; render(); window.scrollTo(0, 0); });
  function setSync() {
    const d = S.data; const el = $('#lastSync');
    const t = S.loadedAt; const hm = t ? (t.getHours() < 12 ? '오전 ' : '오후 ') + String(((t.getHours() + 11) % 12) + 1).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '';
    el.textContent = S.busy ? '저장 중…' : d ? (DEMO ? '데모 · ' : '') + '최종 동기화 ' + hm : '불러오는 중…';
    el.title = d ? '이슈 연동(부적합 관리대장): ' + (d.syncedAt || '-') + ' · 매 정각 자동' : '';
  }
  // 작성자: asked once per device, so every change has a name in the history
  let asked = false;
  function getUser() {
    let u = LS.get('biz.user') || '';
    if (!u && !asked) { asked = true; u = (prompt('작성자 이름을 입력하세요 (이 기기에 저장됩니다)', LS.get('track.user') || '') || '').trim().slice(0, 30); if (u) { LS.set('biz.user', u); renderUser(); } }
    return u;
  }
  function renderUser() { $('#userName').textContent = LS.get('biz.user') || '이름 설정'; }
  // 사용자: 비즈타워 전용 목록 (트랙·개발과 별개) — 선택은 이 기기에 저장, 추가·삭제는 모든 PC 공유
  function openUsers() {
    const cur = LS.get('biz.user') || '';
    open2('사용자 (비즈타워)', `<p class="bz-hint">선택한 이름이 이 PC의 작성자로 조치 기록·수정에 남습니다. 목록은 비즈타워 전용이며 모든 PC에서 공유됩니다.</p>
      <div class="bz-ulist">${D().users.map(u => `<div class="bz-u ${u === cur ? 'on' : ''}"><button class="pick" data-u="${esc(u)}">${u === cur ? '✓ ' : ''}${esc(u)}</button><button class="ib" data-rmu="${esc(u)}" aria-label="${esc(u)} 삭제" title="목록에서 삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>`).join('') || '<span class="bz-hint">등록된 사용자가 없습니다. 아래에서 추가하세요.</span>'}</div>
      <div class="bz-row"><input id="uIn" class="bz-in" placeholder="새 사용자 이름" maxlength="30"><button class="btn" id="uAdd">추가</button></div>
      <div class="bz-row end"><button class="btn" data-x>닫기</button></div>`);
    $('#m2Body').onclick = async e => {
      const pk = e.target.closest('[data-u]'); if (pk) { LS.set('biz.user', pk.dataset.u); renderUser(); close2(true); toast(pk.dataset.u + ' 님으로 선택했습니다'); return; }
      const rm = e.target.closest('[data-rmu]'); if (rm) { const n = rm.dataset.rmu; if (!(await confirmBox(`'${n}'을(를) 사용자 목록에서 삭제할까요?`))) { openUsers(); return; } await mutate({ action: 'removeUser', name: n }); if (LS.get('biz.user') === n) { LS.set('biz.user', ''); renderUser(); } openUsers(); }
    };
    const add = async () => { const v = $('#uIn').value.trim(); if (!v) return; const ok = await mutate({ action: 'addUser', name: v }); if (ok) { if (!LS.get('biz.user')) { LS.set('biz.user', v); renderUser(); } openUsers(); } };
    $('#uAdd').onclick = add; $('#uIn').onkeydown = e => { if (e.key === 'Enter') add(); };
  }
  $('#userBtn').addEventListener('click', openUsers);
  $('#logoutBtn').addEventListener('click', async () => {
    if (!(await confirmBox('로그아웃할까요?\n이 브라우저의 작성자 선택과 입력한 비밀번호(품질·관리자)를 모두 지웁니다.'))) return;
    LS.set('biz.user', ''); SS.del(KEYN); SS.del('track.admin'); renderUser(); toast('로그아웃했습니다');
  });
  // 관리자: 트랙과 같은 관리자 메뉴 (ADMIN_KEY) — 비밀번호 변경 (품질 비밀번호는 트랙·개발·비즈타워 공통)
  async function adminPost(body) {
    if (DEMO) return { ok: true, status: { qa: true, mfg: true, admin: true } };
    const j = await (await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ user: LS.get('biz.user') || '' }, body)), redirect: 'follow' })).json();
    if (!j.ok) throw new Error(j.error || '실패'); return j;
  }
  async function openAdmin() {
    const k = SS.get('track.admin');
    if (!k) {
      open2('관리자 로그인', `<p class="bz-hint">관리자 비밀번호(ADMIN_KEY)를 입력하세요. 탭을 닫으면 해제됩니다.</p><label class="bz-f"><span>관리자 비밀번호</span><input type="password" id="aKey" autocomplete="current-password"></label><div class="bz-row end"><button class="btn" data-x>취소</button><button class="btn primary" id="aOk">확인</button></div>`);
      const go = async () => { const v = $('#aKey').value; if (!v) return; $('#aOk').disabled = true; try { await adminPost({ action: 'adminCheck', adminKey: v }); SS.set('track.admin', v); close2(true); openAdmin(); } catch (e) { toast(e.message, true); const b = $('#aOk'); if (b) b.disabled = false; } };
      $('#aOk').onclick = go; $('#aKey').onkeydown = e => { if (e.key === 'Enter') go(); }; setTimeout(() => { const k = $('#aKey'); if (k) k.focus(); }, 30); return;
    }
    let st = {}; try { st = (await adminPost({ action: 'adminCheck', adminKey: k })).status || {}; } catch (e) { SS.del('track.admin'); toast(e.message, true); return; }
    const T = [['qa', '품질 · 비즈타워 · 프로젝트 관리 (트랙·개발 공통)'], ['mfg', '제조 (트랙)'], ['admin', '관리자']];
    open2('관리자 메뉴', `<div class="bz-f"><span>바꿀 비밀번호</span>${T.map(([v, l], i) => `<label class="ck"><input type="radio" name="aT" value="${v}" ${i ? '' : 'checked'}> ${l} <small class="mute">(${st[v] ? '설정됨' : '미설정'})</small></label>`).join('')}</div>
      <label class="bz-f"><span>새 비밀번호 (4~64자)</span><input type="password" id="aN1" autocomplete="new-password"></label><label class="bz-f"><span>새 비밀번호 확인</span><input type="password" id="aN2" autocomplete="new-password"></label>
      <div class="bz-row end"><button class="btn" id="aOut">관리자 로그아웃</button><span class="grow"></span><button class="btn" data-x>닫기</button><button class="btn primary" id="aSet">변경</button></div>`);
    $('#aOut').onclick = () => { SS.del('track.admin'); close2(true); toast('관리자 로그아웃'); };
    $('#aSet').onclick = async () => {
      const t = ($('#m2Body input[name=aT]:checked') || {}).value, v1 = $('#aN1').value, v2 = $('#aN2').value;
      if (v1.length < 4 || v1.length > 64) { toast('새 비밀번호는 4~64자로 입력하세요', true); return; }
      if (v1 !== v2) { toast('두 비밀번호가 다릅니다', true); return; }
      if (!(await confirmBox('비밀번호를 변경할까요?'))) { openAdmin(); return; }
      try { await adminPost({ action: 'adminSetKey', adminKey: k, target: t, newKey: v1 }); if (t === 'qa') SS.del(KEYN); if (t === 'admin') SS.del('track.admin'); toast('비밀번호를 변경했습니다'); } catch (e) { toast(e.message, true); }
    };
  }
  $('#adminBtn').addEventListener('click', openAdmin);
  $('#refreshBtn').addEventListener('click', () => load(true));

  // ===================== render =====================
  function render() {
    if (S.drag) { S.stale = true; return; } // a redraw would cancel the drag: done when the card is dropped
    S.stale = false;
    renderTabs(); setSync();
    const w0 = $('#bzView .dt-wrap'), pos = w0 && S.drawn === S.tab ? [w0.scrollTop, w0.scrollLeft] : null; S.drawn = S.tab; // same tab drawn again: the table keeps its place
    const v = $('#bzView');
    if (!S.data) { v.innerHTML = '<div class="bz-empty">불러오는 중…</div>'; return; }
    if (S.tab !== 'in') v.dataset.tab = '';
    if (S.tab === 'all') renderAll(v);
    else if (S.tab === '1' || S.tab === '2' || S.tab === '3') renderPlant(v, S.tab);
    else if (S.tab === 'in') renderManual(v, S.tab);
    else renderPm(v);
    const w1 = pos && $('#bzView .dt-wrap'); if (w1) Object.assign(w1, { scrollTop: pos[0], scrollLeft: pos[1] });
    if (S.openIssue && !$('#overlay').hidden) { const r = rows().find(x => x.id === S.openIssue); if (r) openIssue(r.id, true); }
  }
  const bar = (o) => { const t = o.open || 1; return `<div class="bz-bar" aria-hidden="true">${['delay', 'todo', 'doing', 'hold'].map(k => o[k] ? `<i class="${ST[k][1]}" style="width:${(o[k] / t * 100).toFixed(1)}%"></i>` : '').join('')}</div>`; };
  const legend = () => `<div class="bz-legend">${['delay', 'todo', 'doing', 'hold'].map(k => `<span><i class="${ST[k][1]}"></i>${ST[k][0]}</span>`).join('')}</div>`;
  function kpiCard(t, list) {
    const o = stats(list); const pl = D().projects.filter(p => p.plant === t && p.slot && (S.incShip || !p.shipped));
    const nr = robotN(t), pr = pl.filter(p => isRobot(t, p.slot)).length;
    const sub = D().slots[t] ? `배치 ${pl.length - pr} / ${equipSlots(t).length}칸${nr ? ` · 로봇 ${pr} / ${nr}` : ''}` : '수기 입력';
    return `<button class="bz-kpi" data-go="${t}"><div class="hd"><b>${TABN[t]}</b><span>${sub}</span></div>
      <div class="nums"><div><small>미결</small><strong>${o.open}</strong></div><div><small>지연</small><strong class="${o.delay ? 'red' : 'mute'}">${o.delay}</strong></div>
      <div class="wk">이번 주 신규 <b>${o.wNew}</b><br>이번 주 완료 <b class="grn">${o.wDone}</b></div></div>${bar(o)}</button>`;
  }
  function toolbar() {
    return `<div class="bz-tools"><div class="seg" role="group" aria-label="묶음">${[['day', '일'], ['week', '주'], ['month', '월'], ['project', '프로젝트별']].map(([k, l]) => `<button class="${S.group === k ? 'on' : ''}" data-group="${k}">${l}</button>`).join('')}</div>
      <label class="ck"><input type="checkbox" data-opt="incDone" ${S.incDone ? 'checked' : ''}> 완료 포함</label>
      <label class="ck"><input type="checkbox" data-opt="incShip" ${S.incShip ? 'checked' : ''}> 출하 장비 포함</label>
      <div class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" id="bzQ" placeholder="프로젝트·내용·품번·담당자 검색" value="${esc(S.q)}"></div></div>`;
  }
  // onQ: redraws the list only, so the search box (and a Hangul syllable being typed in it) is left alone
  function bindToolbar(v, rerender, onQ) {
    v.querySelectorAll('[data-group]').forEach(b => b.onclick = () => { S.group = b.dataset.group; LS.set('biz.group', S.group); rerender(); });
    v.querySelectorAll('[data-opt]').forEach(c => c.onchange = () => { S[c.dataset.opt] = c.checked; rerender(); });
    const q = $('#bzQ', v); if (q) q.oninput = () => { S.q = q.value; clearTimeout(q._t); q._t = setTimeout(onQ, 250); };
  }
  function renderAll(v) {
    const all = rows();
    const live = all.filter(r => r.open && !r.shipped);
    const byP = {}; live.forEach(r => { const k = r.project; (byP[k] = byP[k] || { n: 0, d: 0, type: r.type, tab: r.tab }); byP[k].n++; if (r.delay) byP[k].d++; });
    const top = Object.keys(byP).sort((a, b) => byP[b].n - byP[a].n || byP[b].d - byP[a].d).slice(0, 5);
    const byC = {}; live.forEach(r => { const k = r.cause || '(미입력)'; byC[k] = (byC[k] || 0) + 1; });
    const cs = Object.keys(byC).sort((a, b) => byC[b] - byC[a]).slice(0, 6);
    const mx = (o, ks) => Math.max(1, ...ks.map(k => (o[k].n !== undefined ? o[k].n : o[k])));
    const tm = mx(byP, top), cm = mx(byC, cs);
    v.innerHTML = `<section class="bz-kpis">${['1', '2', '3', 'in'].map(t => kpiCard(t, all.filter(r => r.tab === t))).join('')}</section>${legend()}
      <section class="bz-two">
        <div class="bz-panel"><h3>미결 많은 프로젝트 TOP 5</h3>${top.length ? `<div class="bz-rank">${top.map(k => `<button class="nm" data-proj="${esc(k)}"><b>${esc(k)}</b><small>${esc(byP[k].type)} · ${TABN[byP[k].tab]}</small></button><div class="tr"><i class="st-todo" style="width:${byP[k].n / tm * 100}%"></i></div><div class="vl"><b>${byP[k].n}</b>${byP[k].d ? ` <span class="red">(지연 ${byP[k].d})</span>` : ''}</div>`).join('')}</div>` : '<div class="bz-empty sm">미결 이슈가 없습니다</div>'}</div>
        <div class="bz-panel"><h3>원인(불량 대분류)별 미결</h3>${cs.length ? `<div class="bz-rank c">${cs.map(k => `<div class="nm">${esc(k)}</div><div class="tr"><i class="st-doing" style="width:${byC[k] / cm * 100}%"></i></div><div class="vl"><b>${byC[k]}</b></div>`).join('')}</div>` : '<div class="bz-empty sm">미결 이슈가 없습니다</div>'}</div>
      </section>
      <section class="bz-sec"><div class="bz-sh"><h3>전체 이슈</h3><span>미결 ${live.length}건</span></div>${toolbar()}<div id="gAll"></div></section>`;
    v.insertAdjacentHTML('afterbegin', `<div class="bz-vh">${capBtnHTML('all')}</div>`);
    v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { S.tab = b.dataset.go; LS.set('biz.tab', S.tab); render(); window.scrollTo(0, 0); });
    v.querySelectorAll('[data-proj]').forEach(b => b.onclick = () => { const p = projByName()[b.dataset.proj]; if (p) openProject(p.id); });
    bindToolbar(v, () => renderAll($('#bzView')), () => { if ($('#gAll')) issueGrid($('#gAll'), visible(rows()), 'all', true); });
    issueGrid($('#gAll'), visible(all), 'all', true);
  }
  function plantModel(t) {
    const all = rows().filter(r => r.tab === t), o = stats(all), eq = equipSlots(t), rs = robotSlots(t), n = eq.length;
    const ps = D().projects.filter(p => p.plant === t && p.slot && (S.incShip || !p.shipped));
    const by = {}; ps.forEach(p => { by[p.slot] = p; });
    const info = (p) => { const rs = all.filter(r => r.project === p.name); const op = rs.filter(r => r.open); return { rs, op, d: op.filter(r => r.delay).length }; };
    const nr = robotN(t), pr = ps.filter(p => isRobot(t, p.slot)).length;
    const cnt = { all: n + nr, delay: 0, open: 0, none: 0 };
    ps.forEach(p => { const x = info(p); if (x.d) cnt.delay++; if (x.op.length) cnt.open++; else cnt.none++; });
    return { all, o, eq, rs, n, ex: exN(t), nr, pr, ps, by, info, cnt };
  }
  const shipPast = p => p.autoShip && !p.shipped && p.shipMode !== 'active'; // past its ship date, still shown because of open issues
  function cardHTML(p, s, x, cap) {
    const c = { delay: 0, todo: 0, doing: 0, hold: 0, done: 0 }; x.rs.forEach(r => { c[r.sk]++; });
    const recent = x.op.slice().sort((a, b) => (b.delay - a.delay) || (b.date || '').localeCompare(a.date || '')).slice(0, 3);
    const tag = cap ? 'div' : 'button';
    return `<${tag} class="bz-card ${x.d ? 'warn' : ''} ${p.shipped ? 'ship' : ''}" ${cap ? '' : `data-pid="${p.id}" data-at="${s}"${FINE ? ' draggable="true"' : ''}`}>
        <div class="hd"><span class="no ${isRobot(p.plant, s) ? 'rb' : ''}">${slotNo(p.plant, s)}</span><div class="nm"><b>${esc(p.name)}</b><small>${esc(p.type)}${p.shipped ? ' · <em>출하</em>' : shipPast(p) ? `<span class="past">출하일 ${md(p.ship)} 지남</span>` : ''}</small></div>${x.op.length ? `<span class="cnt ${x.d ? 'red' : ''}" title="미결 이슈">${x.op.length}</span>` : ''}${cap ? '' : `<span class="unp" role="button" data-un="${p.id}" title="배치 해제" aria-label="배치 해제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></span>`}</div>
        <div class="cs">${['delay', 'todo', 'doing', 'hold', 'done'].filter(k => c[k]).map(k => `<span class="pill ${ST[k][1]}">${ST[k][0]} ${c[k]}</span>`).join('') || '<span class="pill st-none">이슈 0</span>'}</div>
        <div class="lines">${recent.length ? recent.map(r => `<div class="iss ${r.delay ? 'dl' : ''}"><b>${md(r.date)}</b>${esc(r.content)}${partOf(r) ? ` <span class="pt">${esc(partOf(r))}</span>` : ''}</div>`).join('') : `<div class="ok">${x.rs.length ? '미결 이슈 없음' : '등록된 이슈 없음'}</div>`}</div></${tag}>`;
  }
  function plantStats(m) {
    const o = m.o;
    return `<section class="bz-stats"><div class="stat"><div class="k">배치</div><div class="v">${m.ps.length - m.pr} <small>/ ${m.n}칸${m.ex ? ` (추가 ${m.ex})` : ''}</small>${m.nr ? ` <small class="rbn">로봇 ${m.pr} / ${m.nr}</small>` : ''}</div></div><div class="stat"><div class="k">미결 이슈 <small class="mute">(프로젝트 ${m.cnt.open})</small></div><div class="v">${o.open}</div></div>
      <div class="stat ${o.delay ? 'bad' : ''}"><div class="k">지연 <small class="mute">(프로젝트 ${m.cnt.delay})</small></div><div class="v">${o.delay}</div></div><div class="stat"><div class="k">이번 주 신규 / 완료</div><div class="v">${o.wNew} <small>/</small> <span class="grn">${o.wDone}</span></div></div></section>`;
  }
  const capBtnHTML = (t) => `<button class="btn cap-skip bz-capb" data-cap="${t}" title="이 탭을 잘림 없이 한 장의 이미지로 (클립보드 복사, 안 되면 PNG 저장)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/></svg>화면 캡처</button>`;
  function renderPlant(v, t) {
    const m = plantModel(t);
    const chips = [['all', '전체'], ['delay', '지연 있음'], ['open', '미결 있음'], ['none', '미결 없음']];
    let cards = '', robots = '';
    for (const s of m.eq.concat(m.rs)) {
      const p = m.by[s], rb = isRobot(t, s);
      const put = h => { if (rb) robots += h; else cards += h; };
      if (!p) { if (S.chip === 'all') put(`<button class="bz-card empty ${rb ? 'rb' : ''}" data-slot="${s}" data-at="${s}"><span class="no">${slotNo(t, s)}</span><span>＋ ${rb ? '로봇' : '프로젝트'} 배치</span>${s > EX ? '<small class="exl">추가한 칸</small>' : ''}</button>`); continue; }
      const x = m.info(p);
      if ((S.chip === 'delay' && !x.d) || (S.chip === 'open' && !x.op.length) || (S.chip === 'none' && x.op.length)) continue;
      put(cardHTML(p, s, x));
    }
    v.innerHTML = `${plantStats(m)}
      <div class="bz-tools"><div class="chips">${chips.map(([k, l]) => `<button class="chip ${S.chip === k ? 'on' : ''}" data-chip="${k}">${l}<b>${m.cnt[k]}</b></button>`).join('')}</div><label class="ck"><input type="checkbox" data-opt="incShip" ${S.incShip ? 'checked' : ''}> 출하 장비 포함</label><span class="bz-hint grow">출하일이 지난 장비는 미결 이슈가 없으면 자동으로 빠집니다 · 카드를 누르면 이슈 목록${FINE ? ' · 끌면 자리 이동' : ''}</span><span class="bz-exb"><button class="btn${m.ex ? '' : ' off'}" data-ex="del" title="마지막에 추가한 칸을 삭제합니다 (기본 ${D().slots[t]}칸은 유지)">－ 칸 삭제</button><button class="btn${m.ex < EX_MAX ? '' : ' off'}" data-ex="add" title="맨 뒤에 배치 칸을 1칸 추가합니다 (최대 ${EX_MAX}칸)">＋ 칸 추가</button></span>${capBtnHTML(t)}</div>
      ${legend()}<section class="bz-cards g${t}" id="bzCards">${cards || '<div class="bz-empty">조건에 맞는 장비가 없습니다</div>'}</section>${m.nr && (robots || S.chip === 'all') ? `<h3 class="bz-zone">로봇 배치존 <span>${m.pr} / ${m.nr}칸</span></h3><section class="bz-cards g${t} rbz">${robots}</section>` : ''}`;
    v.querySelectorAll('[data-chip]').forEach(b => b.onclick = () => { S.chip = b.dataset.chip; render(); });
    v.querySelectorAll('[data-opt]').forEach(c => c.onchange = () => { S[c.dataset.opt] = c.checked; render(); });
    v.querySelectorAll('[data-pid]').forEach(b => b.onclick = e => { const u = e.target.closest('[data-un]'); if (u) unplace(D().projects.find(p => p.id === u.dataset.un)); else openProject(b.dataset.pid); });
    v.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => openAssign(t, Number(b.dataset.slot)));
    v.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => (b.dataset.ex === 'add' ? addSlot(t) : delSlot(t)));
    fitCards();
  }
  // ---------- added slots: one at a time at the end; only the last added one can be deleted, and only while it is empty ----------
  async function addSlot(t) {
    if (exN(t) >= EX_MAX) { toast(`칸은 공장별로 ${EX_MAX}칸까지 추가할 수 있습니다.`, true); return; }
    if (!(await needKey())) return;
    const s = EX + exN(t) + 1; if (s > EX + EX_MAX) return;
    mutate({ action: 'addSlot', plant: t, slot: s }, `${TABN[t]} ${slotLb(t, s)} 칸을 추가했습니다`);
  }
  async function delSlot(t) {
    const s = EX + exN(t), used = () => { const p = placedAt(t, s); if (p) toast(`${slotLb(t, s)} 칸에 ${p.name}${p.shipped ? ' (출하 장비)' : ''}이(가) 있습니다. 먼저 옮기거나 배치를 해제해 주세요.${p.shipped && !S.incShip ? " '출하 장비 포함'을 켜면 보입니다." : ''}`, true); return !!p; };
    if (s === EX) { toast(`추가한 칸이 없습니다. 기본 ${D().slots[t]}칸은 삭제할 수 없습니다.`, true); return; }
    if (used() || !(await confirmBox(`${TABN[t]} ${slotLb(t, s)} (마지막에 추가한 빈 칸)`, '칸을 삭제할까요?', '아니오', '예')) || !(await needKey())) return;
    if (EX + exN(t) !== s) { toast('그 사이 칸 수가 바뀌었습니다. 확인 후 다시 삭제해 주세요.', true); return; }
    if (used()) return;
    mutate({ action: 'delSlot', plant: t, slot: s }, `${TABN[t]} ${slotLb(t, s)} 칸을 삭제했습니다`);
  }
  // ---------- drag a card: another slot of the plant (occupied = swap) or another plant's tab (first free equipment slot) ----------
  const FINE = (() => { try { return matchMedia('(pointer: fine)').matches; } catch (_) { return true; } })(); // mouse / trackpad only: on touch a drag is scrolling
  const placedAt = (t, s) => D().projects.find(p => p.plant === t && p.slot === s); // shipped equipment included (hidden cards still hold their slot)
  const freeSlot = t => equipSlots(t).find(s => !placedAt(t, s)) || 0;
  const dropAt = e => { // element under the pointer that takes the dragged card
    if (!S.drag || !e.target.closest) return null;
    const c = e.target.closest('#bzView [data-at]'); if (c) return +c.dataset.at === S.drag.slot ? null : c;
    const b = e.target.closest('#bzTabs [data-tab]'); return b && D().slots[b.dataset.tab] && b.dataset.tab !== S.drag.plant ? b : null;
  };
  const dropMark = el => $$('.drop-on').forEach(x => { if (x !== el) x.classList.remove('drop-on'); });
  document.addEventListener('dragstart', e => {
    const c = e.target.closest && e.target.closest('#bzView .bz-card[draggable]'); if (!c) return;
    const p = D().projects.find(x => x.id === c.dataset.pid); if (!p || !p.slot) return;
    e.dataTransfer.setData('text/plain', p.name); e.dataTransfer.effectAllowed = 'move';
    S.drag = { id: p.id, plant: p.plant, slot: p.slot }; c.classList.add('dragging'); document.body.classList.add('bz-drag');
    $$('#bzTabs [data-tab]').forEach(b => b.classList.toggle('drop-to', !!D().slots[b.dataset.tab] && b.dataset.tab !== p.plant));
  });
  document.addEventListener('dragover', e => { const t = dropAt(e); dropMark(t); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; t.classList.add('drop-on'); });
  document.addEventListener('drop', e => { const t = dropAt(e); if (!t) return; e.preventDefault(); const g = S.drag; if (t.dataset.at) moveCard(g, +t.dataset.at); else movePlant(g, t.dataset.tab); });
  document.addEventListener('dragend', () => {
    if (!S.drag) return; S.drag = null; dropMark(null); document.body.classList.remove('bz-drag');
    $$('.dragging, .drop-to').forEach(x => x.classList.remove('dragging', 'drop-to')); if (S.stale) render();
  });
  const MOVED = '그 사이 배치가 바뀌었습니다. 확인 후 다시 옮겨 주세요.';
  const stillAt = g => D().projects.find(x => x.id === g.id && x.plant === g.plant && x.slot === g.slot); // the data may have been refreshed while the window was open
  async function moveCard(g, to) {
    const p = stillAt(g); if (!p) return; const o = placedAt(g.plant, to), oid = o ? o.id : '';
    const msg = `${p.name} : ${slotLb(g.plant, g.slot)} → ${slotLb(g.plant, to)}` + (o ? `\n${o.name}${o.shipped ? ' (출하 장비)' : ''} : ${slotLb(g.plant, to)} → ${slotLb(g.plant, g.slot)}` : '') + (o && o.shipped && !S.incShip ? '\n\n이 칸에는 화면에서 숨긴 출하 장비가 있습니다.' : '');
    if (!(await confirmBox(msg, o ? '두 프로젝트의 자리를 바꿀까요?' : '프로젝트를 이동할까요?', '아니오', '예')) || !(await needKey())) return;
    const n = placedAt(g.plant, to); if (!stillAt(g) || (n ? n.id : '') !== oid) { toast(MOVED, true); return; }
    mutate({ action: 'moveSlot', id: g.id, slot: to }, o ? '두 프로젝트의 자리를 바꿨습니다' : `${slotLb(g.plant, to)}으로 이동했습니다`);
  }
  async function movePlant(g, t) {
    const p = stillAt(g); if (!p) return; const s = freeSlot(t);
    if (!s) { toast(`${TABN[t]}에 빈 칸이 없습니다.`, true); return; }
    if (!(await confirmBox(`${p.name} : ${TABN[g.plant]} ${slotLb(g.plant, g.slot)} → ${TABN[t]} ${slotLb(t, s)}`, `${TABN[t]}으로 이동할까요?`, '아니오', '예')) || !(await needKey())) return;
    if (!stillAt(g) || placedAt(t, s)) { toast(MOVED, true); return; }
    mutate({ action: 'assign', name: p.name, plant: t, slot: s, type: p.type || '' }, `${p.name} → ${TABN[t]} ${slotLb(t, s)}`);
  }
  // cards fill the window: height = free space below the grid / number of rows (min 170px)
  function fitCards() {
    const g = $('#bzCards'); if (!g || matchMedia('(max-width:760px)').matches) { $$('.bz-cards').forEach(x => x.style.removeProperty('--ch')); return; }
    const cols = getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
    const k = g.querySelectorAll('.bz-card').length; if (!k) return;
    const rz = $('#bzView .rbz'), kr = rz ? rz.querySelectorAll('.bz-card').length : 0;
    const rowsN = Math.ceil(k / cols) + Math.ceil(kr / cols), gap = 14;
    const free = window.innerHeight - (g.getBoundingClientRect().top + window.scrollY) - 18 - (rz ? 34 : 0);
    const h = Math.max(176, Math.min(340, Math.floor((free - gap * (rowsN - 1)) / rowsN)));
    $$('#bzView .bz-cards').forEach(x => x.style.setProperty('--ch', h + 'px'));
  }
  window.addEventListener('resize', () => { clearTimeout(fitCards.t); fitCards.t = setTimeout(fitCards, 120); });
  function renderManual(v, t) {
    const all = rows().filter(r => r.tab === t), o = stats(all);
    const old = v.dataset.tab === t && !S.formDone ? $('#addBox', v) : null; S.formDone = false; const foc = old && old.contains(document.activeElement) ? document.activeElement : null;
    v.innerHTML = `<section class="bz-add" id="addBox">${addForm(t)}</section>
      <section class="bz-sec"><div class="bz-sh"><h3>${TABN[t]} 이슈</h3><span>미결 ${o.open} · 지연 ${o.delay}</span><span class="grow"></span>${capBtnHTML(t)}</div>${toolbar()}<div id="gMan"></div></section>`;
    v.dataset.tab = t;
    if (old && old.dataset.used) { $('#addBox').replaceWith(old); if (foc) foc.focus(); } else { bindAdd($('#addBox'), t); $('#addBox').addEventListener('input', e => { e.currentTarget.dataset.used = '1'; }); }
    const list = () => { if ($('#gMan')) issueGrid($('#gMan'), visible(rows().filter(r => r.tab === t)), 'm' + t, false, true); };
    bindToolbar(v, () => { $$('[data-group]', v).forEach(b => b.classList.toggle('on', b.dataset.group === S.group)); list(); }, list);
    issueGrid($('#gMan'), visible(all), 'm' + t, false, true);
  }

  // ===================== issue grid =====================
  const delMsg = r => `이 이슈를 삭제할까요?\n${r.project} · ${r.content}${partOf(r) ? `\n${partOf(r)}` : ''}`;
  function issueGrid(el, list, key, showTab, delCol) {
    const cols = [
      { k: 'date', label: '발생일', w: 84, get: r => r.date, html: r => md(r.date) },
      showTab && { k: 'tab', label: '구분', w: 78, get: r => TABN[r.tab] },
      { k: 'project', label: '프로젝트 · TYPE', w: 170, get: r => r.project, html: r => `<b>${esc(r.project)}</b><small>${esc(r.type)}</small>`, copy: r => r.project + (r.type ? ' · ' + r.type : '') },
      { k: 'content', label: '이슈 내용', w: 300, get: r => r.content, cls: 'tw', html: r => esc(r.content) + (partOf(r) ? `<small>${esc(partOf(r))}</small>` : ''), copy: r => r.content + (partOf(r) ? `\n(${partOf(r)})` : '') },
      { k: 'cause', label: '원인', w: 110, get: r => r.cause },
      { k: 'blame', label: '세부귀책', w: 100, get: r => r.blame },
      { k: 'owner', label: '담당자', w: 80, get: r => r.owner },
      { k: 'due', label: '조치 예정일', w: 94, get: r => r.due, html: r => (r.due ? md(r.due) : '<span class="mute">미정</span>') },
      { k: 'status', label: '상태', w: 92, get: r => r.stLabel, sort: r => ['delay', 'todo', 'doing', 'hold', 'done'].indexOf(r.sk) * 1000 - r.delay, html: r => `<span class="pill ${ST[r.sk][1]}">${esc(r.stLabel)}</span>` },
      { k: 'last', label: '최근 조치', w: 220, get: r => r.last, cls: 'tw' },
      { k: 'photos', label: '사진', w: 60, get: r => (r.photos ? r.photos + '장' : ''), sort: r => Number(r.photos) || 0 },
      delCol && { k: 'act', label: '관리', w: 64, act: true, html: r => `<button class="ib" data-del="${r.id}" aria-label="삭제" title="삭제"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button>` },
    ].filter(Boolean);
    const groupBy = S.group === 'project' ? (r => ({ key: r.project, label: r.project, sub: r.type }))
      : S.group === 'day' ? (r => ({ key: r.date || '0', label: r.date ? md(r.date) + ' (' + '일월화수목금토'[parse(r.date).getDay()] + ')' : '날짜 없음' }))
        : S.group === 'month' ? (r => ({ key: (r.date || '0').slice(0, 7), label: r.date ? Number(r.date.slice(5, 7)) + '월' : '날짜 없음' }))
          : (r => { if (!r.date) return { key: '0', label: '날짜 없음' }; const w = weekInfo(r.date); return { key: w.key, label: w.label, sub: w.sub }; });
    const xcols = cols.filter(c => !c.act).flatMap(c => (c.k === 'content' ? [{ label: c.label, w: c.w, get: c.get }, { label: '품명', w: 150, get: r => r.item }, { label: '품번', w: 150, get: r => r.partNo }] : [c])); // Excel: 품명 and 품번 in their own columns
    Grid(el, { key: 'iss.' + key, cols, xcols, rows: list, groupBy, groupDesc: S.group !== 'project', defSort: { k: 'date', dir: -1 },
      onRow: r => openIssue(r.id), card: { top: ['status', showTab ? 'tab' : 'date'], title: 'content' }, file: '비즈타워_' + (TABN[key.replace(/^m/, '')] || '통합') + '_이슈' });
    el.onclick = async e => {
      const b = e.target.closest('[data-del]'); if (!b) return; e.stopPropagation();
      const r = list.find(x => x.id === b.dataset.del); if (!r) return;
      if (!(await confirmBox(delMsg(r)))) return;
      mutate({ action: 'deleteIssue', id: r.id }, '삭제했습니다');
    };
  }

  // ===================== Grid (table standard) =====================
  // frozen header + first column, per-column filter (sort, value list with counts, contains search),
  // dbl-click edge = auto-fit, widths saved, Excel of filtered rows, range copy (drag / Shift+click, Ctrl+C), cards on phones
  const GS = {};
  function Grid(el, o) {
    const g = GS[o.key] = GS[o.key] || { sort: null, f: {}, w: (() => { try { return JSON.parse(LS.get('bz.w.' + o.key) || '{}'); } catch (_) { return {}; } })() };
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
      <tbody>${body || `<tr><td colspan="${cols.length}" class="dt-none">표시할 이슈가 없습니다</td></tr>`}</tbody></table></div>`;
    const tbl = $('table', el); if (pos) Object.assign($('.dt-wrap', el), { scrollTop: pos[0], scrollLeft: pos[1] });
    tbl.style.width = cols.reduce((s, c) => s + wOf(c), 0) + 'px';
    const saveW = () => LS.set('bz.w.' + o.key, JSON.stringify(g.w));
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
      if (a === 'xlsx') exportXlsx(o.file, o.xcols || cols.filter(c => !c.act), list, val);
      if (a === 'mfilter') mobileFilter(el, o, g);
    };
    function cleanT(s) { return String(s ?? '').replace(/[\t\r\n]+/g, ' '); }
  }
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !String(window.getSelection())) {
      const el = $$('.dt-wrap').map(w => w.parentElement).find(x => GS && $('td.sel', x)); if (el && el._copy) { e.preventDefault(); el._copy(); }
    }
    if (e.key === 'Escape') { if (!$('#fpop.on') && !$('#overlay2').hidden) close2(); else if ($('#fpop.on')) closePop(); else if (!$('#overlay').hidden) tryClose(); }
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
  async function exportXlsx(name, cols, list, val) {
    const aoa = [cols.map(c => c.label)].concat(list.map(r => cols.map(c => String(c.copy ? c.copy(r) : val(c, r)))));
    const fn = `${name}_${ymd(new Date()).replace(/-/g, '').slice(2)}`;
    try {
      if (!window.XLSX) await loadScript(XLSX_URL);
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = cols.map(c => ({ wch: Math.max(8, Math.round((c.w || 100) / 8)) })); ws['!freeze'] = { xSplit: 0, ySplit: 1 };
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '이슈'); XLSX.writeFile(wb, fn + '.xlsx');
    } catch (_) {
      const csv = '\ufeff' + aoa.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = fn + '.csv'; a.click(); toast('엑셀 라이브러리를 불러오지 못해 CSV로 저장했습니다');
    }
  }

  // ===================== add issue form =====================
  function addForm(t, preset) {
    const L = D().lists || { causes: [], blames: {} }; const today = D().today;
    const projOpts = D().refs.map(r => `<option value="${esc(r.name)}">${esc(r.type)}</option>`).join('');
    return `<div class="bz-sh"><h3>이슈 추가</h3><span>${preset ? esc(preset.name) + ' · ' + TABN[t] : TABN[t] + ' 이슈는 직접 입력합니다'}</span></div>
      <div class="bz-form">
        <label class="bz-f w-d"><span>발생일</span><input type="date" name="date" value="${today}"></label>
        <label class="bz-f w-p"><span>프로젝트</span><input name="project" list="bzProjL" value="${esc(preset ? preset.name : '')}" ${preset ? 'readonly' : ''} placeholder="프로젝트 검색·입력" autocomplete="off"></label>
        <label class="bz-f w-t"><span>TYPE</span><input name="type" value="${esc(preset ? preset.type : '')}" placeholder="자동 입력"></label>
        <label class="bz-f w-c"><span>이슈 내용</span><input name="content" placeholder="예) UTILITY BOX WINDOW 탭 가공 누락"></label>
        <label class="bz-f w-s"><span>원인 (불량 대분류)</span><select name="cause"><option value="">선택</option>${L.causes.map(c => `<option>${esc(c)}</option>`).join('')}</select></label>
        <label class="bz-f w-s"><span>세부귀책</span><select name="blame"><option value="">원인 먼저 선택</option></select></label>
        <label class="bz-f w-o"><span>담당자</span><input name="owner" list="bzUserL" value="${esc(LS.get('biz.user') || '')}"></label>
        <label class="bz-f w-d"><span>조치 예정일</span><input type="date" name="due"></label>
        <div class="bz-f w-ph"><span>사진</span><div class="bz-row"><label class="btn ph-b"><input type="file" accept="image/*" capture="environment" hidden data-ph>촬영</label><label class="btn ph-b"><input type="file" accept="image/*" multiple hidden data-ph>사진 선택</label><div class="ph-q"></div></div></div>
        <div class="bz-f w-go"><span>&nbsp;</span><button class="btn primary" data-add>등록</button></div>
      </div>
      <datalist id="bzProjL">${projOpts}</datalist><datalist id="bzUserL">${D().users.map(u => `<option value="${esc(u)}">`).join('')}</datalist>`;
  }
  function bindAdd(box, t, preset) {
    const f = n => box.querySelector(`[name=${n}]`);
    const L = D().lists || { causes: [], blames: {} };
    f('cause').onchange = () => { const bl = L.blames[f('cause').value] || []; f('blame').innerHTML = `<option value="">${bl.length ? '선택' : '목록 없음'}</option>` + bl.map(b => `<option>${esc(b)}</option>`).join(''); };
    const fillType = () => { const v = f('project').value.trim(), r = refByName()[v] || Backlog.find(v); if (r && !f('type').value) f('type').value = r.type; };
    f('project').onchange = fillType;
    if (!preset) { // suggestions = the whole BACKLOG (every year), loaded once
      const dl = $('#bzProjL', box), fill = () => { if (dl && dl.isConnected && Backlog.rows) dl.innerHTML = Backlog.rows.map(r => `<option value="${esc(r.name)}">${esc([r.type, r.src === 'SYSTEM' ? '' : r.src].filter(Boolean).join(' · '))}</option>`).join(''); };
      if (Backlog.rows) fill(); else f('project').addEventListener('focus', () => { Backlog.load(apiGet).then(() => { fill(); if (f('project').value) fillType(); }).catch(() => { /* 성남 list stays; typing works */ }); }, { once: true });
    }
    const pq = []; bindPhotos(box, pq);
    $('[data-add]', box).onclick = async () => {
      const issue = { tab: t }; ['date', 'project', 'type', 'content', 'cause', 'blame', 'owner', 'due'].forEach(k => { issue[k] = f(k).value.trim(); });
      if (!issue.project) { toast('프로젝트를 입력하세요', true); f('project').focus(); return; }
      if (!issue.content) { toast('이슈 내용을 입력하세요', true); f('content').focus(); return; }
      const btn = $('[data-add]', box); btn.disabled = true;
      if (!(await needKey())) { btn.disabled = false; return; }
      if (!preset) S.formDone = true; // registered: the form starts empty again
      const j = await mutate({ action: 'saveIssue', issue, photos: pq.slice() }, '이슈를 등록했습니다');
      btn.disabled = false;
      if (j && preset) { closeModal(); openProject(preset.id); }
    };
  }
  // photos: resize in the browser (max 1600px JPEG + 240px thumb) before upload
  function bindPhotos(box, queue) {
    const q = $('.ph-q', box);
    const draw = () => { q.innerHTML = queue.map((p, i) => `<span class="ph-t"><img src="${p.thumb}" alt="첨부 사진 ${i + 1}"><button data-rm="${i}" aria-label="사진 빼기">✕</button></span>`).join(''); };
    queue.draw = draw;
    $$('[data-ph]', box).forEach(inp => inp.onchange = async () => {
      for (const file of [...inp.files].slice(0, 10 - queue.length)) { try { queue.push(await shrink(file)); } catch (e) { toast('사진을 읽지 못했습니다: ' + file.name, true); } }
      inp.value = ''; draw();
    });
    q.onclick = e => { const b = e.target.closest('[data-rm]'); if (b) { queue.splice(+b.dataset.rm, 1); draw(); } };
  }
  function shrink(file) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const out = (max, qual) => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', qual); };
        const data = out(1600, 0.82), thumb = out(240, 0.7); URL.revokeObjectURL(url);
        res({ name: (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg', data, thumb });
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
      img.src = url;
    });
  }

  // ===================== modals =====================
  function openModal(narrow) { $('#overlay .sheet').classList.toggle('narrow', !!narrow); $('#overlay .sheet').classList.toggle('wide', !narrow); $('#overlay').hidden = false; document.body.style.overflow = 'hidden'; }
  function closeModal() { $('#overlay').hidden = true; document.body.style.overflow = ''; S.openIssue = null; S.openProject = null; }
  // typed but not saved in the open window (issue, 조치 기록, 이슈 추가)
  const unsaved = () => {
    if ($('#overlay').hidden) return false;
    if (S.openIssue) { const s = IW.saved, t = issueTyped(); IW.saved = s; return !!(t.f.length || (t.st && t.st !== t.stRaw) || t.text.trim() || t.ast || t.pq.length); }
    const c = $('#pAddBox [name=content]'); return !!(c && c.value.trim());
  };
  const tryClose = () => { if (unsaved() && !confirm('저장하지 않은 내용이 있습니다.\n저장하지 않고 닫을까요?')) return; closeModal(); };
  window.addEventListener('beforeunload', e => { const c = $('#addBox [name=content]'); if (unsaved() || (c && c.value.trim())) { e.preventDefault(); e.returnValue = ''; } });
  $('#mClose').onclick = tryClose;
  let close2cb = null;
  function open2(title, html, onCancel) { $('#m2Title').textContent = title; $('#m2Body').innerHTML = html; $('#overlay2').hidden = false; close2cb = onCancel || null; $$('[data-x]', $('#m2Body')).forEach(b => b.onclick = () => close2()); }
  function close2(ok) { $('#overlay2').hidden = true; $('#m2Body').innerHTML = ''; const cb = close2cb; close2cb = null; if (!ok && cb) cb(); }
  $('#m2Close').onclick = () => close2();
  function confirmBox(msg, title, no, yes) {
    return new Promise(res => {
      open2(title || '확인', `<p class="bz-msg">${esc(msg)}</p><div class="bz-row end"><button class="btn" data-x>${no || '취소'}</button><button class="btn primary" id="cfOk">${yes || '확인'}</button></div>`, () => res(false));
      $('#cfOk').onclick = () => { close2(true); res(true); };
    });
  }

  function openProject(pid) {
    const p = D().projects.find(x => x.id === pid); if (!p) return;
    S.openProject = pid; S.openIssue = null;
    const rs = rows().filter(r => r.project === p.name).sort((a, b) => (a.open === b.open ? (b.date || '').localeCompare(a.date || '') : a.open ? -1 : 1));
    const n = D().slots[p.plant];
    $('#mSlot').textContent = `${TABN[p.plant]}${p.slot ? ' ' + slotLb(p.plant, p.slot) : ''}${p.ship ? ' · 출하일 ' + p.ship : ''}${p.shipped ? ' · 출하' : shipPast(p) ? ' 지남 (미결 이슈가 있어 계속 표시)' : ''}`;
    $('#mTitle').innerHTML = `${esc(p.name)} <small class="mute">${esc(p.type)}</small>`;
    $('#mBody').innerHTML = `<div class="bz-row wr">
        ${n ? `<label class="bz-f inl"><span>칸 이동</span><select id="pSlot">${slotOpts(p.plant, p.slot)}</select></label>` : ''}
        <label class="bz-f inl"><span>출하 표시</span><select id="pShip"><option value="">자동 (출하일 기준)</option><option value="ship" ${p.shipMode === 'ship' ? 'selected' : ''}>수동 출하</option><option value="active" ${p.shipMode === 'active' ? 'selected' : ''}>진행으로 유지</option></select></label>
        <span class="grow"></span><button class="btn danger" id="pUn">배치 해제</button><button class="btn primary" id="pAdd">＋ 이슈 추가</button></div>
      <div id="pAddBox" class="bz-add in" hidden></div>
      <h3 class="bz-h3">이슈 ${rs.length}건 <span class="mute">미결 ${rs.filter(r => r.open).length}</span></h3>
      <div class="bz-plist">${rs.map(r => `<button class="bz-pi" data-iid="${r.id}"><span class="pill ${ST[r.sk][1]}">${esc(r.stLabel)}</span><span class="d">${md(r.date)}</span><span class="c">${esc(r.content)}</span><span class="m">${esc([partOf(r), r.cause].filter(Boolean).join(' · '))}${r.due ? ' · 예정 ' + md(r.due) : ''}${r.photos ? ' · 사진 ' + r.photos : ''}</span></button>`).join('') || '<div class="bz-empty sm">등록된 이슈가 없습니다 · 부적합 관리대장에 등록되면 매 정각 자동으로 들어옵니다</div>'}</div>`;
    openModal(false);
    $$('[data-iid]', $('#mBody')).forEach(b => b.onclick = () => openIssue(b.dataset.iid));
    const sl = $('#pSlot'); if (sl) sl.onchange = () => mutate({ action: 'moveSlot', id: p.id, slot: +sl.value }, '칸을 옮겼습니다').then(() => { if (S.openProject) openProject(p.id); });
    $('#pShip').onchange = () => mutate({ action: 'setShip', id: p.id, mode: $('#pShip').value }, '출하 표시를 바꿨습니다').then(() => { if (S.openProject) openProject(p.id); });
    $('#pUn').onclick = async () => { if (await unplace(p)) closeModal(); };
    $('#pAdd').onclick = () => { const b = $('#pAddBox'); b.hidden = !b.hidden; if (!b.hidden && !b.innerHTML) { b.innerHTML = addForm(p.plant, p); bindAdd(b, p.plant, p); } };
  }
  async function unplace(p) {
    if (!p || !(await confirmBox(`${p.name} 배치를 해제할까요?\n(이슈 기록은 남고, 다시 배치하면 다시 보입니다)`))) return null;
    return mutate({ action: 'unassign', id: p.id }, '배치를 해제했습니다');
  }
  // plant '' = choose the place in the window (프로젝트 관리). Search covers the whole BACKLOG; a name that is not there can be typed in.
  function openAssign(plant, slot) {
    const taken = {}; D().projects.forEach(p => { if (p.plant) taken[Backlog.norm(p.name)] = p; });
    const site = {}; D().refs.forEach(r => { site[r.name] = 1; });
    const places = ['1', '2', '3'].map(t => [t, TABN[t]]).concat(robotN('1') ? [['1r', TABN['1'] + ' 로봇 배치존']] : []);
    open2(plant ? `${TABN[plant]} ${slot ? slotLb(plant, slot) + ' ' : ''}프로젝트 배치` : '프로젝트 배치', `${plant ? '' : `<label class="bz-f inl"><span>배치할 곳</span><select id="asP">${places.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>`}
      <div class="search wide"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input type="search" id="asQ" placeholder="프로젝트 검색 · 직접 입력 (PROJECT NO. · TYPE)" autocomplete="off"></div>
      <div class="bz-hint as-m" id="asM"></div><div class="search-list" id="asL"></div>
      <div class="as-man" id="asMan" hidden><b>직접 입력</b><span id="asN"></span><input class="bz-in" id="asT" placeholder="TYPE (선택)" maxlength="60"><button class="btn primary" id="asGo">배치</button>
        <p class="bz-hint">BACKLOG에 없는 이름입니다. 부적합 관리대장의 프로젝트명과 똑같아야 이슈가 자동 연동됩니다.</p></div>
      <div class="bz-row"><button class="btn" id="asR">목록 새로고침</button><span class="grow"></span><button class="btn" data-x>취소</button></div>`);
    let busy = false;
    const alive = () => !!$('#asL');
    const draw = () => {
      if (!alive()) return;
      const q = $('#asQ').value.trim(), r = Backlog.search(Backlog.rows || D().refs, q, x => site[x.name] && !(x.ship && x.ship < D().today), 80);
      $('#asL').innerHTML = r.list.map(x => { const tk = taken[Backlog.norm(x.name)]; return `<button data-as="${esc(x.name)}"><span><b>${esc(x.name)}</b> <small>${esc(x.type)}</small></span><small>${tk ? TABN[tk.plant] + (tk.slot ? ' ' + slotLb(tk.plant, tk.slot) : '') + ' 배치중' : Backlog.meta(Object.assign({ src: 'SYSTEM' }, x))}</small></button>`; }).join('') || '<div class="none">검색 결과가 없습니다</div>';
      $('#asM').textContent = busy ? 'BACKLOG 전체 목록을 불러오는 중… (성남 프로젝트 먼저 표시)' : Backlog.rows ? `BACKLOG 전체 ${Backlog.rows.length}건 중 ${r.total}건${r.total > r.list.length ? ` · 앞 ${r.list.length}건 표시, 검색해서 좁혀 주세요` : ''}${Backlog.at ? ' · ' + Backlog.at + ' 기준' : ''}` : '전체 목록을 불러오지 못해 성남 프로젝트만 표시합니다';
      const known = q && ((Backlog.rows || D().refs).some(x => Backlog.norm(x.name) === Backlog.norm(q)) || taken[Backlog.norm(q)]);
      $('#asMan').hidden = !q || !!known || busy; $('#asN').textContent = q;
    };
    const fetchAll = refresh => { busy = true; draw(); Backlog.load(apiGet, refresh).then(() => { if (refresh && alive()) toast('BACKLOG 목록을 새로 불러왔습니다'); }).catch(e => { if (alive()) toast('목록 불러오기 실패: ' + e.message, true); }).finally(() => { busy = false; draw(); }); };
    const go = async (name, type) => {
      const v = plant || $('#asP').value, pl = v[0], zone = v === '1r' ? 'robot' : '';
      const tk = taken[Backlog.norm(name)]; if (tk) name = tk.name;
      const to = TABN[pl] + (slot ? ' ' + slotLb(pl, slot) : zone ? ' 로봇 배치존' : '');
      if (tk && !(await confirmBox(`${name}은(는) ${TABN[tk.plant]}${tk.slot ? ' ' + slotLb(tk.plant, tk.slot) : ''}에 배치되어 있습니다.\n${to}(으)로 옮길까요?`))) return;
      close2(true);
      await mutate({ action: 'assign', name, plant: pl, slot, zone, type: type || '' }, `${name} → ${to} 배치 완료`);
    };
    $('#asQ').oninput = draw; $('#asR').onclick = () => fetchAll(true);
    $('#asL').onclick = e => { const b = e.target.closest('[data-as]'); if (b) go(b.dataset.as); };
    $('#asGo').onclick = () => go($('#asQ').value.trim().replace(/\s+/g, ' ').slice(0, 80), $('#asT').value.trim());
    if (Backlog.rows) draw(); else fetchAll(false);
    setTimeout(() => { if (alive()) $('#asQ').focus(); }, 30);
  }

  // ---------- issue detail ----------
  // IW = the open issue window: raw = stored values when drawn (sent as prev), shown = what the fields showed; other values are "typed, not saved"
  const IF = ['date', 'project', 'type', 'content', 'cause', 'blame', 'owner', 'due', 'doneAt'];
  const IW = { id: null, raw: {}, shown: {}, st: '', pq: null, saved: '' };
  function issueTyped() {
    const lf = IW.saved === 'lf', act = IW.saved === 'act'; IW.saved = '';
    const e = document.activeElement, inA = e && e.id === 'aText';
    return { f: lf ? [] : $$('#mBody .lf [name]').filter(x => IW.shown[x.name] !== undefined && x.value !== IW.shown[x.name]).map(x => [x.name, x.value, IW.raw[x.name]]), st: lf ? '' : IW.st, stRaw: IW.raw.status,
      text: act ? '' : ($('#aText') || {}).value || '', ast: act ? '' : ($('#aSt') || {}).value || '', pq: act ? [] : (IW.pq || []).slice(), foc: inA ? [e.selectionStart, e.selectionEnd] : null };
  }
  function issuePut(t, pq) {
    t.f.forEach(([n, v, raw]) => { const e = $(`#mBody .lf [name=${n}]`); if (!e) return; if (e.tagName === 'SELECT' && ![...e.options].some(o => o.value === v)) e.add(new Option(v, v)); e.value = v; if (n === 'cause' && e.onchange) e.onchange(); IW.raw[n] = raw; });
    if (t.st) { const b = $(`#mBody [data-st="${t.st}"]`); if (b) b.click(); IW.raw.status = t.stRaw; }
    if (t.text) $('#aText').value = t.text;
    if (t.ast) $('#aSt').value = t.ast;
    if (t.pq.length) { pq.push(...t.pq); if (pq.draw) pq.draw(); }
    if (t.foc) { $('#aText').focus(); $('#aText').setSelectionRange(t.foc[0], t.foc[1]); }
  }
  function openIssue(id, keep) {
    const r = rows().find(x => x.id === id); if (!r) { toast('이슈를 찾을 수 없습니다', true); return; }
    const scroll = keep ? ($('#mBody') || {}).scrollTop : 0;
    const typed = keep && S.openIssue === id && IW.id === id ? issueTyped() : null;
    S.openIssue = id;
    const manual = r.src === 'manual', L = D().lists || { causes: [], blames: {} };
    const acts = D().actions.filter(a => a.issueId === id).sort((a, b) => b.at.localeCompare(a.at));
    const ro = manual ? '' : 'readonly';
    $('#mSlot').innerHTML = `<span class="src ${manual ? 'm' : ''}">${manual ? '수기 입력' : '연동 · ' + SRCN[r.src] + (r.srcNo ? ' NO.' + esc(r.srcNo) : ' (NO. 없음)')}</span> ${TABN[r.tab]}${r.srcAction ? ' · 시트 조치사항: ' + esc(r.srcAction) : ''}`;
    $('#mTitle').innerHTML = `${esc(r.project)} <small class="mute">${esc(r.type)}</small>`;
    const opt = (list, v) => `<option value="">선택</option>${list.map(x => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}${v && !list.includes(v) ? `<option selected>${esc(v)}</option>` : ''}`;
    $('#mBody').innerHTML = `<div class="bz-det">
      <div class="lf">
        <div class="g2"><label class="bz-f"><span>발생일</span><input type="date" name="date" value="${esc(r.date)}" ${ro}></label><label class="bz-f"><span>담당자</span><input name="owner" list="bzUserL2" value="${esc(r.owner)}"></label></div>
        ${manual ? `<div class="g2"><label class="bz-f"><span>프로젝트</span><input name="project" value="${esc(r.project)}"></label><label class="bz-f"><span>TYPE</span><input name="type" value="${esc(r.type)}"></label></div>` : ''}
        <label class="bz-f"><span>이슈 내용</span><textarea name="content" rows="3" ${ro}>${esc(r.content)}</textarea></label>
        ${partOf(r) ? `<label class="bz-f"><span>품명 · 품번</span><textarea rows="1" readonly>${esc(partOf(r))}</textarea></label>` : ''}
        <div class="g2"><label class="bz-f"><span>원인 (불량 대분류)</span>${manual ? `<select name="cause">${opt(L.causes, r.cause)}</select>` : `<input value="${esc(r.cause)}" readonly>`}</label>
          <label class="bz-f"><span>세부귀책</span>${manual ? `<select name="blame">${opt(L.blames[r.cause] || [], r.blame)}</select>` : `<input value="${esc(r.blame)}" readonly>`}</label></div>
        ${manual ? '' : '<p class="bz-hint">연동 항목(발생일·내용·품명·품번·원인·세부귀책)은 부적합 관리대장 값을 따릅니다</p>'}
        <div class="g2"><label class="bz-f"><span>조치 예정일</span><input type="date" name="due" value="${esc(r.due)}"></label><label class="bz-f"><span>완료일</span><input type="date" name="doneAt" value="${esc(r.doneAt)}" placeholder="완료 시 자동"></label></div>
        <div class="bz-f"><span>상태</span><div class="seg4">${D().statuses.map(s => `<button class="${r.status === s ? 'on ' + ST[{ 미조치: 'todo', 조치중: 'doing', 완료: 'done', 보류: 'hold' }[s]][1] : ''}" data-st="${s}">${s}</button>`).join('')}</div>
          <p class="bz-hint">${r.delay ? `<b class="red">예정일이 ${r.delay}일 지났습니다 (지연)</b>` : '예정일이 지나면 목록에서 <b class="red">지연</b>으로 표시됩니다'}</p></div>
        <div class="bz-row"><button class="btn primary" id="iSave">저장</button><span class="grow"></span><button class="btn danger" id="iDel">이슈 삭제</button></div>
        <p class="bz-hint">${manual ? '' : '삭제한 연동 이슈는 숨김 처리되어 다시 동기화되지 않습니다'}</p>
      </div>
      <div class="rt">
        <div class="bz-sh"><h3>조치 타임라인</h3><span>${acts.length}건 · 사진 ${r.photos || 0}장</span></div>
        <div class="bz-act"><textarea id="aText" rows="2" placeholder="조치 내용을 입력하세요"></textarea>
          <div class="bz-row wr"><label class="btn ph-b"><input type="file" accept="image/*" capture="environment" hidden data-ph>촬영</label><label class="btn ph-b"><input type="file" accept="image/*" multiple hidden data-ph>사진 선택</label>
          <select id="aSt" aria-label="상태 함께 변경"><option value="">상태 유지</option>${D().statuses.map(s => `<option ${s === r.status ? 'disabled' : ''}>${s}</option>`).join('')}</select><span class="grow"></span><button class="btn dark" id="aAdd">기록 추가</button></div>
          <div class="ph-q"></div></div>
        <ol class="bz-tl">${acts.map(a => `<li class="${a.by === '자동 연동' ? 'auto' : ''} ${a.status ? ST[{ 미조치: 'todo', 조치중: 'doing', 완료: 'done', 보류: 'hold' }[a.status]][1] : ''}"><div class="mt"><b>${esc(a.at.slice(5))}</b> · ${esc(a.by || '-')}${a.status ? ` · <span class="s">${esc(a.status)}</span>` : ''}${a.by !== '자동 연동' ? `<button class="lnk" data-dela="${a.id}">삭제</button>` : ''}</div><div class="tx">${esc(a.text)}</div>${a.photos ? `<div class="phs" data-pa="${a.id}">${'<span class="ph-l"></span>'.repeat(Math.min(a.photos, 6))}</div>` : ''}</li>`).join('')}</ol>
        <div class="phs" data-pa="i:${id}"></div>
      </div></div><datalist id="bzUserL2">${D().users.map(u => `<option value="${esc(u)}">`).join('')}</datalist>`;
    openModal(false);
    if (keep) $('#mBody').scrollTop = scroll;
    IW.id = id; IW.pq = null; IW.st = ''; IW.shown = {}; IW.raw = Object.fromEntries(IF.concat('status').map(k => [k, String(r[k] || '')]));
    $$('.lf [name]', $('#mBody')).forEach(e => { IW.shown[e.name] = e.value; });
    const body = $('#mBody'); const fv = n => { const e = body.querySelector(`.lf [name=${n}]`); return e ? e.value.trim() : undefined; };
    let st = '';
    $$('[data-st]', body).forEach(b => b.onclick = () => { st = b.dataset.st; IW.st = st; $$('[data-st]', body).forEach(x => { x.className = x === b ? 'on ' + ST[{ 미조치: 'todo', 조치중: 'doing', 완료: 'done', 보류: 'hold' }[st]][1] : ''; }); });
    const cs = body.querySelector('.lf [name=cause]'); if (cs) cs.onchange = () => { const bl = L.blames[cs.value] || []; body.querySelector('.lf [name=blame]').innerHTML = '<option value="">선택</option>' + bl.map(x => `<option>${esc(x)}</option>`).join(''); };
    $('#iSave').onclick = () => {
      const issue = { id }, prev = {};
      IF.forEach(k => { const v = fv(k); if (v !== undefined && (manual || ['owner', 'due', 'doneAt'].includes(k))) { issue[k] = v === IW.shown[k] ? IW.raw[k] : v; prev[k] = IW.raw[k]; } });
      if (st) { issue.status = st; prev.status = IW.raw.status; }
      IW.saved = 'lf'; mutate({ action: 'saveIssue', issue, prev }, '저장했습니다').then(j => { if (!j) IW.saved = ''; });
    };
    $('#iDel').onclick = async () => { if (await confirmBox(delMsg(r))) { const j = await mutate({ action: 'deleteIssue', id }, '삭제했습니다'); if (j) { if (S.openProject) openProject(S.openProject); else closeModal(); } } };
    const pq = []; bindPhotos($('.bz-act', body), pq); IW.pq = pq;
    if (typed) issuePut(typed, pq);
    $('#aAdd').onclick = async () => {
      const text = $('#aText').value.trim(), status = $('#aSt').value;
      if (!text && !pq.length && !status) { toast('조치 내용이나 사진을 입력하세요', true); return; }
      if (!(await needKey())) return;
      IW.saved = 'act';
      await mutate({ action: 'addAction', issueId: id, text, status, photos: pq.slice() }, '기록을 추가했습니다');
    };
    $$('[data-dela]', body).forEach(b => b.onclick = async () => { if (await confirmBox('이 조치 기록(사진 포함)을 삭제할까요?')) mutate({ action: 'deleteAction', id: b.dataset.dela }, '기록을 삭제했습니다'); });
    if (r.photos) loadThumbs(id);
  }
  const thumbCache = {};
  async function loadThumbs(issueId) {
    try {
      const ps = thumbCache[issueId] || (await apiGet({ action: 'photos', issueId })).photos; thumbCache[issueId] = ps;
      if (S.openIssue !== issueId) return;
      const by = {}; ps.forEach(p => { const k = p.actionId || 'i:' + issueId; (by[k] = by[k] || []).push(p); });
      $$('[data-pa]', $('#mBody')).forEach(box => { const l = by[box.dataset.pa] || []; box.innerHTML = l.map(p => `<button class="ph-t" data-ph-id="${p.id}" title="${esc(p.name)}"><img src="${p.thumb}" alt="조치 사진"></button>`).join(''); });
      $$('[data-ph-id]', $('#mBody')).forEach(b => b.onclick = () => viewPhoto(b.dataset.phId));
    } catch (e) { toast('사진 목록을 불러오지 못했습니다: ' + e.message, true); }
  }
  async function viewPhoto(pid) {
    open2('사진', '<div class="bz-empty sm">불러오는 중…</div>');
    try { const j = await apiGet({ action: 'photo', id: pid }); const src = `data:${j.mime};base64,${j.data}`; $('#m2Body').innerHTML = `<img class="bz-full" src="${src}" alt="${esc(j.name)}"><div class="bz-row end"><a class="btn" download="${esc(j.name)}" href="${src}">다운로드</a><button class="btn" data-x>닫기</button></div>`; $$('[data-x]', $('#m2Body')).forEach(b => b.onclick = () => close2()); } catch (e) { $('#m2Body').innerHTML = `<p class="bz-msg">${esc(e.message)}</p>`; }
  }

  // ===================== 프로젝트 관리 =====================
  function renderPm(v) {
    const pm = projByName(), today = D().today, live = rows().filter(r => r.open);
    const cnt = {}; live.forEach(r => { cnt[r.project] = (cnt[r.project] || 0) + 1; });
    const list = D().refs.map(r => { const p = pm[r.name]; return { name: r.name, type: r.type, ship: r.ship, p, plant: p ? p.plant : '', slot: p ? p.slot : null, shipped: p ? p.shipped : !!(r.ship && r.ship < today), open: cnt[r.name] || 0 }; })
      .filter(x => S.pmAll || x.plant || !x.shipped);
    const inRef = refByName(); // placed projects outside the 성남 list (other BACKLOG rows, typed names)
    D().projects.forEach(p => { if (!inRef[p.name]) list.push({ name: p.name, type: p.type, ship: p.ship, p, plant: p.plant, slot: p.slot, shipped: p.shipped, open: cnt[p.name] || 0 }); });
    const assigned = D().projects.length;
    v.innerHTML = `<section class="bz-sec"><div class="bz-sh"><h3>성남 프로젝트 배치</h3><span>BACKLOG(SYSTEM · 편성대기) 사업장 = 성남 · ${D().refs.length}건 · 배치 ${assigned}건</span></div>
      <div class="bz-tools"><label class="ck"><input type="checkbox" id="pmAll" ${S.pmAll ? 'checked' : ''}> 출하일 지난 미배치 프로젝트도 보기</label><span class="grow"></span><button class="btn primary" id="pmAdd" title="BACKLOG 전체 검색 또는 직접 입력">＋ 프로젝트 배치</button>${DEMO ? '' : '<button class="btn" id="pmSync" title="1·2·3공장에 배치된 프로젝트의 이슈를 지금 가져옵니다 (평소에는 매 정각 자동)">이슈 지금 연동</button>'}</div><div id="gPm"></div>
      <p class="bz-hint">· 1공장(15칸 + 로봇 배치존 5칸) · 2공장(6칸) · 3공장(15칸), 공장 탭의 ＋ 칸 추가로 늘린 칸에 배치하면 두 부적합 관리대장(수입/공정, 품질검수(제조))에서 해당 프로젝트 이슈를 매 정각 가져옵니다 (조치사항이 자체처리·정상진행인 건 제외) · 수입검사 이슈는 수입검사 탭에서 직접 입력 · 출하일(Factory Out Date)이 지나고 미결 이슈가 없으면 자동 출하 처리 (프로젝트 창에서 바꿀 수 있음)</p></section>`;
    $('#pmAll').onchange = () => { S.pmAll = $('#pmAll').checked; render(); };
    $('#pmAdd').onclick = () => openAssign('', 0);
    const sy = $('#pmSync'); if (sy) sy.onclick = () => mutate({ action: 'sync' }, '이슈 연동을 마쳤습니다');
    const plantSel = x => `<select class="pm-pl" data-n="${esc(x.name)}" aria-label="공장"><option value="">미배치</option>${['1', '2', '3'].map(t => `<option value="${t}" ${x.plant === t ? 'selected' : ''}>${TABN[t]}</option>`).join('')}</select>`;
    const slotSel = x => (D().slots[x.plant] ? `<select class="pm-sl" data-n="${esc(x.name)}" aria-label="칸">${slotOpts(x.plant, x.slot)}</select>` : '<span class="mute">-</span>');
    Grid($('#gPm'), { key: 'pm', rows: list, defSort: { k: 'plant', dir: 1 }, file: '비즈타워_프로젝트',
      cols: [
        { k: 'name', label: 'PROJECT NO.', w: 190, get: x => x.name, html: x => `<b>${esc(x.name)}</b>` },
        { k: 'type', label: 'TYPE', w: 170, get: x => x.type },
        { k: 'ship', label: '출하일', w: 100, get: x => x.ship, html: x => (x.ship ? esc(x.ship) : '<span class="mute">미정</span>') + (x.shipped ? ' <span class="pill st-ship">출하</span>' : '') },
        { k: 'plant', label: '공장', w: 110, get: x => TABN[x.plant] || '미배치', sort: x => (x.plant ? x.plant : '9') + String(x.slot ? slotOrd(x.plant, x.slot) : 0).padStart(3, '0'), html: plantSel },
        { k: 'slot', label: '칸', w: 80, get: x => (x.slot ? slotLb(x.plant, x.slot) : ''), sort: x => (x.slot ? slotOrd(x.plant, x.slot) : 999), html: slotSel },
        { k: 'open', label: '미결 이슈', w: 90, get: x => (x.open ? String(x.open) : ''), sort: x => x.open },
      ], card: { top: ['plant'], title: 'name' } });
    $('#gPm').addEventListener('change', async e => {
      const s = e.target; const x = list.find(y => y.name === s.dataset.n); if (!x) return;
      if (s.classList.contains('pm-pl')) {
        if (!s.value) { if (!x.p || !(await unplace(x.p))) render(); return; }
        if (!(await mutate({ action: 'assign', name: x.name, plant: s.value }, `${x.name} → ${TABN[s.value]}`))) render(); // not placed: the list shows the real place again
      } else if (s.classList.contains('pm-sl') && x.p) mutate({ action: 'moveSlot', id: x.p.id, slot: +s.value }, '칸을 옮겼습니다');
    });
    $('#gPm').addEventListener('click', e => { if (e.target.closest('select')) e.stopPropagation(); }, true);
  }

  // ===================== capture =====================
  function loadH2I() { return window.htmlToImage ? Promise.resolve() : loadScript(H2I_URL); }
  // the image is drawn without the page's web font unless it is embedded (a wider fallback font wraps and hides text).
  // Pretendard is split into ~90 unicode-range files: embed only the ones loaded for the text on this page
  const fontData = {};
  async function pageFontCSS() {
    const link = [...document.styleSheets].find(x => x.href && /pretendard/i.test(x.href)); if (!link) return '';
    const key = ur => String(ur || '').split(',')[0].trim().replace(/^U\+/i, '').split('-')[0].toLowerCase().replace(/^0+/, '');
    const loaded = new Set([...document.fonts].filter(f => f.status === 'loaded' && /pretendard/i.test(f.family)).map(f => key(f.unicodeRange)));
    fontData.css = fontData.css || await fetch(link.href).then(r => { if (!r.ok) throw new Error('font css'); return r.text(); });
    const b64 = buf => { let t = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(t); };
    const out = await Promise.all((fontData.css.match(/@font-face\s*{[^}]*}/g) || []).map(async b => {
      const ur = (b.match(/unicode-range:\s*([^;}]+)/) || [])[1], m = b.match(/url\(([^)]+)\)/); if (!ur || !m || !loaded.has(key(ur))) return '';
      const u = new URL(m[1].replace(/["']/g, ''), link.href).href;
      fontData[u] = fontData[u] || b64(await fetch(u).then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }));
      return b.replace(/src:[^;}]+/, `src:url(data:font/woff2;base64,${fontData[u]}) format('woff2')`);
    }));
    return out.filter(Boolean).join('\n');
  }
  const within = (p, ms, v) => Promise.race([p, new Promise(r => setTimeout(() => r(v), ms))]).catch(() => v);
  // 캡처: 화면을 그대로 찍지 않고 캡처 전용 화면(폭 1600px)을 따로 그려 잘림 없이 한 장으로 만듦
  function capIssueTable(list, showTab) {
    const L = list.slice().sort((a, b) => (b.delay - a.delay) || (b.date || '').localeCompare(a.date || ''));
    if (!L.length) return '<div class="bz-empty sm">미결 이슈가 없습니다</div>';
    return `<table class="cap-t"><thead><tr><th>발생일</th>${showTab ? '<th>구분</th>' : ''}<th>프로젝트 · TYPE</th><th>이슈 내용</th><th>원인</th><th>세부귀책</th><th>담당자</th><th>조치 예정일</th><th>상태</th><th>최근 조치</th></tr></thead><tbody>${L.map(r => `<tr><td>${md(r.date)}</td>${showTab ? `<td>${TABN[r.tab]}</td>` : ''}<td><b>${esc(r.project)}</b><small>${esc(r.type)}</small></td><td>${esc(r.content)}${partOf(r) ? `<small>${esc(partOf(r))}</small>` : ''}</td><td>${esc(r.cause)}</td><td>${esc(r.blame)}</td><td>${esc(r.owner)}</td><td>${r.due ? md(r.due) : '미정'}</td><td><span class="pill ${ST[r.sk][1]}">${esc(r.stLabel)}</span></td><td>${esc(r.last)}</td></tr>`).join('')}</tbody></table>`;
  }
  function capHTML(t) {
    const live = r => r.open && !r.shipped;
    if (t === '1' || t === '2' || t === '3') {
      const m = plantModel(t); let cards = '';
      const one = s => { const p = m.by[s]; return p ? cardHTML(p, s, m.info(p), true) : `<div class="bz-card empty"><span class="no">${slotNo(t, s)}</span><span>빈 칸</span></div>`; };
      m.eq.forEach(s => { cards += one(s); });
      let rb = ''; m.rs.forEach(s => { rb += one(s); });
      return plantStats(m) + legend() + `<section class="bz-cards g${t}">${cards}</section>` + (rb ? `<h3 class="bz-zone">로봇 배치존 <span>${m.pr} / ${m.nr}칸</span></h3><section class="bz-cards g${t}">${rb}</section>` : '');
    }
    if (t === 'in') { const all = rows().filter(r => r.tab === 'in'), o = stats(all); return `<section class="bz-stats"><div class="stat"><div class="k">미결 이슈</div><div class="v">${o.open}</div></div><div class="stat ${o.delay ? 'bad' : ''}"><div class="k">지연</div><div class="v">${o.delay}</div></div><div class="stat"><div class="k">이번 주 신규</div><div class="v">${o.wNew}</div></div><div class="stat"><div class="k">이번 주 완료</div><div class="v grn">${o.wDone}</div></div></section>` + capIssueTable(all.filter(live)); }
    const all = rows();
    return `<section class="bz-kpis">${['1', '2', '3', 'in'].map(k => kpiCard(k, all.filter(r => r.tab === k))).join('')}</section>${legend()}<h3 class="cap-sub">미결 이슈 ${all.filter(live).length}건</h3>` + capIssueTable(all.filter(live), true);
  }
  async function capture(t) {
    toast('캡처 이미지를 만드는 중…');
    const name = t === 'all' ? '통합' : TABN[t];
    const host = $('#capHost'); const n = new Date();
    host.innerHTML = `<div class="cap" id="capEl"><div class="cap-h"><b>비즈타워 · ${name}</b><span>${ymd(n)} ${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')} 기준 · 출하 장비 제외</span></div>${capHTML(t)}</div>`;
    const el = $('#capEl');
    const blobP = (async () => {
      await loadH2I(); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 60)));
      await within(document.fonts.ready, 5000); const fontEmbedCSS = await within(pageFontCSS(), 8000, '');
      const cv = await htmlToImage.toCanvas(el, { fontEmbedCSS, pixelRatio: 2, backgroundColor: getComputedStyle(document.body).backgroundColor || '#f4f5f7', width: el.offsetWidth, height: el.scrollHeight });
      return await new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('이미지 생성 실패'))), 'image/png'));
    })();
    const dl = b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `비즈타워_${name}_${ymd(n).replace(/-/g, '').slice(2)}.png`; document.body.appendChild(a); a.click(); a.remove(); };
    let p; try { p = navigator.clipboard && window.ClipboardItem ? navigator.clipboard.write([new ClipboardItem({ 'image/png': blobP })]) : Promise.reject(new Error('x')); } catch (e) { p = Promise.reject(e); }
    await p.then(() => toast(`${name} 화면이 클립보드에 복사되었습니다 (Ctrl+V)`))
      .catch(() => blobP.then(b => { dl(b); toast('클립보드 복사가 막혀 PNG 파일로 저장했습니다'); }).catch(e => toast('캡처 실패: ' + e.message, true)))
      .finally(() => { host.innerHTML = ''; });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-cap]'); if (!b) return;
    const t = b.dataset.cap;
    if (t !== 'all') { capture(t); return; }
    open2('화면 캡처', `<p class="bz-hint">캡처할 화면을 고르세요. 잘림 없이 한 장의 이미지로 만듭니다.</p><div class="bz-capc">${[['1', '1공장'], ['2', '2공장'], ['3', '3공장'], ['in', '수입검사'], ['all', '통합 (요약 + 미결 이슈 목록)']].map(([k, l]) => `<button class="btn" data-capgo="${k}">${l}</button>`).join('')}</div><div class="bz-row end"><button class="btn" data-x>닫기</button></div>`);
    $$('[data-capgo]', $('#m2Body')).forEach(x => x.onclick = () => { const k = x.dataset.capgo; close2(true); capture(k); });
  });
  // ===================== misc =====================
  let toastT;
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, err ? 4200 : 2600); }
  async function load(manual) {
    const seen = applied, no = (load.n = (load.n || 0) + 1);
    try {
      const j = await apiGet({});
      if (seen === applied && no > (load.used || 0)) { load.used = no; setData(j); } // otherwise a save was confirmed (or a newer read arrived) meanwhile
      else if (seen !== applied && !SQ.count()) { clearTimeout(S.reloadT); S.reloadT = setTimeout(() => load(false), 300); }
      if (manual) toast('새로 불러왔습니다');
      $('#banner').hidden = true;
    } catch (e) { $('#banner').hidden = false; $('#banner').textContent = '데이터를 불러오지 못했습니다: ' + e.message; setSync(); }
  }
  setInterval(() => { if ($('#overlay').hidden && $('#overlay2').hidden && !S.busy && !SQ.count() && document.visibilityState === 'visible') load(false); }, 5 * 60 * 1000);
  $('#bzQueue').addEventListener('click', () => SQ.open());

  // ===================== demo backend (?demo=1) =====================
  const Demo = (() => {
    const t = new Date(); const today = ymd(t); const dd = n => { const d = new Date(t); d.setDate(d.getDate() + n); return ymd(d); };
    const db = {
      refs: [['RD-SH-01-034', '24CH DSP', dd(40)], ['IT98-004', 'IT98-LINK-S', dd(20)], ['ECP370', 'MAP-BN', dd(25)], ['ECP369', 'MAP-BN', dd(25)], ['ECP373', 'AP4-L-GW', dd(30)], ['TF01-014 EFEM', '8CH-L3 EFEM', dd(60)], ['ECP378', 'MAP4', dd(14)], ['XX44-129', '8CH ST250-L3', dd(9)], ['ECP345', 'MAP4', dd(-3)], ['CC04-157', '12CH-L3', dd(18)], ['MISC-AP4 #7', 'AP4-L-GW', dd(33)], ['GY03-018', '12CH-L3', dd(50)], ['ECP379', 'MAP4-BN', dd(45)], ['ECP349', 'AP4-L-GW', dd(12)]].map(([name, type, ship]) => ({ name, type, ship })),
      projects: [], issues: [], actions: [], photos: [], users: ['곽승범', '이우진', '김나현'], n: 1,
    };
    [['RD-SH-01-034', '1', 1], ['IT98-004', '1', 2], ['ECP370', '1', 3], ['ECP369', '1', 4], ['ECP373', '1', 5], ['TF01-014 EFEM', '1', 6], ['ECP345', '1', 7], ['CC04-157', '2', 1], ['MISC-AP4 #7', '2', 2], ['GY03-018', '3', 1]].forEach(([name, plant, slot]) => db.projects.push({ id: 'P' + db.n++, name, plant, slot, shipMode: '' }));
    const iss = (src, tab, date, project, content, cause, blame, owner, due, status) => { const id = 'I' + db.n++; db.issues.push({ id, src, srcNo: src === 'manual' ? '' : String(4000 + db.n), tab, date, project, type: (db.refs.find(r => r.name === project) || {}).type || '', content, cause, blame, owner, srcAction: src === 'manual' ? '' : '업체반출', due, doneAt: status === '완료' ? date : '', status }); db.actions.push({ id: 'A' + db.n++, issueId: id, at: date + ' 09:30', by: src === 'manual' ? '곽승범' : '자동 연동', text: src === 'manual' ? '이슈 등록' : '부적합 관리대장에서 등록', status: '미조치' }); return id; };
    const a1 = iss('io', '1', dd(-1), 'RD-SH-01-034', 'STOCKER LED CABLE 길이 부족, 배선 경로 재설계 필요', '전장설계불량', '전장설계', '곽승범', dd(1), '조치중');
    db.actions.push({ id: 'A' + db.n++, issueId: a1, at: today + ' 14:20', by: '곽승범', text: '전장설계 회신: 케이블 사양 2.0m로 변경, 신규 케이블 입고 예정', status: '조치중' });
    iss('io', '1', dd(-8), 'RD-SH-01-034', 'CABLE COVER 설계 누락 (재발주)', '기구설계불량', '기구설계', '곽승범', dd(-2), '미조치');
    iss('qa', '1', dd(-6), 'IT98-004', 'VACUUM END EFFECTOR 본딩 불량', '업체불량', '제이케이티', '이우진', dd(-2), '조치중');
    iss('io', '1', dd(-7), 'ECP370', 'Z AXIS COVER 찍힘', '업체불량', 'VP시스템', '곽승범', dd(1), '조치중');
    iss('io', '1', dd(-7), 'ECP370', 'ROBOT BODY MOTOR COVER 형상 불량', '업체불량', 'VP시스템', '곽승범', '', '미조치');
    iss('qa', '1', dd(-8), 'ECP373', 'Arm Motor Tension Block 홀 불량', '업체불량', '우신테크', '김나현', dd(-1), '미조치');
    iss('io', '1', dd(-2), 'TF01-014 EFEM', 'FFU HOLDER 4 홀 가공 불량', '업체불량', '알파테크', '이우진', '', '미조치');
    iss('io', '1', dd(-20), 'ECP369', 'SIDE COVER 도장 불량', '업체불량', '알파테크', '이우진', dd(-15), '완료');
    iss('qa', '2', dd(-2), 'CC04-157', 'PROCESS DOOR PART 홀 위치 불량', '업체불량', '유성아크릴', '김나현', dd(-1), '미조치');
    iss('qa', '2', dd(-9), 'MISC-AP4 #7', 'FLAT CABLE BRKT 외관 손상', '제조불량', '제조2팀', '김나현', dd(2), '미조치');
    iss('qa', '3', dd(-3), 'GY03-018', 'Z축 30% 구동 시 소음', '기타불량', 'N/A', '김정식', dd(5), '보류');
    iss('manual', 'in', dd(-1), 'ECP379', 'UTILITY BOX WINDOW 탭 가공 누락', '업체불량', '유성아크릴', '이우진', dd(2), '미조치');
    iss('manual', 'in', dd(-2), 'ECP349', 'SIDE MIDDLE DOOR_R 도장 불량', '업체불량', '알파테크', '김나현', dd(-1), '조치중');
    const lists = { causes: ['제조불량', '기구설계불량', '전장설계불량', '제어설계불량', '업체불량', '기타불량'], blames: { 제조불량: ['기구', '전장', '제조1팀', '제조2팀'], 기구설계불량: ['기구설계'], 전장설계불량: ['전장설계'], 제어설계불량: ['제어설계'], 업체불량: ['알파테크', 'VP시스템', '유성아크릴', '제이케이티', '우신테크'], 기타불량: [] } };
    const BL = [{ s: 1, name: 'MISC-12CH PROCESS #7', type: '12CH PROCESS', ship: '2027-05-10' }, { s: 1, name: '18CH #11', type: '18CH', ship: '' }, { s: 2, name: 'YB81-007', type: '8CH-L3', ship: '2025-12-26' }, { s: 2, name: 'HH-CICEM-SH61', type: 'ROBOT', ship: '2021-09-10' }];
    const boot = () => {
      const pc = {}; db.photos.forEach(p => { pc['n:' + p.issueId] = (pc['n:' + p.issueId] || 0) + 1; pc[p.actionId || 'i:' + p.issueId] = (pc[p.actionId || 'i:' + p.issueId] || 0) + 1; });
      return JSON.parse(JSON.stringify({ ok: true, projects: db.projects.map(p => { const r = db.refs.concat(BL).find(x => x.name === p.name) || {}; const auto = !!(r.ship && r.ship < today), op = db.issues.some(i => !i.deleted && i.project === p.name && i.status !== '완료'); return Object.assign({}, p, { type: r.type || p.type, ship: r.ship || '', shipped: p.shipMode === 'ship' || (p.shipMode !== 'active' && auto && !op), autoShip: auto }); }),
        issues: db.issues.filter(i => !i.deleted).map(i => Object.assign({}, i, { photos: pc['n:' + i.id] || 0 })), actions: db.actions.map(a => Object.assign({}, a, { photos: pc[a.id] || 0 })), refs: db.refs, lists, users: db.users.slice(), slots: { 1: 15, 2: 6, 3: 15 }, robots: { 1: 5 }, extras: db.extras || {}, statuses: ['미조치', '조치중', '완료', '보류'], keyRequired: false, syncedAt: today + ' 15:00', today, serverTime: today }));
    };
    const now = () => { const d = new Date(); return ymd(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    const addPh = (issueId, actionId, ps) => (ps || []).forEach(p => db.photos.push({ id: 'PH' + db.n++, issueId, actionId, name: p.name, thumb: p.thumb, data: p.data }));
    return {
      async get(p) {
        if (p.action === 'backlog') return { ok: true, srcs: ['SYSTEM', '편성대기', 'HISTORY'], at: today, rows: db.refs.map(r => [0, r.name, r.type, r.ship, '성남', '양산']).concat(BL.map(r => [r.s, r.name, r.type, r.ship, '', ''])) };
        if (p.action === 'photos') return { ok: true, photos: db.photos.filter(x => x.issueId === p.issueId).map(x => ({ id: x.id, actionId: x.actionId, name: x.name, thumb: x.thumb })) };
        if (p.action === 'photo') { const x = db.photos.find(y => y.id === p.id); const m = x.data.match(/^data:([^;]+);base64,(.*)$/); return { ok: true, name: x.name, mime: m[1], data: m[2] }; }
        return boot();
      },
      async batch(list) { // like the server: in order, each opId once
        const results = []; this._seen = this._seen || new Set();
        for (const b of list) { if (!this._seen.has(b.opId)) { await this.post(b); this._seen.add(b.opId); } results.push({ opId: b.opId, ok: true }); }
        return { ok: true, results };
      },
      async post(b) {
        const P = db.projects, I = db.issues;
        if (b.action === 'checkKey') return { ok: true };
        await new Promise(r => setTimeout(r, 300)); // like a slow server
        if (b.action === 'assign') { const ref = db.refs.find(r => r.name === b.name); let p = P.find(x => x.name === b.name); let slot = b.slot || null; if (!slot) { for (let s = 1; s <= ({ 1: 15, 2: 6, 3: 15 })[b.plant]; s++) if (!P.some(x => x.plant === b.plant && x.slot === s)) { slot = s; break; } } const occ = P.find(x => x.plant === b.plant && x.slot === slot && x.name !== b.name && slot); if (occ) { occ.plant = ''; occ.slot = null; } if (!p) { p = { id: b.cid || 'P' + db.n++, name: b.name, type: b.type || '', shipMode: '' }; P.push(p); } if (!p.plant) p.shipMode = b.ship && b.ship < today ? 'active' : ''; p.plant = b.plant; p.slot = slot; await new Promise(r => setTimeout(r, 400)); return Object.assign(boot(), { syncSoon: true }); }
        if (b.action === 'unassign') { const p = P.find(x => x.id === b.id); p.plant = ''; p.slot = null; }
        if (b.action === 'moveSlot') { const p = P.find(x => x.id === b.id); const o = P.find(x => x.plant === p.plant && x.slot === b.slot && x !== p); if (o) o.slot = p.slot; p.slot = b.slot; }
        if (b.action === 'addSlot') db.extras = Object.assign({}, db.extras, { [b.plant]: b.slot - EX });
        if (b.action === 'delSlot') db.extras = Object.assign({}, db.extras, { [b.plant]: b.slot - EX - 1 });
        if (b.action === 'setShip') { P.find(x => x.id === b.id).shipMode = b.mode; }
        if (b.action === 'saveIssue') { const f = b.issue; if (f.id) { const i = I.find(x => x.id === f.id); const prev = i.status; Object.keys(f).forEach(k => { if (k !== 'id') i[k] = f[k]; }); if (f.status === '완료' && !i.doneAt) i.doneAt = today; if (f.status && f.status !== prev) db.actions.push({ id: 'A' + db.n++, issueId: i.id, at: now(), by: b.user, text: '상태 변경: ' + prev + ' → ' + f.status, status: f.status }); } else { const id = f.cid || 'I' + db.n++; I.push(Object.assign({ id, src: 'manual', srcNo: '', status: '미조치', doneAt: '', srcAction: '' }, f)); const aid = b.acid || 'A' + db.n++; db.actions.push({ id: aid, issueId: id, at: now(), by: b.user, text: '이슈 등록 (' + TABN[f.tab] + ')', status: '미조치' }); addPh(id, aid, b.photos); } }
        if (b.action === 'deleteIssue') I.find(x => x.id === b.id).deleted = true;
        if (b.action === 'addAction') { const i = I.find(x => x.id === b.issueId); const id = b.cid || 'A' + db.n++; let text = b.text; if (b.status && b.status !== i.status) { text = (text ? text + '\n' : '') + '상태 변경: ' + i.status + ' → ' + b.status; i.status = b.status; if (b.status === '완료') i.doneAt = today; } db.actions.push({ id, issueId: i.id, at: now(), by: b.user, text, status: b.status || '' }); addPh(i.id, id, b.photos); }
        if (b.action === 'addUser' && !db.users.includes(b.name)) db.users.push(b.name);
        if (b.action === 'removeUser') db.users = db.users.filter(u => u !== b.name);
        if (b.action === 'deleteAction') { db.actions = db.actions.filter(a => a.id !== b.id); db.photos = db.photos.filter(p => p.actionId !== b.id); }
        return boot();
      },
    };
  })();

  // ===================== start =====================
  renderWs(); renderUser(); render(); showQueue(); (async () => { while (!S.data) { await load(false); if (!S.data) await new Promise(r => setTimeout(r, 5000)); } SQ.start(); })();
})();
