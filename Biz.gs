/**
 * 비즈타워 (ws=biz) — 성남 프로젝트 장비별 이슈 · 조치현황
 * Called from Code.gs doGet/doPost (ws === 'biz') and autoSyncNcr (hourly).
 * Own DB spreadsheet (Script Property BIZ_DB_ID, created on first use); password = WRITE_KEY (품질).
 * Projects: every BACKLOG project (SYSTEM + SYSTEM편성대기 + HISTORY) or a typed name; rows whose 사업장 contains 성남 are listed first.
 * Issues: synced one-way for projects placed in 1·2·3공장 from 수입/공정 부적합 + 품질검수(제조) 부적합 (one tab for all years since 2026)
 *   (rows whose 조치사항 is 자체처리 / 정상진행 are skipped); 수입검사 issues are typed on the site.
 * Shipped: ship date passed AND no open issue left (or 수동 출하); equipment with open issues stays on the board.
 */
const BIZ_SITE_TEXT = '성남';
const BIZ_SKIP_ACTIONS = ['자체처리', '정상진행'];
const BIZ_STATUSES = ['미조치', '조치중', '완료', '보류'];
const BIZ_TABS = { '1': '1공장', '2': '2공장', '3': '3공장', in: '수입검사' };
const BIZ_SLOTS = { '1': 15, '2': 6, '3': 15 };
const BIZ_ROBOT = { '1': 5 }; // 로봇 배치존: numbered after the equipment slots (1공장 16-20 = 로봇 1-5)
const bizSlotMax_ = (plant) => (BIZ_SLOTS[plant] || 0) + (BIZ_ROBOT[plant] || 0);
// slots added on the site (칸 추가): stored as 101, 102 … (base and robot numbers never move), shown after the base slots; count per plant in Script Property BIZ_EXTRA_SLOTS
const BIZ_EX = 100, BIZ_EX_MAX = 15;
function bizExtra_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('BIZ_EXTRA_SLOTS') || '{}') || {}; } catch (_) { return {}; } }
const bizSlotOk_ = (plant, s) => s >= 1 && s % 1 === 0 && (s <= bizSlotMax_(plant) || (s > BIZ_EX && s <= BIZ_EX + (bizExtra_()[plant] || 0)));
const bizSlotName_ = (plant, s) => (Number(s) > BIZ_EX ? BIZ_SLOTS[plant] + Number(s) - BIZ_EX + '번' : Number(s) > BIZ_SLOTS[plant] ? '로봇 ' + (s - BIZ_SLOTS[plant]) + '번' : s + '번');
const BIZ_PHOTO_MAX = 3 * 1024 * 1024;
const BIZ_SHEETS = {
  BizProjects: ['id', 'name', 'type', 'plant', 'slot', 'shipMode', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'],
  BizIssues: ['id', 'src', 'srcNo', 'tab', 'date', 'project', 'type', 'content', 'cause', 'blame', 'owner', 'srcAction', 'due', 'doneAt', 'status', 'deleted', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'srcOwner', 'item', 'partNo'], // deleted: user / auto (자체처리·정상진행) / gone (left the sheet); srcOwner: 담당자 in the sheet at the last sync; item / partNo: 품명 / 품번
  BizActions: ['id', 'issueId', 'at', 'by', 'text', 'status'],
  BizPhotos: ['id', 'issueId', 'actionId', 'fileId', 'name', 'size', 'thumb', 'at', 'by'],
  BizHistory: ['at', 'by', 'action', 'detail'],
  BizUsers: ['name', 'addedAt', 'addedBy'],
  BizRefs: ['name', 'type', 'ship'],
  BizBacklog: ['src', 'name', 'type', 'ship', 'site', 'cat'],
};
// source sheets: the gid tab keeps collecting every year whatever its name is; a separate '… (YYYY)' tab is read too. Fields located by header text
const BIZ_SRC = [
  { key: 'io', label: '수입/공정', gid: 638838738, re: /^수입\/공정 부적합 \((\d{4})\)$/ },
  { key: 'qa', label: '품질검수(제조)', gid: 8180077, re: /^품질검수\(제조\) 부적합 \((\d{4})\)$/ },
];

// ---------- DB ----------
let BIZ_DB_ = null;
function bizDb_() {
  if (BIZ_DB_) return BIZ_DB_;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('BIZ_DB_ID');
  if (id) return (BIZ_DB_ = openDb_(id)); // never replaced by an empty DB (Code.gs)
  BIZ_DB_ = SpreadsheetApp.create('비즈타워 이슈현황 DB');
  props.setProperty('BIZ_DB_ID', BIZ_DB_.getId());
  Object.keys(BIZ_SHEETS).forEach(n => bizSheet_(n));
  const def = BIZ_DB_.getSheetByName('Sheet1') || BIZ_DB_.getSheetByName('시트1');
  if (def && BIZ_DB_.getSheets().length > 1) BIZ_DB_.deleteSheet(def);
  return BIZ_DB_;
}
let BIZ_HEAD_OK_ = false;
function bizSheet_(name) {
  const ss = bizDb_();
  let sh = ss.getSheetByName(name);
  if (sh && name === 'BizIssues' && !BIZ_HEAD_OK_) { // before v85: no srcOwner column, before v88: no item / partNo columns
    const h = BIZ_SHEETS.BizIssues; BIZ_HEAD_OK_ = true;
    if (sh.getMaxColumns() < h.length) sh.insertColumnsAfter(sh.getMaxColumns(), h.length - sh.getMaxColumns());
    if (String(sh.getRange(1, h.length).getValue()) !== h[h.length - 1]) sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
  }
  if (!sh) {
    sh = ss.insertSheet(name);
    const h = BIZ_SHEETS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, sh.getMaxRows(), h.length).setNumberFormat('@');
  }
  return sh;
}
function bizRead_(name) {
  const vals = bizSheet_(name).getDataRange().getValues();
  const head = vals.shift() || [];
  return vals.map((r, i) => { const o = { _row: i + 2 }; head.forEach((h, j) => { o[h] = r[j] instanceof Date ? fmtDate_(r[j]) : String(r[j] === null || r[j] === undefined ? '' : r[j]); }); return o; });
}
function bizStr_(arr) { return arr.map(v => (v === null || v === undefined) ? '' : String(v)); }
function bizAppend_(name, rows) {
  if (!rows.length) return;
  const sh = bizSheet_(name);
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows.map(bizStr_));
}
function bizSetRow_(name, row, obj) {
  const h = BIZ_SHEETS[name];
  bizSheet_(name).getRange(row, 1, 1, h.length).setNumberFormat('@').setValues([bizStr_(h.map(k => obj[k]))]);
}
function bizId_(p) { return p + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + Math.floor(Math.random() * 900 + 100); }
// ids made in the browser (optimistic UI): prefix + [0-9a-z]; otherwise a server id
function bizCid_(cid, p) { const s = String(cid || ''); return new RegExp('^' + p + '[0-9a-z]{6,40}$').test(s) ? s : bizId_(p); }
function bizHist_(by, action, detail) { bizAppend_('BizHistory', [[now_(), by || '', action, detail || '']]); }
const bizNorm_ = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();
function bizToday_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'); }

// ---------- reference: whole BACKLOG (SYSTEM + SYSTEM편성대기 + HISTORY, every year) ----------
// The BACKLOG file is slow to open, so pages read a copy (sheet BizBacklog) refreshed hourly by bizAutoSync_ or by 목록 새로고침.
const BACKLOG_SRCS = ['SYSTEM', '편성대기', 'HISTORY'];
let BACKLOG_ = null;
function backlog_(refresh, noBuild) {
  if (BACKLOG_ && !refresh) return BACKLOG_;
  if (!refresh) {
    const hit = backlogCacheGet_(); if (hit) return (BACKLOG_ = hit);
    const sh = bizSheet_('BizBacklog'), n = sh.getLastRow() - 1;
    if (n > 0) {
      BACKLOG_ = sh.getRange(2, 1, n, 6).getValues().map(r => ({ src: String(r[0]), name: String(r[1]), type: String(r[2]), ship: String(r[3]), site: String(r[4]), cat: String(r[5]) })).filter(r => r.name);
      backlogCachePut_(BACKLOG_); return BACKLOG_;
    }
    if (noBuild) return [];
  }
  const rows = backlogRead_();
  const sh = bizSheet_('BizBacklog'), old = sh.getLastRow() - 1;
  const need = rows.length + 1 - sh.getMaxRows(); if (need > 0) sh.insertRowsAfter(sh.getMaxRows(), need);
  if (rows.length) sh.getRange(2, 1, rows.length, 6).setNumberFormat('@').setValues(rows.map(r => [r.src, r.name, r.type, r.ship, r.site, r.cat]));
  if (old > rows.length) sh.getRange(rows.length + 2, 1, old - rows.length, 6).clearContent();
  PropertiesService.getScriptProperties().setProperty('BIZ_BACKLOG_AT', now_());
  backlogCachePut_(rows);
  return (BACKLOG_ = rows);
}
// Sheets API (Apps Script 서비스 'Sheets'): reads values without opening the file, which can run past the 6-minute limit
function backlogRead_() {
  const get = (ranges) => Sheets.Spreadsheets.Values.batchGet(REF_SPREADSHEET_ID, { ranges: ranges, majorDimension: 'COLUMNS' }).valueRanges;
  const tabs = Sheets.Spreadsheets.get(REF_SPREADSHEET_ID, { fields: 'sheets.properties(sheetId,title)' }).sheets.map(s => s.properties);
  const sys = tabs.find(t => t.title === REF_SHEET_NAME) || tabs.find(t => t.sheetId === REF_SHEET_GID);
  if (!sys) throw new Error('참조 시트(' + REF_SHEET_NAME + ')를 찾을 수 없습니다.');
  const list = [[BACKLOG_SRCS[0], sys.title]].concat(tabs.filter(t => t.title === 'SYSTEM편성대기').map(t => [BACKLOG_SRCS[1], t.title]), tabs.filter(t => /^HISTORY\b/.test(t.title)).map(t => [BACKLOG_SRCS[2], t.title]));
  const norm = v => String(v || '').replace(/\s+/g, ' ').trim().toUpperCase();
  const q = t => "'" + t.replace(/'/g, "''") + "'!";
  const letter = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const KEYS = ['PROJECT NO.', 'TYPE', 'FACTORY OUT DATE', '사업장', '개발/양산'];
  const jobs = [], ranges = [];
  get(list.map(x => q(x[1]) + '1:10')).forEach((vr, t) => {
    const cols = vr.values || [], src = list[t][0]; let hr = -1, at = [];
    for (let i = 0; i < 10 && hr < 0; i++) { const row = cols.map(c => norm(c[i])); at = KEYS.map(k => row.indexOf(k)); if (at[0] >= 0 && at[1] >= 0) hr = i; }
    if (hr < 0) { if (src === BACKLOG_SRCS[0]) throw new Error('참조 시트에서 "PROJECT NO." / "TYPE" 헤더를 찾을 수 없습니다.'); return; }
    if (at[4] < 0 && src !== BACKLOG_SRCS[2]) at[4] = DEV_REF_COL - 1;
    jobs.push({ src: src, at: at.map(c => { if (c < 0) return -1; ranges.push(q(list[t][1]) + letter(c) + (hr + 2) + ':' + letter(c)); return ranges.length - 1; }) });
  });
  const data = get(ranges).map(r => (r.values && r.values[0]) || []);
  const seen = {}, rows = [];
  jobs.forEach(j => {
    const v = (k, i) => (j.at[k] < 0 ? '' : String(data[j.at[k]][i] || '').trim());
    data[j.at[0]].forEach((_, i) => {
      const name = v(0, i); if (!name || seen[name]) return; // same name in several tabs: SYSTEM > 편성대기 > HISTORY
      seen[name] = 1;
      rows.push({ src: j.src, name: name, type: v(1, i).replace(/\s*\n\s*/g, ' '), ship: bizDate_(v(2, i)), site: v(3, i), cat: v(4, i) });
    });
  });
  return rows;
}
// CacheService holds 100 KB per key: the list is split into parts
function backlogCachePut_(rows) {
  try {
    const s = JSON.stringify(rows), id = String(Date.now()), size = 30000, m = {}; let k = 0;
    for (let i = 0; i < s.length; i += size) m['BL_' + id + '_' + (k++)] = s.slice(i, i + size);
    const c = CacheService.getScriptCache(); c.putAll(m, 21600); c.put('BL_head', id + '|' + k, 21600);
  } catch (_) { /* sheet copy is used instead */ }
}
function backlogCacheGet_() {
  try {
    const c = CacheService.getScriptCache(), hd = c.get('BL_head'); if (!hd) return null;
    const id = hd.split('|')[0], n = Number(hd.split('|')[1]), keys = [];
    for (let i = 0; i < n; i++) keys.push('BL_' + id + '_' + i);
    const m = c.getAll(keys); if (!keys.every(k => m[k])) return null;
    return JSON.parse(keys.map(k => m[k]).join(''));
  } catch (_) { return null; }
}
function backlogOut_(refresh) {
  const rows = backlog_(refresh);
  return { srcs: BACKLOG_SRCS, rows: rows.map(r => [BACKLOG_SRCS.indexOf(r.src), r.name, r.type, r.ship, r.site, r.cat]), at: PropertiesService.getScriptProperties().getProperty('BIZ_BACKLOG_AT') || '' };
}

// ---------- reference: 성남 projects (SYSTEM + 편성대기) ----------
function bizRefRows_(refresh) {
  const all = backlog_(refresh, true);
  if (all.length) return all.filter(r => r.src !== BACKLOG_SRCS[2] && r.site.indexOf(BIZ_SITE_TEXT) >= 0).map(r => ({ name: r.name, type: r.type, ship: r.ship }));
  const snap = bizSheet_('BizRefs'); // copy made before v81, until the first BACKLOG copy exists
  return snap.getLastRow() < 2 ? [] : snap.getRange(2, 1, snap.getLastRow() - 1, 3).getValues().map(r => ({ name: String(r[0]), type: String(r[1]), ship: String(r[2]) })).filter(r => r.name);
}
// '2026-09-16', '26-09-16', '2026. 9. 16', '09/16' -> 'yyyy-MM-dd' (year fallback = given year)
function bizDate_(v, year) {
  const s = String(v || '').trim(); if (!s) return '';
  let m = s.match(/^(\d{2,4})[-./\s]+(\d{1,2})[-./\s]+(\d{1,2})/);
  if (m) { const y = m[1].length === 2 ? '20' + m[1] : m[1]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); }
  m = s.match(/^(\d{1,2})\s*[/.\-월]\s*(\d{1,2})/);
  if (m && year) return year + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return '';
}

// ---------- dropdowns: 참조(YYYY) AE 6.1 대분류 / 6.3 귀책 (대분류 -> 세부귀책) ----------
function bizLists_(refresh) {
  const cache = CacheService.getScriptCache();
  if (!refresh) {
    const hit = cache.get('BIZ_lists1') || PropertiesService.getScriptProperties().getProperty('BIZ_LISTS'); // property = last copy (no wait on the big 관리대장 file)
    if (hit) return JSON.parse(hit);
  }
  const ss = SpreadsheetApp.openById(NCR_SPREADSHEET_ID);
  const sh = bizNewest_(ss, /^참조\((\d{4})\)$/);
  const out = { causes: [], blames: {} };
  if (!sh) return out;
  const last = sh.getLastRow(); if (last < 2) return out;
  const v = sh.getRange(1, 31, last, 2).getDisplayValues(); // AE:AF
  let mode = '';
  v.forEach(r => {
    const a = String(r[0] || '').trim(), b = String(r[1] || '').trim();
    if (/^6\.1/.test(a)) { mode = 'c'; return; }
    if (/^6\.3/.test(a)) { mode = 'b'; return; }
    if (/^6\.\d/.test(a)) { mode = ''; return; }
    if (!a || a === '대분류') return;
    if (mode === 'c' && out.causes.indexOf(a) < 0) out.causes.push(a);
    if (mode === 'b' && b) { (out.blames[a] = out.blames[a] || []); if (out.blames[a].indexOf(b) < 0) out.blames[a].push(b); }
  });
  try { cache.put('BIZ_lists1', JSON.stringify(out), 21600); if (out.causes.length) PropertiesService.getScriptProperties().setProperty('BIZ_LISTS', JSON.stringify(out)); } catch (_) { /* ignore */ }
  return out;
}
function bizNewest_(ss, re) {
  let best = null, by = 0;
  ss.getSheets().forEach(s => { const m = s.getName().match(re); if (m && Number(m[1]) > by) { by = Number(m[1]); best = s; } });
  return best;
}

// ---------- HTTP ----------
function bizGet_(p) {
  switch (p.action) {
    case 'refRows': return { ok: true, rows: bizRefRows_(p.refresh === '1') };
    case 'backlog': return Object.assign({ ok: true }, backlogOut_(p.refresh === '1'));
    case 'photos': return { ok: true, photos: bizRead_('BizPhotos').filter(r => r.issueId === String(p.issueId)).map(r => ({ id: r.id, actionId: r.actionId, name: r.name, thumb: r.thumb, at: r.at, by: r.by })) };
    case 'photo': {
      const r = bizRead_('BizPhotos').filter(x => x.id === String(p.id))[0];
      if (!r || !r.fileId) throw new Error('사진을 찾을 수 없습니다.');
      const blob = DriveApp.getFileById(r.fileId).getBlob();
      return { ok: true, name: r.name, mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
    }
    default: return Object.assign({ ok: true }, bizBoot_());
  }
}
function bizPost_(b, lock) {
  const k = PropertiesService.getScriptProperties().getProperty('WRITE_KEY');
  const auth = o => tryKey_('qa', o.key, k); // Code.gs
  if (b.action === 'batch') return { ok: true, results: runOps_(b.ops, lock, o => { auth(o); return bizAct_(o); }) }; // save queue (queue.js)
  auth(b);
  if (b.action === 'checkKey') return { ok: true };
  if (b.action === 'sync') { const src = bizReadAll_(); lock_(lock); bizSync_({ user: b.user, src: src }); SpreadsheetApp.flush(); lock.releaseLock(); return Object.assign({ ok: true }, bizBoot_()); }
  lock_(lock);
  const r = bizAct_(b);
  SpreadsheetApp.flush(); lock.releaseLock();
  if (!b.v2) return Object.assign({ ok: true }, bizBoot_(), r || {}); // older page (v77) expects the full data
  return Object.assign({ ok: true }, r || {}); // v2 page: small reply; it applies changes itself and reloads in the background
}
function bizAct_(b) {
  let r;
  switch (b.action) {
    case 'assign': r = bizAssign_(b); break;
    case 'unassign': r = bizUnassign_(b); break;
    case 'setShip': r = bizSetShip_(b); break;
    case 'moveSlot': r = bizMoveSlot_(b); break;
    case 'addSlot': r = bizAddSlot_(b); break;
    case 'delSlot': r = bizDelSlot_(b); break;
    case 'saveIssue': r = bizSaveIssue_(b); break;
    case 'deleteIssue': r = bizDeleteIssue_(b); break;
    case 'addAction': r = bizAddAction_(b); break;
    case 'deleteAction': r = bizDeleteAction_(b); break;
    case 'addUser': r = bizAddUser_(b); break;
    case 'removeUser': r = bizRemoveUser_(b); break;
    default: throw new Error('Unknown action');
  }
  return r || {};
}

// ---------- users (비즈타워 own list; first use copies the 트랙 list once) ----------
function bizUsers_() {
  const sh = bizSheet_('BizUsers');
  const props = PropertiesService.getScriptProperties();
  if (sh.getLastRow() < 2 && !props.getProperty('BIZ_USERS_SEEDED')) {
    props.setProperty('BIZ_USERS_SEEDED', '1');
    try { const id = props.getProperty('DB_ID'); const ush = id && SpreadsheetApp.openById(id).getSheetByName('Users'); if (ush) { const t = now_(); const rows = ush.getDataRange().getValues().slice(1).map(r => String(r[0] || '').trim()).filter(Boolean).map(n => [n, t, 'copy']); bizAppend_('BizUsers', rows); } } catch (_) { /* optional */ }
  }
  return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0] || '').trim()).filter(Boolean);
}
function bizAddUser_(b) {
  const name = String(b.name || '').trim().slice(0, 30);
  if (!name) throw new Error('이름을 입력하세요.');
  if (bizUsers_().indexOf(name) < 0) bizAppend_('BizUsers', [[name, now_(), b.user || '']]);
  return {};
}
function bizRemoveUser_(b) {
  const sh = bizSheet_('BizUsers'); const name = String(b.name || '').trim();
  const row = bizRead_('BizUsers').filter(r => r.name === name)[0];
  if (row) sh.deleteRow(row._row);
  return {};
}

function bizBoot_() {
  const refs = bizRefRows_(false);
  const refMap = {}; refs.concat(backlog_(false, true)).forEach(r => { if (!refMap[r.name]) refMap[r.name] = r; });
  const today = bizToday_();
  const list = bizRead_('BizIssues').filter(i => !i.deleted);
  const open = {}; list.forEach(i => { if (i.status !== '완료') open[i.project] = 1; }); // projects with an open issue (수입검사 included)
  const projects = bizRead_('BizProjects').filter(p => p.plant).map(p => {
    const ref = refMap[p.name] || {};
    const autoShip = !!(ref.ship && ref.ship < today);
    return { id: p.id, name: p.name, type: ref.type || p.type, ship: ref.ship || '', plant: p.plant, slot: p.slot ? Number(p.slot) : null, shipMode: p.shipMode, shipped: p.shipMode === 'ship' || (p.shipMode !== 'active' && autoShip && !open[p.name]), autoShip: autoShip };
  });
  const photos = {}; const psh = bizSheet_('BizPhotos'); // counts only (thumb column is large: not read here)
  if (psh.getLastRow() > 1) psh.getRange(2, 2, psh.getLastRow() - 1, 2).getValues().forEach(r => { const iid = String(r[0]), aid = String(r[1]); if (!iid) return; const key = aid || ('i:' + iid); photos[key] = (photos[key] || 0) + 1; photos['n:' + iid] = (photos['n:' + iid] || 0) + 1; });
  const issues = list.map(i => { delete i._row; delete i.deleted; delete i.srcOwner; i.photos = photos['n:' + i.id] || 0; return i; });
  const live = {}; issues.forEach(i => { live[i.id] = 1; });
  const actions = bizRead_('BizActions').filter(a => live[a.issueId]).map(a => { delete a._row; a.photos = photos[a.id] || 0; return a; });
  const users = bizUsers_();
  let lists = { causes: [], blames: {} }; try { lists = bizLists_(false); } catch (_) { /* optional */ }
  const props = PropertiesService.getScriptProperties();
  return { projects: projects, issues: issues, actions: actions, refs: refs, lists: lists, users: users, slots: BIZ_SLOTS, robots: BIZ_ROBOT, extras: bizExtra_(), statuses: BIZ_STATUSES,
    keyRequired: !!props.getProperty('WRITE_KEY'), syncedAt: props.getProperty('BIZ_SYNCED_AT') || '', today: today, serverTime: now_() };
}

// ---------- projects ----------
function bizAssign_(b) {
  const name = String(b.name || '').trim().slice(0, 80); const plant = String(b.plant || '');
  if (!name) throw new Error('프로젝트를 선택하세요.');
  if (!BIZ_TABS[plant] || plant === 'in') throw new Error('공장을 선택하세요.');
  const ref = backlog_(false, true).concat(bizRefRows_(false)).filter(r => r.name === name)[0]; // none = typed on the site
  const all = bizRead_('BizProjects');
  let slot = '';
  if (BIZ_SLOTS[plant]) {
    slot = Number(b.slot) || 0;
    if (!slot) { const used = {}; all.forEach(p => { if (p.plant === plant && p.slot) used[p.slot] = 1; }); for (let s = 1; s <= BIZ_SLOTS[plant]; s++) if (!used[s]) { slot = s; break; } for (let s = 1, n = bizExtra_()[plant] || 0; !slot && s <= n; s++) if (!used[BIZ_EX + s]) slot = BIZ_EX + s; }
    if (!slot) throw new Error(BIZ_TABS[plant] + '에 빈 칸이 없습니다.');
    if (!bizSlotOk_(plant, slot)) throw new Error(BIZ_TABS[plant] + ' ' + bizSlotName_(plant, slot) + ' 칸이 없습니다. 새로고침 후 다시 배치해 주세요.');
    const occ = all.filter(p => p.plant === plant && Number(p.slot) === slot && p.name !== name)[0];
    if (occ) { if (!b.force || (b.occ !== undefined && b.occ !== occ.id)) throw new Error(BIZ_TABS[plant] + ' ' + bizSlotName_(plant, slot) + '에 이미 "' + occ.name + '"이(가) 있습니다.'); occ.plant = ''; occ.slot = ''; occ.updatedAt = now_(); occ.updatedBy = b.user || ''; bizSetRow_('BizProjects', occ._row, occ); }
  }
  const t = now_();
  const ex = all.filter(p => p.name === name)[0];
  const type = (ref && ref.type) || String(b.type || '').trim().slice(0, 60);
  const mode = ref && ref.ship && ref.ship < bizToday_() ? 'active' : ''; // placed by hand after its ship date: stays on the board
  if (ex) { if (!ex.plant) ex.shipMode = mode; ex.plant = plant; ex.slot = slot; ex.type = type || ex.type; ex.updatedAt = t; ex.updatedBy = b.user || ''; bizSetRow_('BizProjects', ex._row, ex); }
  else bizAppend_('BizProjects', [BIZ_SHEETS.BizProjects.map(k => ({ id: bizCid_(b.cid, 'BP'), name: name, type: type, plant: plant, slot: slot, shipMode: mode, createdAt: t, createdBy: b.user || '', updatedAt: t, updatedBy: b.user || '' })[k])]);
  bizHist_(b.user, 'assign', name + ' → ' + BIZ_TABS[plant] + (slot ? ' ' + bizSlotName_(plant, slot) : '') + (ref ? '' : ' (직접 입력)'));
  if (BIZ_SLOTS[plant]) bizSyncSoon_(name);
  return { syncSoon: !!BIZ_SLOTS[plant] };
}
// issue sync for newly placed projects runs ~30 s later in its own execution (the page does not wait for it)
function bizSyncSoon_(name) {
  const props = PropertiesService.getScriptProperties();
  const list = (props.getProperty('BIZ_SYNC_SOON') || '').split('\n').filter(String);
  if (list.indexOf(name) < 0) list.push(name);
  props.setProperty('BIZ_SYNC_SOON', list.join('\n'));
  if (ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'bizSyncSoonRun')) return;
  ScriptApp.newTrigger('bizSyncSoonRun').timeBased().after(30 * 1000).create();
}
function bizSyncSoonRun() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'bizSyncSoonRun').forEach(t => ScriptApp.deleteTrigger(t));
  const props = PropertiesService.getScriptProperties();
  const names = (props.getProperty('BIZ_SYNC_SOON') || '').split('\n').filter(String);
  props.deleteProperty('BIZ_SYNC_SOON');
  if (!names.length) return;
  const lock = LockService.getScriptLock(); let src;
  try { src = bizReadAll_(); } catch (e) { console.error('bizSyncSoonRun source: ' + e); return; } // the hourly sync picks them up
  if (!lock.tryLock(60000)) { names.forEach(n => bizSyncSoon_(n)); return; }
  try { bizSync_({ user: 'auto', auto: true, only: names, src: src }); SpreadsheetApp.flush(); } catch (e) { console.error('bizSyncSoonRun: ' + e); } finally { lock.releaseLock(); }
}
function bizUnassign_(b) {
  const p = bizRead_('BizProjects').filter(x => x.id === String(b.id))[0];
  if (!p) throw new Error('프로젝트를 찾을 수 없습니다.');
  const was = BIZ_TABS[p.plant] + (p.slot ? ' ' + bizSlotName_(p.plant, p.slot) : '');
  p.plant = ''; p.slot = ''; p.updatedAt = now_(); p.updatedBy = b.user || '';
  bizSetRow_('BizProjects', p._row, p);
  bizHist_(b.user, 'unassign', p.name + ' (' + was + ' 해제)');
  return {};
}
function bizMoveSlot_(b) {
  const all = bizRead_('BizProjects');
  const p = all.filter(x => x.id === String(b.id))[0];
  if (!p || !BIZ_SLOTS[p.plant]) throw new Error('프로젝트를 찾을 수 없습니다.');
  const to = Number(b.slot); if (!bizSlotOk_(p.plant, to)) throw new Error('칸 번호가 올바르지 않습니다.');
  const occ = all.filter(x => x.plant === p.plant && Number(x.slot) === to && x.id !== p.id)[0];
  if (occ) { occ.slot = p.slot; bizSetRow_('BizProjects', occ._row, occ); }
  p.slot = to; p.updatedAt = now_(); p.updatedBy = b.user || '';
  bizSetRow_('BizProjects', p._row, p);
  bizHist_(b.user, 'move', p.name + ' → ' + BIZ_TABS[p.plant] + ' ' + bizSlotName_(p.plant, to) + (occ ? ' (' + occ.name + '와 교체)' : ''));
  return {};
}
// b.slot = the number the page wants to exist / to be gone, so a repeated or simultaneous request changes nothing twice
function bizAddSlot_(b) {
  const t = String(b.plant || ''), k = Number(b.slot) - BIZ_EX, ex = bizExtra_(), n = ex[t] || 0;
  if (!BIZ_SLOTS[t]) throw new Error('공장을 선택하세요.');
  if (!(k >= 1 && k % 1 === 0)) throw new Error('칸 번호가 올바르지 않습니다.');
  if (k > BIZ_EX_MAX) throw new Error('칸은 공장별로 ' + BIZ_EX_MAX + '칸까지 추가할 수 있습니다.');
  if (k <= n) return {}; // already added on another PC
  if (k > n + 1) throw new Error('그 사이 칸 수가 바뀌었습니다. 확인 후 다시 추가해 주세요.');
  ex[t] = k; PropertiesService.getScriptProperties().setProperty('BIZ_EXTRA_SLOTS', JSON.stringify(ex));
  bizHist_(b.user, 'addSlot', BIZ_TABS[t] + ' ' + bizSlotName_(t, BIZ_EX + k) + ' 칸 추가');
  return {};
}
function bizDelSlot_(b) {
  const t = String(b.plant || ''), k = Number(b.slot) - BIZ_EX, ex = bizExtra_(), n = ex[t] || 0;
  if (!BIZ_SLOTS[t]) throw new Error('공장을 선택하세요.');
  if (!(k >= 1 && k % 1 === 0)) throw new Error('기본 칸은 삭제할 수 없습니다.');
  if (k > n) return {}; // already deleted on another PC
  if (k < n) throw new Error('그 사이 칸 수가 바뀌었습니다. 확인 후 다시 삭제해 주세요.');
  const p = bizRead_('BizProjects').filter(x => x.plant === t && Number(x.slot) === BIZ_EX + k)[0];
  if (p) throw new Error(BIZ_TABS[t] + ' ' + bizSlotName_(t, BIZ_EX + k) + ' 칸에 "' + p.name + '"이(가) 있습니다. 먼저 옮기거나 배치를 해제해 주세요.');
  ex[t] = k - 1; PropertiesService.getScriptProperties().setProperty('BIZ_EXTRA_SLOTS', JSON.stringify(ex));
  bizHist_(b.user, 'delSlot', BIZ_TABS[t] + ' ' + bizSlotName_(t, BIZ_EX + k) + ' 칸 삭제');
  return {};
}
function bizSetShip_(b) {
  const p = bizRead_('BizProjects').filter(x => x.id === String(b.id))[0];
  if (!p) throw new Error('프로젝트를 찾을 수 없습니다.');
  p.shipMode = ['ship', 'active'].indexOf(b.mode) >= 0 ? b.mode : ''; p.updatedAt = now_(); p.updatedBy = b.user || '';
  bizSetRow_('BizProjects', p._row, p);
  bizHist_(b.user, 'ship', p.name + ' 출하 표시: ' + ({ ship: '수동 출하', active: '진행으로 유지' }[p.shipMode] || '자동(출하일 기준)'));
  return {};
}

// ---------- issues ----------
function bizSaveIssue_(b) {
  const f = b.issue || {};
  const t = now_();
  const status = BIZ_STATUSES.indexOf(f.status) >= 0 ? f.status : '';
  if (f.id) {
    const cur = bizRead_('BizIssues').filter(x => x.id === String(f.id))[0];
    if (!cur || cur.deleted) throw new Error('이슈를 찾을 수 없습니다.');
    const manual = cur.src === 'manual';
    if (b.prev) { // fields the user did not change keep the sheet value; a value changed by someone else is not overwritten
      const L = { date: '발생일', project: '프로젝트', type: 'TYPE', content: '이슈 내용', cause: '원인', blame: '세부귀책', owner: '담당자', due: '조치 예정일', doneAt: '완료일', status: '상태' };
      const set = merge3_(Object.assign({}, f, { force3: b.force3 }), b.prev, cur, L, who3_(cur));
      Object.keys(L).forEach(k => { if (set[k] === undefined) delete f[k]; });
    }
    const st3 = BIZ_STATUSES.indexOf(f.status) >= 0 ? f.status : '';
    const keys = manual ? ['date', 'project', 'type', 'content', 'cause', 'blame', 'owner', 'due', 'doneAt'] : ['due', 'doneAt', 'owner'];
    keys.forEach(k => { if (f[k] !== undefined) cur[k] = String(f[k]).trim(); });
    if (manual && f.tab && BIZ_TABS[f.tab]) cur.tab = f.tab;
    const prev = cur.status;
    if (st3) cur.status = st3;
    if (cur.status === '완료' && !cur.doneAt) cur.doneAt = bizToday_();
    if (cur.status !== '완료' && prev === '완료' && f.doneAt === undefined) cur.doneAt = '';
    cur.updatedAt = t; cur.updatedBy = b.user || '';
    bizSetRow_('BizIssues', cur._row, cur);
    if (st3 && st3 !== prev) bizAppend_('BizActions', [[bizId_('BA'), cur.id, t, b.user || '', '상태 변경: ' + prev + ' → ' + st3, st3]]);
    bizHist_(b.user, 'issue', '수정 · ' + cur.project + ' · ' + cur.content.slice(0, 40));
    return {};
  }
  const tab = String(f.tab || '');
  if (!BIZ_TABS[tab]) throw new Error('구분(공장/수입검사)을 선택하세요.');
  if (!String(f.project || '').trim()) throw new Error('프로젝트를 입력하세요.');
  if (!String(f.content || '').trim()) throw new Error('이슈 내용을 입력하세요.');
  const id = bizCid_(f.cid, 'BI');
  const has = f.cid ? bizRead_('BizIssues').some(x => x.id === id) : false; // sent twice: only the missing parts are written
  const st = status || '미조치';
  const o = { id: id, src: 'manual', srcNo: '', tab: tab, date: f.date || bizToday_(), project: String(f.project).trim(), type: String(f.type || '').trim(), content: String(f.content).trim(),
    cause: f.cause || '', blame: f.blame || '', owner: f.owner || '', srcAction: '', due: f.due || '', doneAt: st === '완료' ? bizToday_() : '', status: st, deleted: '', createdAt: t, createdBy: b.user || '', updatedAt: t, updatedBy: b.user || '' };
  if (!has) bizAppend_('BizIssues', [BIZ_SHEETS.BizIssues.map(k => o[k])]);
  const aid = bizCid_(b.acid, 'BA');
  if (!has || !bizRead_('BizActions').some(x => x.id === aid)) bizAppend_('BizActions', [[aid, id, t, b.user || '', '이슈 등록 (' + BIZ_TABS[tab] + ')', st]]);
  if (Array.isArray(b.photos) && b.photos.length && !(has && bizHasPhotos_(aid))) bizSavePhotos_(id, aid, b.photos, b.user);
  if (has) return { newId: id };
  bizHist_(b.user, 'issue', '등록 · ' + BIZ_TABS[tab] + ' · ' + o.project + ' · ' + o.content.slice(0, 40));
  return { newId: id };
}
function bizDeleteIssue_(b) {
  const cur = bizRead_('BizIssues').filter(x => x.id === String(b.id))[0];
  if (!cur) throw new Error('이슈를 찾을 수 없습니다.');
  cur.deleted = 'user'; cur.updatedAt = now_(); cur.updatedBy = b.user || ''; // kept (hidden) so the next sync does not bring it back
  bizSetRow_('BizIssues', cur._row, cur);
  bizHist_(b.user, 'delete', cur.project + ' · ' + cur.content.slice(0, 40) + (cur.src !== 'manual' ? ' (연동 ' + cur.src + (cur.srcNo ? ' NO.' + cur.srcNo : '') + ' 숨김)' : ''));
  return {};
}
function bizAddAction_(b) {
  const cur = bizRead_('BizIssues').filter(x => x.id === String(b.issueId))[0];
  if (!cur || cur.deleted) throw new Error('이슈를 찾을 수 없습니다.');
  const text = String(b.text || '').trim();
  const photos = Array.isArray(b.photos) ? b.photos : [];
  const status = BIZ_STATUSES.indexOf(b.status) >= 0 ? b.status : '';
  if (!text && !photos.length && !status) throw new Error('조치 내용이나 사진을 입력하세요.');
  const t = now_(); const id = bizCid_(b.cid, 'BA');
  if (b.cid && bizRead_('BizActions').some(x => x.id === id)) { if (photos.length && !bizHasPhotos_(id)) bizSavePhotos_(cur.id, id, photos, b.user); return {}; } // sent twice
  const prev = cur.status;
  let note = text;
  if (status && status !== prev) {
    cur.status = status;
    if (status === '완료' && !cur.doneAt) cur.doneAt = bizToday_();
    if (status !== '완료' && prev === '완료') cur.doneAt = '';
    note = (note ? note + '\n' : '') + '상태 변경: ' + prev + ' → ' + status;
  }
  cur.updatedAt = t; cur.updatedBy = b.user || '';
  bizSetRow_('BizIssues', cur._row, cur);
  bizAppend_('BizActions', [[id, cur.id, t, b.user || '', note, status || '']]);
  if (photos.length) bizSavePhotos_(cur.id, id, photos, b.user);
  bizHist_(b.user, 'action', cur.project + ' · ' + (note || '사진').slice(0, 50) + (photos.length ? ' · 사진 ' + photos.length : ''));
  return {};
}
function bizDeleteAction_(b) {
  const sh = bizSheet_('BizActions');
  const a = bizRead_('BizActions').filter(x => x.id === String(b.id))[0];
  if (!a) return {}; // already deleted
  const ps = bizRead_('BizPhotos').filter(p => p.actionId === a.id);
  ps.sort((x, y) => y._row - x._row).forEach(p => { try { DriveApp.getFileById(p.fileId).setTrashed(true); } catch (_) { /* gone */ } bizSheet_('BizPhotos').deleteRow(p._row); });
  sh.deleteRow(a._row);
  bizHist_(b.user, 'action', '기록 삭제 · ' + a.text.slice(0, 40));
  return {};
}
function bizHasPhotos_(actionId) { const sh = bizSheet_('BizPhotos'); return sh.getLastRow() > 1 && sh.getRange(2, 3, sh.getLastRow() - 1, 1).getValues().some(r => String(r[0]) === actionId); }
function bizPhotoFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('BIZ_PHOTO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { /* recreate */ } }
  const f = DriveApp.createFolder('비즈타워 이슈 사진');
  props.setProperty('BIZ_PHOTO_FOLDER_ID', f.getId());
  return f;
}
// photos: [{ data (base64 jpeg/png), name, thumb (small data URL) }] — resized in the browser before upload
function bizSavePhotos_(issueId, actionId, photos, user) {
  const folder = bizPhotoFolder_(); const t = now_(); const rows = [];
  photos.slice(0, 10).forEach((p, i) => {
    const m = String(p.data || '').match(/^data:(image\/[a-z+]+);base64,(.*)$/);
    const mime = m ? m[1] : 'image/jpeg';
    const bytes = Utilities.base64Decode(m ? m[2] : String(p.data || ''));
    if (!bytes.length) return;
    if (bytes.length > BIZ_PHOTO_MAX) throw new Error('사진은 한 장당 3MB 이하만 올릴 수 있습니다.');
    const name = String(p.name || ('photo_' + (i + 1))).replace(/[\\\/:*?"<>|]/g, '_').slice(0, 80);
    const file = folder.createFile(Utilities.newBlob(bytes, mime, name));
    rows.push([bizId_('PH') + i, issueId, actionId || '', file.getId(), name, String(bytes.length), String(p.thumb || '').slice(0, 45000), t, user || '']);
  });
  bizAppend_('BizPhotos', rows);
}

// ---------- sync (sheet -> web, projects placed in 1·2·3공장 only) ----------
// year tabs to read: the newest and the one before (so late changes to last year's rows still arrive), 2026 or later
function bizYearTabs_(ss, src) {
  const l = ss.getSheets().map(s => { if (s.getSheetId() === src.gid) return { sh: s, y: 2026 }; const m = s.getName().match(src.re); return m ? { sh: s, y: Number(m[1]) } : null; }).filter(x => x && x.y >= 2026).sort((a, b) => a.y - b.y);
  return l.slice(-2);
}
// slow part of the sync (관리대장 file): read without the script lock
function bizReadAll_() {
  const ss = SpreadsheetApp.openById(NCR_SPREADSHEET_ID), out = {};
  BIZ_SRC.forEach(src => { out[src.key] = [].concat.apply([], bizYearTabs_(ss, src).map(t => bizReadSrc_(t.sh, t.y, src))); });
  return out;
}
function bizReadSrc_(sh, year, src) {
  const last = sh.getLastRow(), lastCol = sh.getLastColumn(); if (last < 2) return [];
  const top = sh.getRange(1, 1, Math.min(12, last), lastCol).getDisplayValues();
  let hr = -1;
  for (let i = 0; i < top.length; i++) {
    const row = top[i].map(bizNorm_);
    if (row.some(h => h.indexOf('발주프로젝트') >= 0) && row.some(h => h === 'NO.' || h === 'NO')) { hr = i; break; }
  }
  if (hr < 0) throw new Error(src.label + ' 시트에서 헤더 행을 찾을 수 없습니다.');
  const head = top[hr].map(bizNorm_);
  const find = (exact, part) => { let k = exact ? head.indexOf(exact) : -1; if (k < 0 && part) k = head.findIndex(h => h.indexOf(part) >= 0); return k; };
  const col = {
    no: find('NO.', '') >= 0 ? find('NO.', '') : find('NO', ''), date: find('', '발생일'), project: find('', '발주프로젝트'), type: find('TYPE', 'TYPE'),
    cause: find('', '불량(대분류)'), blame: find('', '귀책'), owner: find('담당자', ''), content: find('', '불량내용'), action: find('조치사항', '조치사항'),
    item: find('품명', '품명'), partNo: find('', '품번'),
  };
  const n = last - (hr + 1); if (n < 1) return [];
  const data = {}; // only the needed columns are read (much faster than the whole sheet)
  Object.keys(col).forEach(k => { data[k] = col[k] >= 0 ? sh.getRange(hr + 2, col[k] + 1, n, 1).getDisplayValues() : null; });
  const out = [];
  for (let i = 0; i < n; i++) {
    const g = k => (data[k] ? String(data[k][i][0] || '').trim() : '');
    const o = { no: g('no'), project: g('project'), content: g('content'), year: year };
    if (!o.project || (!o.no && !o.content)) continue; // a row typed without the NO. formula is read too (rows are paired by content)
    if (o.no) o.no = yearNo_(year, o.no); // NO. restarts at 1 every year (2027 on: 'YYYY-NO')
    o.date = bizDate_(g('date'), year); o.type = g('type'); o.cause = g('cause'); o.blame = g('blame'); o.owner = g('owner'); o.action = g('action');
    o.item = g('item').replace(/\s*\n\s*/g, ' '); o.partNo = g('partNo').replace(/\s*\n\s*/g, ' ');
    out.push(o);
  }
  return out;
}
// rows are paired by content (Code.gs matchRows_): NO. shifts whenever a row is added to or deleted from the sheet
function bizSync_(b) {
  const placed = {};
  const only = b.only ? [].concat(b.only) : null;
  bizRead_('BizProjects').forEach(p => { if (BIZ_SLOTS[p.plant] && (!only || only.indexOf(p.name) >= 0)) placed[bizNorm_(p.name)] = p; });
  const data = b.src || bizReadAll_();
  const all = bizRead_('BizIssues').filter(i => i.src !== 'manual');
  const touched = {}; bizRead_('BizActions').forEach(a => { if (a.by !== '자동 연동') touched[a.issueId] = 1; });
  const t = now_(); const add = [], acts = [], upd = {}; let changed = 0, hidden = 0;
  const F = ['date', 'project', 'type', 'content', 'cause', 'blame', 'srcAction', 'item', 'partNo'];
  const part = o => bizNorm_(o.item + o.partNo), key1 = rowKey_(['date', 'project', 'item', 'partNo', 'content', 'cause', 'blame']); // the same text on several parts = several issues
  BIZ_SRC.forEach(src => {
    const rows = data[src.key], db = all.filter(i => i.src === src.key).sort((x, y) => (x.deleted ? 1 : 0) - (y.deleted ? 1 : 0) || x._row - y._row);
    const m = matchRows_(db, rows, d => d.srcNo, [
      o => (part(o) ? key1(o) : ''), rowKey_(['date', 'project', 'type', 'content', 'cause', 'blame']), rowKey_(['date', 'project', 'content'], 'content'),
    ], (d, o) => bizNorm_(d.project) === bizNorm_(o.project) && (d.content && bizNorm_(d.content) === bizNorm_(o.content) || dayKey_(d.date) === dayKey_(o.date) && (part(d) && part(o) ? part(d) === part(o) : bizNorm_(d.cause + d.blame) === bizNorm_(o.cause + o.blame))), part);
    rows.forEach((o, k) => {
      const p = placed[bizNorm_(o.project)], ex = m.hit[k];
      const skip = BIZ_SKIP_ACTIONS.indexOf(o.action.replace(/\s+/g, '')) >= 0;
      if (ex) {
        let ch = false;
        if (ex.srcNo !== o.no) { ex.srcNo = o.no; ch = true; }
        if (!part(ex) && part(o)) { ex.item = o.item; ex.partNo = o.partNo; ch = true; } // rows saved before v88: filled in once, not counted as a change
        if (ex.deleted === 'user') { if (ch) upd[ex._row] = ex; return; }
        if (skip) { if (!ex.deleted) { ex.deleted = 'auto'; ex.updatedAt = t; ch = true; hidden++; } if (ch) upd[ex._row] = ex; return; }
        const nv = { date: o.date, project: o.project, type: o.type, content: o.content, cause: o.cause, blame: o.blame, srcAction: o.action, item: o.item, partNo: o.partNo };
        // 담당자: the sheet's name is taken only when it changed in the sheet; a name entered on the site is not put back every hour
        let own = false;
        if (o.owner !== ex.srcOwner) { own = ex.srcOwner !== '' || !ex.owner || !ex.updatedBy; if (own && ex.owner !== o.owner) ex.owner = o.owner; else own = false; ex.srcOwner = o.owner; ch = true; }
        if (own || ex.deleted || F.some(k2 => ex[k2] !== nv[k2])) { F.forEach(k2 => { ex[k2] = nv[k2]; }); ex.deleted = ''; ex.updatedAt = t; changed++; ch = true; }
        if (ch) upd[ex._row] = ex;
        return;
      }
      if (!p || skip) return;
      const id = bizId_('BI') + add.length;
      add.push(BIZ_SHEETS.BizIssues.map(k2 => ({ id: id, src: src.key, srcNo: o.no, tab: p.plant, date: o.date, project: o.project, type: o.type, content: o.content, cause: o.cause, blame: o.blame, owner: o.owner,
        srcAction: o.action, due: '', doneAt: '', status: '미조치', deleted: '', createdAt: t, createdBy: 'auto', updatedAt: '', updatedBy: '', srcOwner: o.owner, item: o.item, partNo: o.partNo })[k2]));
      acts.push([bizId_('BA') + acts.length, id, t, '자동 연동', src.label + ' 부적합 관리대장 ' + (o.no ? 'NO.' + o.no : '(NO. 없음)') + ' 등록' + (o.action ? ' (조치사항: ' + o.action + ')' : ''), '미조치']);
    });
    // rows deleted from the sheet are hidden; an issue someone worked on (action, status, due date) always stays
    const ys = {}; rows.forEach(o => { ys[o.year] = 1; });
    const gone = m.left.filter(d => !d.deleted && ys[noYear_(d.srcNo)] && d.status === '미조치' && !d.due && !touched[d.id]);
    if (!only && goneOk_(gone.length, db.filter(d => !d.deleted).length)) gone.forEach(d => { d.deleted = 'gone'; d.updatedAt = t; upd[d._row] = d; hidden++; });
  });
  const rs = Object.keys(upd).map(Number);
  if (rs.length) {
    const h = BIZ_SHEETS.BizIssues, r0 = Math.min.apply(null, rs), r1 = Math.max.apply(null, rs);
    const rg = bizSheet_('BizIssues').getRange(r0, 1, r1 - r0 + 1, h.length), v = rg.getValues().map(r => r.map(x => (x instanceof Date ? fmtDate_(x) : String(x === null || x === undefined ? '' : x))));
    rs.forEach(r => { v[r - r0] = bizStr_(h.map(k => upd[r][k])); });
    rg.setNumberFormat('@').setValues(v);
  }
  bizAppend_('BizIssues', add); bizAppend_('BizActions', acts);
  PropertiesService.getScriptProperties().setProperty('BIZ_SYNCED_AT', t);
  if (!b.auto || add.length || changed || hidden) bizHist_(b.user || 'auto', 'sync', (b.auto ? '자동 · ' : '') + '신규 ' + add.length + ' / 변경 ' + changed + ' / 숨김 ' + hidden);
  return { added: add.length, changed: changed, hidden: hidden };
}
function bizAutoSync_(locked) {
  if (!PropertiesService.getScriptProperties().getProperty('BIZ_DB_ID')) return; // 비즈타워 not used yet
  try { backlog_(true); bizLists_(true); } catch (e) { console.error('biz refs: ' + e); } // refresh the BACKLOG copy + dropdowns hourly
  const src = bizReadAll_();
  locked(() => bizSync_({ user: 'auto', auto: true, src: src }));
}
