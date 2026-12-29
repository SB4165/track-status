/**
 * Track Status Board - Google Apps Script backend (v2)
 * Deploy as Web App: Execute as "Me", Access "Anyone".
 * After updating code: run setup() once (migrates sheets), then Deploy > Manage deployments > edit > New version.
 */

// ===== Config =====
// Reference: BACKLOG STATUS > SYSTEM + SYSTEM편성대기, read by backlogRead_ (Biz.gs). Columns are located by header text, so moving columns is safe.
const REF_SPREADSHEET_ID = '1ez8RBOycLocLfoG9a0scsT6gZTJS-8ZSwmFm9AaV8Vo';
const REF_SHEET_NAME = 'SYSTEM';
const REF_SHEET_GID = 1125892369; // fallback if the tab is renamed
let REF_FILTER_TEXT = 'TRACK'; // checked in the TYPE column (개발: column O, see useWs_)
// nonconformance (부적합) source: one-way sheet -> web; only rows whose 발주 프로젝트명 matches a track project
const NCR_SPREADSHEET_ID = '1hWRxLYkJfPEBfItSNKv7IFuSOFcLI35b9jCHnKVRBtE';
const NCR_SHEET_NAME = '부적합 처리현황';
const NCR_SHEET_GID = 1615742909;
// header text (normalized, contains) -> field ; qty has no header (column right after 품번)
const NCR_HEAD = [['no', 'NO'], ['done', '처리완료'], ['action', '조치사항'], ['date', '발생일'], ['due', '재납일'], ['project', '발주프로젝트'], ['item', '품명'], ['partNo', '품번'], ['vendor', '귀책업체'], ['defect', '불량(소분류)'], ['finder', '발견자'], ['owner', '담당자'], ['content', '불량내용'], ['note', '비고']];
const NCR_FIELDS = ['action', 'date', 'due', 'project', 'item', 'partNo', 'qty', 'vendor', 'defect', 'finder', 'owner', 'content', 'note'];

// 제조 (manufacturing) track: same row structure as Steps, stored in MfgSteps
let MFG_STEPS = [ // 관리자 메뉴 공정 편집 시 Script Property STEP_DEFS_MFG 가 우선
  { no: 1,  name: '자재입고',          file: false },
  { no: 2,  name: '로봇 조립',         file: false },
  { no: 3,  name: '로봇 배선',         file: false },
  { no: 4,  name: '1차 레벨',          file: false },
  { no: 5,  name: '제어프로그램 삽입', file: false },
  { no: 6,  name: 'I/O Check',         file: false },
  { no: 7,  name: 'DRY Cycle',         file: false, par: 'M' },
  { no: 8,  name: 'FT (Final Test)',   file: false, par: 'M' },
  { no: 9,  name: 'FULL Cycle',        file: false },
  { no: 10, name: 'QC검수 전 점검',    file: false },
];
// v1: MfgSteps created; projects whose quality work already started get 제조 = 완료
// v2: 10 steps (reordered by name, 1차레벨(DRY) -> 1차 레벨; new steps 완료 when 제조 was already all done); MfgSteps backed up first
const MFG_VERSION = '2';
const MFG_OLD_NAMES = { '자재입고': 1, '로봇조립': 2, '로봇 조립': 2, '로봇배선': 3, '로봇 배선': 3, '1차레벨(DRY)': 4, '1차 레벨': 4, '제어프로그램 삽입': 5, 'I/O CHECK': 6, 'I/O Check': 6,
  'DRY Cycle': 7, 'FT (Final Test)': 8, 'FULL Cycle': 9, 'QC검수 전 점검': 10 };

const STATUSES = ['대기', '진행', '조치중', '완료', '보류', '생략'];
const DONE_LIKE = ['완료', '생략'];

let STEPS = [ // 관리자 메뉴 공정 편집 시 Script Property STEP_DEFS_QA 가 우선 (loadStepDefs_)
  { no: 1,  name: 'QC검수',                 file: false },
  { no: 2,  name: 'QC검수 조치확인',         file: false },
  { no: 3,  name: 'FAT 셋업',               file: false },
  { no: 4,  name: 'FAT 측정(진동)',          file: true, measure: true, par: 'B' },
  { no: 5,  name: 'FAT 측정(반복정밀도)',    file: true, measure: true, par: 'B' },
  { no: 6,  name: 'FAT 측정(AWC)',           file: true, measure: true, par: 'B' },
  { no: 7,  name: '반복 Cycle 촬영',          file: true },
  { no: 8,  name: 'Full Cycle 촬영',         file: true },
  { no: 9,  name: 'X1/X2 핸드레벨 촬영',     file: true },
  { no: 10, name: '물방울 JIG 레벨 촬영',    file: true },
  { no: 11, name: '로봇 배선 해체(제조)',    file: false },
  { no: 12, name: '패킹 서류 스캔 및 인쇄',  file: true,  par: 'A', checks: ['QC시트', 'IO시트'], pack: true }, // par: same key = parallel group; checks: confirmation boxes; pack: 패킹 칸 배치 기준 공정
  { no: 13, name: '클리닝(제조)',            file: false, par: 'A' },
  { no: 14, name: '패킹리스트(영업) 확인',   file: false, par: 'A' },
  { no: 15, name: '출하사진 촬영',           file: true,  par: 'A' },
  { no: 16, name: '패킹(서류 동봉)',         file: false },
  { no: 17, name: '출하',                   file: false },
];
// STEPS_VERSION history (existing Steps rows migrate automatically, Steps sheet backed up first)
//  v2: inserted 11 (로봇 배선 해체), added 출하완료 at the end
//  v3: inserted 12 (클리닝)
//  v4: step 17 renamed 출하완료 -> 출하
//  v5: 패킹 서류 스캔 moved before 클리닝 (12·13 parallel group), 패킹리스트(영업) 확인 renamed
const STEPS_VERSION = '6'; // v6: step 7 renamed 반복Cycle 촬영 -> 반복 Cycle 촬영 (names refreshed by migration); 12~15 parallel (no renumbering)

// Floor plan on a 1000-wide canvas (height = lowest item + margin) (same orientation as the CAD drawing).
// slot label = dedicated equipment types for that position (comma separated, shown for reference)
// type: slot (equipment) | pack (packing area, step>=PACK_MIN_STEP only) | wall | fixture | label | door | note | spec (robot spec table)
// LAYOUT_VERSION: bump to rebuild the Layout sheet from DEFAULT_LAYOUT on next setup()
const LAYOUT_VERSION = '10'; // v10: 제조 배치예정존 (plan, slots 17-24)
let PACK_MIN_STEP = 12; // start of the 12·13 parallel group (패킹 서류 스캔 / 클리닝)
// Edit the "Layout" sheet to relocate; set active=FALSE to hide a row.
const LAYOUT_HEAD = ['id', 'type', 'slot', 'label', 'x', 'y', 'w', 'h', 'active'];
let DEFAULT_LAYOUT = [
  ['wall-top',  'wall',    '', '',                         40,   6, 952,  18, true],
  ['wall-left', 'wall',    '', '',                           8, 235,  24, 402, true],
  ['slot-3',    'slot',     3, 'MPR, EMR, ITR',            40,  30, 152, 195, true],
  ['slot-4',    'slot',     4, 'STR, ESR',               200,  30, 152, 195, true],
  ['slot-5',    'slot',     5, 'STR, ESR',               360,  30, 152, 195, true],
  ['slot-6',    'slot',     6, 'MPR',                    520,  30, 152, 195, true],
  ['slot-7',    'slot',     7, 'ITR, EMR',               680,  30, 152, 195, true],
  ['slot-8',    'slot',     8, 'FER',                    840,  30, 152, 195, true],
  ['slot-2',    'slot',     2, 'MPR, ITR',                 40, 235, 192, 185, true],
  ['slot-1',    'slot',     1, 'MPR',                      40, 426, 192, 185, true],
  ['door-1',    'door',    '', '출입문',                   40, 617, 192,  20, true],
  ['pack-1',    'pack',     9, '패킹 1',                 244, 235, 140, 190, true],
  ['pack-2',    'pack',    10, '패킹 2',                 392, 235, 140, 190, true],
  ['pack-3',    'pack',    11, '패킹 3',                 540, 235, 140, 190, true],
  ['pack-4',    'pack',    12, '패킹 4',                 688, 235, 140, 190, true],
  ['pack-5',    'pack',    13, '패킹 5',                 244, 433, 140, 190, true],
  ['pack-6',    'pack',    14, '패킹 6',                 392, 433, 140, 190, true],
  ['pack-7',    'pack',    15, '패킹 7',                 540, 433, 140, 190, true],
  ['pack-8',    'pack',    16, '패킹 8',                 688, 433, 140, 190, true],
  // 제조 배치예정존: same area as the packing zone, shown on the 제조 board only (slots 17-24)
  ['plan-1',    'plan',    17, '배치예정 1',             244, 235, 140, 190, true],
  ['plan-2',    'plan',    18, '배치예정 2',             392, 235, 140, 190, true],
  ['plan-3',    'plan',    19, '배치예정 3',             540, 235, 140, 190, true],
  ['plan-4',    'plan',    20, '배치예정 4',             688, 235, 140, 190, true],
  ['plan-5',    'plan',    21, '배치예정 5',             244, 433, 140, 190, true],
  ['plan-6',    'plan',    22, '배치예정 6',             392, 433, 140, 190, true],
  ['plan-7',    'plan',    23, '배치예정 7',             540, 433, 140, 190, true],
  ['plan-8',    'plan',    24, '배치예정 8',             688, 433, 140, 190, true],
  ['note-1',    'note',    '', '기타사항',               840, 235, 152, 190, true],
  ['spec-1',    'spec',    '', 'TRACK Robot Specification', 840, 433, 152, 190, true],
];

// ===== Workspace: 트랙 (default) | 개발 — same code, separate DB spreadsheet + step list + layout per workspace =====
// every request passes ws ('dev' for 개발); globals are per execution, so useWs_ simply swaps them
let WS = 'track';
const DEV_STEPS = [
  { no: 1,  name: 'DR',                     file: false },
  { no: 2,  name: '제조',                   file: false },
  { no: 3,  name: 'QC검수',                 file: false, par: 'B' },
  { no: 4,  name: 'QC검수 조치확인',         file: false, par: 'B' },
  { no: 5,  name: '반복 Cycle 촬영',          file: true,  par: 'B' },
  { no: 6,  name: 'Full Cycle 촬영',         file: true,  par: 'B' },
  { no: 7,  name: '패킹 서류 스캔 및 인쇄',  file: true,  par: 'A', checks: ['QC시트', 'IO시트'] },
  { no: 8,  name: '클리닝(제조)',            file: false, par: 'A' },
  { no: 9,  name: '패킹리스트(영업) 확인',   file: false, par: 'A' },
  { no: 10, name: '출하사진 촬영',           file: true,  par: 'A' },
  { no: 11, name: '패킹(서류동봉)',          file: false },
  { no: 12, name: '출하',                   file: false },
];
const DEV_STEPS_VERSION = '1';
const DEV_LAYOUT_VERSION = '1';
// 8 equipment slots (4 x 2) + 기타사항; slot label is empty (장비 위치 is typed on the board, Notes id 'loc:<slot>')
const DEV_LAYOUT = [
  ['slot-1', 'slot', 1, '',   8,   8, 196, 230, true],
  ['slot-2', 'slot', 2, '', 212,   8, 196, 230, true],
  ['slot-3', 'slot', 3, '', 416,   8, 196, 230, true],
  ['slot-4', 'slot', 4, '', 620,   8, 196, 230, true],
  ['slot-5', 'slot', 5, '',   8, 246, 196, 230, true],
  ['slot-6', 'slot', 6, '', 212, 246, 196, 230, true],
  ['slot-7', 'slot', 7, '', 416, 246, 196, 230, true],
  ['slot-8', 'slot', 8, '', 620, 246, 196, 230, true],
  ['note-1', 'note', '', '기타사항', 824, 8, 168, 468, true],
];
const DEV_REF_COL = 15; // BACKLOG SYSTEM sheet column O: '개발' (filter, shown as 구분)
function useWs_(ws) {
  WS = ws === 'dev' ? 'dev' : 'track';
  DB_ = null;
  if (WS === 'dev') { STEPS = DEV_STEPS; DEFAULT_LAYOUT = DEV_LAYOUT; PACK_MIN_STEP = 99; REF_FILTER_TEXT = '개발'; }
  else loadStepDefs_();
}
// 트랙: 관리자 메뉴에서 편집한 공정 목록 (Script Properties STEP_DEFS_QA / STEP_DEFS_MFG, JSON) — 없으면 코드 기본값
function loadStepDefs_() {
  const props = PropertiesService.getScriptProperties();
  try { const q = props.getProperty('STEP_DEFS_QA'); if (q) STEPS = JSON.parse(q); } catch (_) { /* keep defaults */ }
  try { const m = props.getProperty('STEP_DEFS_MFG'); if (m) MFG_STEPS = JSON.parse(m); } catch (_) { /* keep defaults */ }
  const pk = STEPS.find(d => d.pack);
  PACK_MIN_STEP = pk ? pk.no : STEPS.length + 1;
}
const wsKey_ = (k) => (WS === 'dev' ? 'DEV_' + k : k); // script property names per workspace
const curLayoutVersion_ = () => (WS === 'dev' ? DEV_LAYOUT_VERSION : LAYOUT_VERSION);

const SHEETS = {
  Layout:   LAYOUT_HEAD,
  Projects: ['id', 'slot', 'projectName', 'state', 'summaryProgress', 'summaryIssue', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'],
  Steps:    ['projectId', 'stepNo', 'stepName', 'status', 'startDate', 'endDate', 'owner', 'progress', 'issue', 'fileRequired', 'fileCount', 'fileCheckedAt', 'updatedAt', 'updatedBy'],
  Notes:    ['id', 'content', 'updatedAt', 'updatedBy', 'style'],
  Measures: ['projectId', 'stepNo', 'x1', 'x2', 'updatedAt', 'updatedBy', 'detail'], // detail = 진동 LONG/LEFT · SHORT/RIGHT JSON
  Checks:   ['projectId', 'stepNo', 'checks', 'updatedAt', 'updatedBy'],
  MfgSteps: ['projectId', 'stepNo', 'stepName', 'status', 'startDate', 'endDate', 'owner', 'progress', 'issue', 'fileRequired', 'fileCount', 'fileCheckedAt', 'updatedAt', 'updatedBy'],
  History:  ['at', 'by', 'action', 'projectId', 'projectName', 'slot', 'stepNo', 'stepName', 'status', 'startDate', 'endDate', 'owner', 'progress', 'issue', 'detail'],
  SyncState: ['name', 'state', 'at', 'by'],
  Ncr:      ['no', 'done', 'action', 'date', 'due', 'project', 'item', 'partNo', 'qty', 'vendor', 'defect', 'finder', 'owner', 'content', 'note', 'syncedAt', 'updatedAt', 'updatedBy', 'id', 'gone'], // id: fixed row id; gone: time the row left the sheet (hidden)
};

const ACTION_LABEL = {
  create: '프로젝트 등록', setSlot: '배치 변경', saveStep: '공정 저장', saveSummary: '요약 저장',
  shipped: '출하 완료', removed: '삭제', restore: '복원', note: '기타사항 수정', edit: '프로젝트명 수정', skip: '시작 공정 지정',
  sync: '참조 동기화', unsync: '동기화 취소', exclude: '동기화 제외', include: '제외 해제', steps: '공정 목록 변경', layout: '배치도 변경', measure: '측정값 저장', board: '기타 게시판', saveMfgStep: '제조 공정 저장', ncrSync: '부적합 동기화', ncrDone: '부적합 처리완료', ncrUndone: '부적합 처리완료 해제', admin: '관리자 설정',
};

// ===== Setup / migration (safe to run repeatedly) =====
function setup() {
  const ss = getDb_();
  Object.keys(SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    const head = SHEETS[name];
    if (name === 'Ncr' && sh && sh.getLastRow() > 0) ncrSheet_(); // adds the id / gone headers
    if (name === 'Notes' && sh && sh.getLastRow() > 0 && String(sh.getRange(1, 5).getValue()) === '') sh.getRange(1, 5).setValue('style');
    if (name === 'Measures' && sh && sh.getLastRow() > 0 && String(sh.getRange(1, 7).getValue()) === '') sh.getRange(1, 7).setValue('detail');
    if (sh && sh.getLastRow() > 0) {
      const cur = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), 1)).getValues()[0].map(String);
      if (cur.slice(0, head.length).join('|') !== head.join('|')) {
        // schema changed: keep old data under a backup name
        if (name === 'Layout') { ss.deleteSheet(sh); }
        else { sh.setName(name + '_old_' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmm')); }
        sh = null;
      }
    }
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    if (name !== 'Layout') sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
  });
  let layout = ss.getSheetByName('Layout');
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty(wsKey_('LAYOUT_VERSION')) !== curLayoutVersion_()) {
    layout.getRange(2, 1, Math.max(layout.getMaxRows() - 1, 1), LAYOUT_HEAD.length).clearContent();
    props.setProperty(wsKey_('LAYOUT_VERSION'), curLayoutVersion_());
  }
  if (layout.getLastRow() <= 1) {
    layout.getRange(2, 1, DEFAULT_LAYOUT.length, LAYOUT_HEAD.length).setValues(DEFAULT_LAYOUT);
  } else if (layout.getDataRange().getValues().every(r => r[1] !== 'note')) {
    // add default note box to an existing layout
    layout.appendRow(DEFAULT_LAYOUT.find(r => r[1] === 'note'));
  }
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('시트1');
  if (def && ss.getSheets().length > 1) ss.deleteSheet(def);
  getProjectNames_(true);
  Logger.log('DB: ' + ss.getUrl());
}

let DB_ = null; // memoized per request (openById is slow)
function getDb_() {
  if (DB_) return DB_;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(wsKey_('DB_ID'));
  if (id) return (DB_ = openDb_(id));
  DB_ = SpreadsheetApp.create(WS === 'dev' ? '개발 업무 진행현황 DB' : '트랙 업무 진행현황 DB');
  props.setProperty(wsKey_('DB_ID'), DB_.getId());
  return DB_;
}

// An existing DB is only ever opened, never replaced: a temporary open failure used to create an empty DB and link it.
function openDb_(id) {
  for (let i = 0; ; i++) {
    try { return SpreadsheetApp.openById(id); }
    catch (e) { if (i >= 2) throw busyError_('DB를 열지 못했습니다. 잠시 후 다시 시도합니다. (' + ((e && e.message) || e) + ')'); Utilities.sleep(700 * (i + 1)); }
  }
}
function busyError_(msg) { const e = new Error(msg); e.code = 'BUSY'; return e; }

// ===== Saves: queue batches from the page (queue.js) =====
// body = { action: 'batch', ops: [{ opId, action, key, user, ... }] } — run in order under one lock, each op at most once (opId kept 6 h).
// A temporary failure (code BUSY) stops the batch; the page sends that op and the ones after it again.
const BUSY_RE = /Service (error|invoked|unavailable|Spreadsheets|Drive|timed)|서비스( 오류|가 |에 )|timed? ?out|시간이? ?초과|\bLock\b|잠금|server error|서버 오류가/i;
let LIGHT_ = false; // true while a save runs: actions skip the full read, the reply is read once after the lock is released
function lock_(lock, ms) { if (!lock.tryLock(ms || 30000)) throw busyError_('다른 저장이 진행 중입니다. 잠시 후 다시 시도합니다.'); }
function runOps_(ops, lock, exec) {
  ops = (Array.isArray(ops) ? ops : []).slice(0, 40);
  if (!ops.length) return [];
  lock_(lock);
  const cache = CacheService.getScriptCache();
  const k = o => 'OP_' + String(o.opId || '').slice(0, 60);
  const seen = cache.getAll(ops.map(k)) || {};
  const out = [], mark = {};
  for (let i = 0; i < ops.length; i++) {
    const o = ops[i], id = String(o.opId || '');
    if (!id) { out.push({ opId: id, ok: false, error: 'opId가 없습니다.' }); continue; }
    if (seen[k(o)] || mark[k(o)]) { out.push({ opId: id, ok: true, dup: true }); continue; }
    try {
      const r = exec(o) || {};
      out.push({ opId: id, ok: true, syncSoon: !!r.syncSoon }); mark[k(o)] = '1';
    } catch (err) {
      const m = String((err && err.message) || err), code = (err && err.code) || (BUSY_RE.test(m) ? 'BUSY' : '');
      out.push({ opId: id, ok: false, error: m, code: code });
      if (code === 'BUSY') break;
    }
  }
  SpreadsheetApp.flush();
  if (Object.keys(mark).length) cache.putAll(mark, 21600);
  lock.releaseLock();
  return out;
}
// three-way check: prev = value the user saw when the window was opened. Fields the user did not change keep the sheet value;
// a field changed by someone else in the meantime is not overwritten (CONFLICT) unless the user confirms (force3: only the fields they changed).
const norm3_ = (v) => String(v === null || v === undefined ? '' : v instanceof Date ? fmtDate_(v) : v).replace(/\r\n?/g, '\n').trim();
function merge3_(b, prev, cur, labels, who) {
  const out = {}, bad = [];
  Object.keys(labels).forEach(k => {
    if (b[k] === undefined) return;
    if (!prev || prev[k] === undefined) { out[k] = b[k]; return; }
    const nv = norm3_(b[k]), pv = norm3_(prev[k]), cv = norm3_(cur[k]);
    if (nv === pv) return;
    if (!b.force3 && cv !== pv && cv !== nv) { bad.push(labels[k]); return; }
    out[k] = b[k];
  });
  if (bad.length) { const e = new Error('다른 사람이 먼저 수정한 항목입니다: ' + bad.join(', ') + (who ? ' (' + who + ')' : '')); e.code = 'CONFLICT'; throw e; }
  return out;
}
const who3_ = (o) => [o.updatedBy, o.updatedAt].map(norm3_).filter(String).join(' ');

// ===== HTTP =====
function doGet(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.ws === 'biz') return json_(bizGet_(p)); // 비즈타워: Biz.gs
    useWs_(p.ws);
    migrate_();
    switch (p.action) {
      case 'projectNames': return json_({ ok: true, names: getProjectNames_(p.refresh === '1') });
      case 'history':      return json_({ ok: true, rows: getHistory_(p) });
      case 'refRows':      return json_({ ok: true, rows: getRefRows_(p.refresh === '1'), serverTime: now_() });
      case 'backlog':      return json_(Object.assign({ ok: true }, backlogOut_(p.refresh === '1'))); // 개발: every BACKLOG project (Biz.gs)
      case 'board':        return json_(Object.assign({ ok: true }, boardData_()));
      case 'refFile':      return json_(Object.assign({ ok: true }, refFile_(p.id)));
      case 'fatGraph':     return json_(Object.assign({ ok: true }, fatGraph_(p)));
      default:             return json_(Object.assign({ ok: true }, bootstrap_()));
    }
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

// Frontend posts with Content-Type text/plain to avoid CORS preflight.
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (_) { body = {}; }
  const lock = LockService.getScriptLock();
  try {
    if (body.ws === 'biz') return json_(bizPost_(body, lock)); // 비즈타워: Biz.gs (WRITE_KEY)
    useWs_(body.ws);
    migrate_();
    if (/^admin/.test(String(body.action || ''))) return json_(Object.assign({ ok: true }, admin_(body, lock)));
    if (body.action === 'batch') {
      LIGHT_ = true;
      const results = runOps_(body.ops, lock, op => { op.ws = body.ws; checkKey_(op); return act_(op); });
      LIGHT_ = false;
      const out = { ok: true, results: results };
      try { // the saves are done at this point; a failed read only means the page reads again later
        out.data = Object.assign({ ok: true }, bootstrap_());
        if ((body.ops || []).some(o => /^(saveBoard|deleteBoard|deleteRef)$/.test(o.action))) out.board = boardData_();
      } catch (e) { out.readError = String((e && e.message) || e); }
      return json_(out);
    }
    checkKey_(body);
    if (body.action === 'checkKey') return json_({ ok: true });
    if (body.action === 'syncNcr') body._src = readNcrSource_(); // slow read before the lock: saves are not blocked meanwhile
    lock_(lock);
    LIGHT_ = true;
    let result = act_(body);
    LIGHT_ = false;
    SpreadsheetApp.flush();
    lock.releaseLock();
    if (result._boot) { delete result._boot; result = Object.assign(bootstrap_(), result); }
    return json_(Object.assign({ ok: true }, result));
  } catch (err) {
    const out = { ok: false, error: String((err && err.message) || err) };
    if (err && err.code) { out.code = err.code; out.occupant = err.occupant; }
    return json_(out);
  } finally {
    try { lock.releaseLock(); } catch (_) { /* not held */ }
  }
}

// one save action (runs under the script lock)
function act_(b) {
  switch (b.action) {
    case 'createProject': return createProject_(b);
    case 'setSlot': return setSlot_(b);
    case 'saveStep': return saveStep_(b);
    case 'saveMeasure': return saveMeasure_(b);
    case 'saveFatGraph': return saveFatGraph_(b);
    case 'saveSummary': return saveSummary_(b);
    case 'release': return release_(b);
    case 'restore': return restore_(b);
    case 'saveNote': return saveNote_(b);
    case 'updateProject': return updateProject_(b);
    case 'skipTo': return skipTo_(b);
    case 'bulkSkipTo': return bulkSkipTo_(b);
    case 'syncProjects': return syncProjects_(b);
    case 'unsync': return unsync_(b);
    case 'exclude': return exclude_(b);
    case 'syncNcr': return syncNcr_(b);
    case 'setNcrDone': return setNcrDone_(b);
    case 'addUser': return addUser_(b);
    case 'removeUser': return removeUser_(b);
    case 'saveBoard': return saveBoard_(b);
    case 'deleteBoard': return deleteBoard_(b);
    case 'saveRef': return saveRef_(b);
    case 'deleteRef': return deleteRef_(b);
    default: throw new Error('Unknown action');
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// passwords per dashboard (Script Properties):
//   WRITE_KEY     — 통합·품질·프로젝트 관리·FAT 측정값 업로드
//   WRITE_KEY_MFG — 제조 (제조 공정 저장 + 제조 화면의 배치 변경); falls back to WRITE_KEY when not set
const MFG_SCOPE_ACTIONS = ['checkKey', 'saveStep', 'setSlot', 'saveNote', 'skipTo', 'saveSummary', 'saveMeasure', 'saveFatGraph']; // 제조 기타사항 = Notes id 'mfg:<id>'
function checkKey_(b) {
  const props = PropertiesService.getScriptProperties();
  const mfg = b.scope === 'mfg';
  if (b.track === 'mfg' && !mfg && b.action !== 'bulkSkipTo') throw new Error('제조 공정은 제조 대시보드 비밀번호로 저장해야 합니다.');
  if (mfg && MFG_SCOPE_ACTIONS.indexOf(b.action) < 0) throw new Error('제조 대시보드 권한으로는 할 수 없는 작업입니다.');
  if (mfg && ['saveStep', 'skipTo', 'saveSummary', 'saveMeasure', 'saveFatGraph'].indexOf(b.action) >= 0 && b.track !== 'mfg') throw new Error('품질 공정은 품질 비밀번호로 저장해야 합니다.');
  const mfgNote = b.action === 'saveNote' && /^mfg:/.test(String(b.id || ''));
  if (b.action === 'saveNote' && mfgNote !== mfg) throw new Error(mfgNote ? '제조 기타사항은 제조 대시보드 비밀번호로 저장해야 합니다.' : '품질 기타사항은 품질 비밀번호로 저장해야 합니다.');
  const mk = mfg && props.getProperty('WRITE_KEY_MFG');
  tryKey_(mk ? 'mfg' : 'qa', b.key, mk || props.getProperty('WRITE_KEY'));
}
// 30 different wrong passwords within 10 minutes lock that password for 10 minutes (the same wrong value in one request counts once)
const KEY_MAX_FAILS = 30;
const KEY_N_ = {}, KEY_BAD_ = {};
function tryKey_(kind, given, real) {
  if (!real) return;
  const cache = CacheService.getScriptCache(), ck = 'KEYFAIL_' + kind;
  if (KEY_N_[kind] === undefined) KEY_N_[kind] = Number(cache.get(ck) || 0);
  if (KEY_N_[kind] >= KEY_MAX_FAILS) throw busyError_('잘못된 입력이 많아 저장이 10분간 잠겼습니다. 잠시 후 다시 시도하세요.');
  if (given === real) return;
  if (!KEY_BAD_[kind + given]) { KEY_BAD_[kind + given] = 1; KEY_N_[kind]++; cache.put(ck, String(KEY_N_[kind]), 600); }
  throw new Error('비밀번호가 올바르지 않습니다.');
}

// ===== 관리자 메뉴 (ADMIN_KEY) =====
// ADMIN_KEY is set once by the user in Script Properties; afterwards every password (incl. ADMIN_KEY) can be changed from the site.
// Values are never logged or returned. 5 wrong admin passwords → locked for 10 minutes.
const ADMIN_TARGETS = {
  qa:    { prop: 'WRITE_KEY',     label: '품질·통합·프로젝트 관리(개발 사이트 공통)' },
  mfg:   { prop: 'WRITE_KEY_MFG', label: '제조' },
  admin: { prop: 'ADMIN_KEY',     label: '관리자' },
};
function adminStatus_() {
  const props = PropertiesService.getScriptProperties();
  return { qa: !!props.getProperty('WRITE_KEY'), mfg: !!props.getProperty('WRITE_KEY_MFG'), admin: !!props.getProperty('ADMIN_KEY') };
}
function adminAuth_(b) {
  const k = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!k) throw new Error('관리자 비밀번호(ADMIN_KEY)가 아직 설정되지 않았습니다. Apps Script › 프로젝트 설정 › 스크립트 속성에서 먼저 추가하세요.');
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('ADMIN_FAIL') || 0);
  if (fails >= 5) throw new Error('관리자 비밀번호를 5회 잘못 입력해 10분간 잠겼습니다. 잠시 후 다시 시도하세요.');
  if (String(b.adminKey || '') !== k) {
    cache.put('ADMIN_FAIL', String(fails + 1), 600);
    throw new Error('관리자 비밀번호가 올바르지 않습니다. (' + (fails + 1) + '/5)');
  }
  cache.remove('ADMIN_FAIL');
}
function admin_(b, lock) {
  adminAuth_(b);
  if (b.action === 'adminCheck') return { status: adminStatus_() };
  if (b.action === 'adminSetSteps') { lock.waitLock(30000); return Object.assign(adminSetSteps_(b), { status: adminStatus_() }); }
  if (b.action !== 'adminSetKey') throw new Error('Unknown action');
  const t = ADMIN_TARGETS[b.target];
  if (!t) throw new Error('변경할 비밀번호 종류가 올바르지 않습니다.');
  const v = String(b.newKey || '').trim();
  if (v.length < 4 || v.length > 64) throw new Error('새 비밀번호는 4~64자로 입력하세요.');
  lock.waitLock(20000);
  PropertiesService.getScriptProperties().setProperty(t.prop, v);
  history_(b.user, 'admin', null, null, t.label + ' 비밀번호 변경');
  return { status: adminStatus_() };
}

// ===== 관리자: 공정 편집 (트랙 품질 / 제조) =====
// b.steps = [{ from: 기존 번호 | null(신규), name, par, file, measure, checks, pack }] (새 순서)
// 공정 기록(Steps/MfgSteps)과 공정 번호를 쓰는 시트(Measures, MfgMeasures, Checks, FatGraphs)를 새 번호로 옮김 — 모두 백업 후 변경
// 신규 공정 상태: 뒤 공정이 이미 시작됐거나 출하된 프로젝트는 '완료', 아니면 '대기' (기존 공정 추가 때와 같은 규칙)
function adminSetSteps_(b) {
  if (WS === 'dev') throw new Error('개발 사이트 공정은 이 메뉴에서 편집할 수 없습니다.');
  const mfg = b.track === 'mfg';
  const oldDefs = mfg ? MFG_STEPS : STEPS;
  const list = Array.isArray(b.steps) ? b.steps : [];
  if (list.length < 2 || list.length > 40) throw new Error('공정은 2~40개로 구성해야 합니다.');
  const seen = {};
  const items = list.map((x, i) => {
    const name = String(x.name || '').trim().slice(0, 40);
    if (!name) throw new Error((i + 1) + '번 공정 이름이 비어 있습니다.');
    const from = x.from === null || x.from === undefined || x.from === '' ? null : Number(x.from);
    if (from !== null) { if (!oldDefs[from - 1] || seen[from]) throw new Error('공정 매핑이 올바르지 않습니다. 화면을 새로고침한 뒤 다시 편집하세요.'); seen[from] = 1; }
    const d = { no: i + 1, name: name, file: !!x.file };
    const par = String(x.par || '').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2);
    if (par) d.par = par;
    if (!mfg) {
      if (x.measure) d.measure = true;
      const ck = (Array.isArray(x.checks) ? x.checks : String(x.checks || '').split(',')).map(c => String(c).trim().slice(0, 20)).filter(Boolean).slice(0, 6);
      if (ck.length) d.checks = ck;
      if (x.pack) d.pack = true;
    }
    return { d: d, from: from };
  });
  const groups = {};
  items.forEach(it => { if (it.d.par) (groups[it.d.par] = groups[it.d.par] || []).push(it.d.no); });
  Object.keys(groups).forEach(k => {
    const a = groups[k];
    if (a.length < 2) throw new Error('병렬 그룹 ' + k + '에는 공정이 2개 이상 있어야 합니다.');
    if (a[a.length - 1] - a[0] !== a.length - 1) throw new Error('병렬 그룹 ' + k + '의 공정은 서로 붙어 있어야 합니다.');
  });
  if (!mfg) {
    const last = items[items.length - 1];
    if (last.from !== oldDefs.length) throw new Error('마지막 공정(' + oldDefs[oldDefs.length - 1].name + ')은 맨 끝에 두어야 하며 삭제할 수 없습니다.');
    if (last.d.par) throw new Error('마지막 공정은 병렬 그룹에 넣을 수 없습니다.');
    if (items.filter(it => it.d.pack).length !== 1) throw new Error('패킹 칸 기준 공정을 1개 지정하세요.');
  }
  const map = {}; items.forEach(it => { if (it.from !== null) map[it.from] = it.d.no; });
  const defs = items.map(it => it.d);
  const ss = getDb_();
  const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmm');
  const nProj = remapStepRows_(ss, mfg ? 'MfgSteps' : 'Steps', items, stamp);
  if (!mfg) { // 측정값·체크·그래프는 품질 공정 번호 기준 (제조 측정값도 품질 측정 공정 번호 사용)
    remapNoSheet_(ss, 'Measures', 1, map, stamp);
    remapNoSheet_(ss, 'MfgMeasures', 1, map, stamp);
    remapNoSheet_(ss, 'Checks', 1, map, stamp);
    remapNoSheet_(ss, 'FatGraphs', 2, map, stamp);
  }
  PropertiesService.getScriptProperties().setProperty(mfg ? 'STEP_DEFS_MFG' : 'STEP_DEFS_QA', JSON.stringify(defs));
  if (mfg) MFG_STEPS = defs; else { STEPS = defs; const pk = defs.find(d => d.pack); PACK_MIN_STEP = pk ? pk.no : defs.length + 1; }
  const removed = oldDefs.filter(d => !map[d.no]).map(d => d.name);
  const added = items.filter(it => it.from === null).map(it => it.d.name);
  history_(b.user, 'steps', null, null, (mfg ? '제조' : '품질') + ' 공정 편집: ' + defs.length + '단계' + (added.length ? ' · 추가 ' + added.join(', ') : '') + (removed.length ? ' · 삭제 ' + removed.join(', ') : '') + ' (프로젝트 ' + nProj + '건, 백업 *_bak_' + stamp + ')');
  return bootstrap_();
}
function remapStepRows_(ss, shName, items, stamp) {
  const sh = ss.getSheetByName(shName); if (!sh) return 0;
  const h = SHEETS.Steps; const I = k => h.indexOf(k);
  const vals = sh.getDataRange().getValues(); vals.shift();
  if (!vals.length) return 0;
  sh.copyTo(ss).setName(shName + '_bak_' + stamp);
  const pState = {}; readTable_('Projects').forEach(p => { pState[String(p.id)] = p.state; });
  const byP = {}, order = [];
  vals.forEach(r => { const id = String(r[0] || ''); if (!id) return; if (!byP[id]) { byP[id] = {}; order.push(id); } byP[id][Number(r[I('stepNo')])] = r.slice(0, h.length); });
  const out = [];
  order.forEach(id => {
    const old = byP[id];
    const rows = items.map(it => (it.from !== null && old[it.from] ? old[it.from].slice() : null));
    rows.forEach((r, i) => {
      if (r) return;
      const later = pState[id] === 'shipped' || rows.slice(i + 1).some(q => q && String(q[I('status')]) !== '대기');
      const n = h.map(() => ''); n[0] = id; n[I('status')] = later ? '완료' : '대기'; rows[i] = n;
    });
    rows.forEach((r, i) => {
      const d = items[i].d; r[I('stepNo')] = d.no; r[I('stepName')] = d.name; r[I('fileRequired')] = d.file;
      out.push(r.map(v => v instanceof Date ? fmtDate_(v) : (v === null || v === undefined ? '' : String(v))));
    });
  });
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), h.length).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, h.length).setNumberFormat('@').setValues(out);
  return order.length;
}
// rows whose step number (column index col) was kept get the new number; rows of deleted steps are dropped (backup first)
function remapNoSheet_(ss, name, col, map, stamp) {
  const sh = ss.getSheetByName(name); if (!sh || sh.getLastRow() < 2) return;
  const vals = sh.getDataRange().getValues(); const head = vals.shift(); const w = head.length;
  let changed = false; const out = [];
  vals.forEach(r => {
    const no = Number(r[col]); if (!r[0] && !no) return;
    const nn = map[no];
    if (!nn) { changed = true; return; }
    if (nn !== no) changed = true;
    const o = r.map(v => v instanceof Date ? fmtDate_(v) : (v === null || v === undefined ? '' : String(v))); o[col] = String(nn); out.push(o);
  });
  if (!changed) return;
  sh.copyTo(ss).setName(name + '_bak_' + stamp);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), w).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, w).setNumberFormat('@').setValues(out);
}

// ===== Reference: project names =====
function getProjectNames_(refresh) {
  return getRefRows_(refresh).map(r => r.name);
}

// Reference rows from the hourly BACKLOG copy (Biz.gs): SYSTEM first, then SYSTEM편성대기 (no HISTORY)
// 트랙: TYPE contains TRACK -> { no, name, type, ship, src } ; 개발: 개발/양산 = 개발 -> { no, name, type, cat, ship }
function getRefRows_(refresh) {
  const rows = backlog_(refresh).filter(r => r.src !== 'HISTORY');
  if (WS === 'dev') return rows.filter(r => r.cat.indexOf(REF_FILTER_TEXT) >= 0).map((r, i) => ({ no: i + 1, name: r.name, type: r.type, cat: r.cat, ship: r.ship }));
  return rows.filter(r => r.type.toUpperCase().indexOf(REF_FILTER_TEXT) >= 0).map((r, i) => ({ no: i + 1, name: r.name, type: r.type, ship: r.ship, src: r.src }));
}

// ===== Read =====
function readTable_(name) {
  const sh = getDb_().getSheetByName(name);
  const vals = sh.getDataRange().getValues();
  const head = vals.shift() || [];
  return vals.map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((h, j) => { o[h] = r[j] instanceof Date ? fmtDate_(r[j]) : r[j]; });
    return o;
  });
}
function fmtDate_(d) {
  const t = Utilities.formatDate(d, 'Asia/Seoul', 'HH:mm');
  return Utilities.formatDate(d, 'Asia/Seoul', t === '00:00' ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH:mm');
}
// append as plain text (appendRow would auto-convert date-like strings)
function appendText_(sh, arr) {
  sh.getRange(sh.getLastRow() + 1, 1, 1, arr.length).setNumberFormat('@').setValues([arr.map(v => (v === null || v === undefined) ? '' : String(v))]);
}
function now_() { return Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HH:mm'); }
function isActiveRow_(v) { return String(v).toUpperCase() !== 'FALSE'; }

function bootstrap_() {
  if (LIGHT_) return { _boot: true };
  const layout = readTable_('Layout').filter(r => r.type && isActiveRow_(r.active)).map(r => ({
    id: String(r.id), type: String(r.type), slot: r.slot === '' ? null : Number(r.slot), label: String(r.label || ''),
    x: Number(r.x) || 0, y: Number(r.y) || 0, w: Number(r.w) || 0, h: Number(r.h) || 0,
  }));
  const projects = readTable_('Projects').filter(p => p.state === 'active' || p.state === 'shipped');
  const byProj = {};
  const meas = {};
  if (getDb_().getSheetByName('Measures')) readTable_('Measures').forEach(m => { meas[m.projectId + '|' + Number(m.stepNo)] = m; });
  const chk = {};
  if (getDb_().getSheetByName('Checks')) readTable_('Checks').forEach(c => { chk[c.projectId + '|' + Number(c.stepNo)] = String(c.checks || ''); });
  readTable_('Steps').forEach(s => {
    const m = meas[s.projectId + '|' + Number(s.stepNo)];
    const ck = chk[s.projectId + '|' + Number(s.stepNo)]; if (ck !== undefined) s.checks = ck;
    if (m) { s.x1 = String(m.x1 === undefined ? '' : m.x1); s.x2 = String(m.x2 === undefined ? '' : m.x2); s.vib = String(m.detail || ''); }
    (byProj[s.projectId] = byProj[s.projectId] || []).push(s);
  });
  const mfgBy = {};
  if (getDb_().getSheetByName('MfgSteps')) readTable_('MfgSteps').forEach(s => { (mfgBy[s.projectId] = mfgBy[s.projectId] || []).push(s); });
  // 제조 요약 / 제조 FAT 측정값 (separate from 품질; sheets created on first save)
  const mSum = {}, mMeas = {};
  if (getDb_().getSheetByName('MfgSummary')) readTable_('MfgSummary').forEach(r => { mSum[String(r.projectId)] = r; });
  if (getDb_().getSheetByName('MfgMeasures')) readTable_('MfgMeasures').forEach(r => { const o = (mMeas[String(r.projectId)] = mMeas[String(r.projectId)] || {}); o[Number(r.stepNo)] = { x1: String(r.x1 === undefined ? '' : r.x1), x2: String(r.x2 === undefined ? '' : r.x2), vib: String(r.detail || '') }; });
  const fatGr = {}; // FAT 그래프 PNG 존재 여부: p.fatGr['qa|5|X1'] = updatedAt
  if (getDb_().getSheetByName('FatGraphs')) readTable_('FatGraphs').forEach(r => { const o = (fatGr[String(r.projectId)] = fatGr[String(r.projectId)] || {}); o[r.track + '|' + Number(r.stepNo) + '|' + r.hand] = String(r.updatedAt || ''); });
  projects.forEach(p => {
    const ms = mSum[p.id]; p.mfgSumProg = ms ? String(ms.summaryProgress || '') : ''; p.mfgSumIssue = ms ? String(ms.summaryIssue || '') : '';
    p.mfgMeas = mMeas[p.id] || {};
    p.fatGr = fatGr[p.id] || {};
    p.mfg = (mfgBy[p.id] || []).sort((a, b) => Number(a.stepNo) - Number(b.stepNo)).map(s => { delete s._row; delete s.projectId; s.stepNo = Number(s.stepNo); return s; });
    p.slot = p.slot === '' ? null : Number(p.slot);
    p.steps = (byProj[p.id] || []).sort((a, b) => Number(a.stepNo) - Number(b.stepNo)).map(s => {
      delete s._row; delete s.projectId; s.stepNo = Number(s.stepNo); return s;
    });
    delete p._row;
  });
  const ush = usersDb_().getSheetByName('Users');
  const users = ush ? ush.getDataRange().getValues().slice(1).map(r => String(r[0] || '').trim()).filter(Boolean) : [];
  const notes = {};
  readTable_('Notes').forEach(n => { notes[n.id] = { content: String(n.content || ''), updatedAt: n.updatedAt, updatedBy: n.updatedBy, style: String(n.style || '') }; });
  const keyRequired = !!PropertiesService.getScriptProperties().getProperty('WRITE_KEY');
  const keyRequiredMfg = !!(PropertiesService.getScriptProperties().getProperty('WRITE_KEY_MFG') || PropertiesService.getScriptProperties().getProperty('WRITE_KEY'));
  const adminSet = !!PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  const syncExcluded = getDb_().getSheetByName('SyncState') ? readTable_('SyncState').filter(r => r.state === 'excluded').map(r => String(r.name)) : [];
  const ncr = getDb_().getSheetByName('Ncr') ? readTable_('Ncr').filter(r => String(r.no) !== '' && !r.gone).map(r => {
    const o = { id: String(r.id || ''), no: String(r.no), done: r.done === true || String(r.done).toUpperCase() === 'TRUE' };
    NCR_FIELDS.concat(['syncedAt', 'updatedAt', 'updatedBy']).forEach(f => { o[f] = String(r[f] === undefined ? '' : r[f]); });
    return o;
  }) : [];
  const ncrSyncedAt = PropertiesService.getScriptProperties().getProperty(wsKey_('NCR_SYNCED_AT')) || '';
  return { ws: WS, layout, projects, notes, users, keyRequired, keyRequiredMfg, adminSet, syncExcluded, ncr, ncrSyncedAt, stepDefs: STEPS, mfgStepDefs: WS === 'dev' ? [] : MFG_STEPS, statuses: STATUSES, serverTime: now_() };
}

function getHistory_(p) {
  const from = String(p.from || '');
  const to = String(p.to || '');
  const pid = String(p.projectId || '');
  const acts = String(p.actions || '').split(',').filter(String);
  return readTable_('History').filter(r => {
    if (acts.length && acts.indexOf(String(r.action)) === -1) return false;
    const d = String(r.at).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    if (pid && r.projectId !== pid) return false;
    return true;
  }).map(r => {
    delete r._row;
    r.actionLabel = ACTION_LABEL[r.action] || r.action;
    return r;
  });
}

// ===== Write helpers =====
function findRow_(sh, predicate) {
  const vals = sh.getDataRange().getValues();
  for (let i = 1; i < vals.length; i++) if (predicate(vals[i])) return i + 1;
  return -1;
}
function rowObj_(sheetName, row) {
  const sh = getDb_().getSheetByName(sheetName);
  const h = SHEETS[sheetName];
  const v = sh.getRange(row, 1, 1, h.length).getValues()[0];
  const o = {};
  h.forEach((k, i) => { o[k] = v[i] instanceof Date ? fmtDate_(v[i]) : v[i]; });
  return o;
}
function projectRow_(id) {
  const row = findRow_(getDb_().getSheetByName('Projects'), r => r[0] === id);
  if (row < 0) throw new Error('프로젝트를 찾을 수 없습니다.');
  return row;
}

// Full snapshot per change (for Excel export)
function history_(by, action, proj, step, detail) {
  appendText_(getDb_().getSheetByName('History'), histArr_(by, action, proj, step, detail));
}
function histArr_(by, action, proj, step, detail) {
  const h = SHEETS.History;
  const o = {
    at: now_(), by: by || '', action: action,
    projectId: proj ? proj.id : '', projectName: proj ? proj.projectName : '', slot: proj ? proj.slot : '',
    stepNo: step ? step.stepNo : '', stepName: step ? step.stepName : '', status: step ? step.status : '',
    startDate: step ? step.startDate : '', endDate: step ? step.endDate : '', owner: step ? step.owner : '',
    progress: step ? step.progress : '', issue: step ? step.issue : '', detail: detail || '',
  };
  return h.map(k => (o[k] === undefined || o[k] === null) ? '' : String(o[k]));
}
function appendRowsText_(sh, rows) {
  if (!rows.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
}

function touchProject_(row, user) {
  const ps = getDb_().getSheetByName('Projects');
  const h = SHEETS.Projects;
  ps.getRange(row, h.indexOf('updatedAt') + 1, 1, 2).setNumberFormat('@').setValues([[now_(), user || '']]);
}

function isPackSlot_(slot) {
  return readTable_('Layout').some(r => String(r.type) === 'pack' && Number(r.slot) === Number(slot) && isActiveRow_(r.active));
}
function currentStepNo_(projectId) {
  const steps = readTable_('Steps').filter(s => s.projectId === projectId).sort((a, b) => Number(a.stepNo) - Number(b.stepNo));
  const cur = steps.find(s => DONE_LIKE.indexOf(s.status) === -1);
  return cur ? Number(cur.stepNo) : STEPS.length + 1;
}
function packError_() {
  return new Error('패킹 칸에는 현재 공정이 ' + PACK_MIN_STEP + '번(' + STEPS[PACK_MIN_STEP - 1].name + ') 이상인 프로젝트만 배치할 수 있습니다.');
}

function slotError_(slot, occupant) {
  const e = new Error(slot + '번에는 이미 "' + occupant + '" 프로젝트가 배치되어 있습니다.');
  e.code = 'OCCUPIED'; e.occupant = occupant;
  return e;
}

// ===== Actions =====
// id made in the browser: prefix + lowercase letters/digits ('' when not valid)
function cid_(v, p) { const s = String(v || ''); return new RegExp('^' + p + '[0-9a-z]{8,40}$').test(s) ? s : ''; }
function createProject_(b) {
  const name = String(b.projectName || '').trim();
  if (!name) throw new Error('프로젝트명이 필요합니다.');
  const ss = getDb_();
  const ps = ss.getSheetByName('Projects');
  const allP = readTable_('Projects');
  const again = !!b.cid && allP.some(p => String(p.id) === String(b.cid)); // sent twice: only what is missing is written
  if (again && readTable_('Steps').some(s => String(s.projectId) === String(b.cid))) return bootstrap_();
  const active = allP.filter(p => p.state === 'active' && String(p.id) !== String(b.cid || ''));
  if (active.some(p => p.projectName === name)) throw new Error('이미 등록된 진행중 프로젝트입니다.');
  const start = Math.min(Math.max(Number(b.startStep) || 1, 1), STEPS.length);
  const ship = start >= STEPS.length; // 출하완료 = shipped right away (not placed)
  const slot = b.slot && !ship ? Number(b.slot) : '';
  if (slot && isPackSlot_(slot) && start < PACK_MIN_STEP) throw packError_();
  if (slot) {
    const occ = active.find(p => Number(p.slot) === slot);
    if (occ && (!b.force || (b.occ && b.occ !== String(occ.id)))) throw slotError_(slot, occ.projectName);
    if (occ) {
      ps.getRange(occ._row, 2).setValue('');
      history_(b.user, 'setSlot', occ, null, slot + '번 → 미배치 (자리 교체)');
    }
  }
  const id = cid_(b.cid, 'P') || 'P' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
  const t = now_();
  if (!again) appendText_(ps, [id, slot, name, ship ? 'shipped' : 'active', '', '', t, b.user || '', t, b.user || '']);
  const rows = STEPS.map(s => [id, s.no, s.name, startDone_(s.no, start) ? '완료' : '대기', '', '', '', '', '', s.file, '', '', '', '']);
  const st = ss.getSheetByName('Steps');
  st.getRange(st.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  addMfgRows_([id], ship || start > 1);
  history_(b.user, 'create', { id: id, projectName: name, slot: slot }, null, (slot ? slot + '번 배치' : '미배치') + (ship ? ' / 출하완료로 등록' : start > 1 ? ' / ' + start + '번 공정부터 시작 (이전 공정 완료 처리)' : ''));
  return bootstrap_();
}

function setSlot_(b) {
  const ps = getDb_().getSheetByName('Projects');
  const row = projectRow_(b.projectId);
  const proj = rowObj_('Projects', row);
  const slot = b.slot ? Number(b.slot) : '';
  if (slot && isPackSlot_(slot) && currentStepNo_(proj.id) < PACK_MIN_STEP) throw packError_();
  if (slot) {
    const occ = readTable_('Projects').find(p => p.state === 'active' && Number(p.slot) === slot && p.id !== proj.id);
    if (occ && (!b.force || (b.occ && b.occ !== String(occ.id)))) throw slotError_(slot, occ.projectName);
    if (occ) {
      ps.getRange(occ._row, 2).setValue('');
      history_(b.user, 'setSlot', occ, null, slot + '번 → 미배치 (자리 교체)');
    }
  }
  ps.getRange(row, 2).setValue(slot);
  touchProject_(row, b.user);
  history_(b.user, 'setSlot', { id: proj.id, projectName: proj.projectName, slot: slot }, null, (proj.slot || '미배치') + ' → ' + (slot || '미배치'));
  return bootstrap_();
}

function saveStep_(b) {
  const mfg = b.track === 'mfg';
  const sheetName = mfg ? 'MfgSteps' : 'Steps';
  if (mfg) mfgSheet_();
  const st = getDb_().getSheetByName(sheetName);
  const row = findRow_(st, r => r[0] === b.projectId && Number(r[1]) === Number(b.stepNo));
  if (row < 0) throw new Error('공정을 찾을 수 없습니다.');
  if (b.status && STATUSES.indexOf(b.status) === -1) throw new Error('잘못된 상태값');
  const h = SHEETS.Steps;
  const cur = st.getRange(row, 1, 1, h.length).getValues()[0];
  const co = {}; h.forEach((k, i) => { co[k] = cur[i]; });
  if (b.autoOwner && norm3_(co.owner)) delete b.owner; // name filled in by the page: never replaces an owner entered meanwhile
  const set = merge3_(b, b.prev, co, { status: '상태', startDate: '시작일', endDate: '완료일', owner: '담당자', progress: '세부 진행사항', issue: '이슈사항' }, who3_(co));
  Object.keys(set).forEach(k => { cur[h.indexOf(k)] = set[k]; });
  cur[h.indexOf('updatedAt')] = now_();
  cur[h.indexOf('updatedBy')] = b.user || '';
  st.getRange(row, 1, 1, h.length).setValues([cur]);
  if (!mfg && b.checks !== undefined && b.checks !== null && (!b.prev || b.prev.checks === undefined || norm3_(b.prev.checks) !== norm3_(b.checks))) saveChecks_(b.projectId, Number(b.stepNo), String(b.checks), b.user);
  const prow = projectRow_(b.projectId);
  touchProject_(prow, b.user);
  history_(b.user, mfg ? 'saveMfgStep' : 'saveStep', rowObj_('Projects', prow), rowObj_(sheetName, row), mfg ? '제조' : '');
  return bootstrap_();
}

// confirmation checkboxes per step (e.g. 12 패킹 서류: QC시트, IO시트) — Checks sheet, comma-joined keys
function saveChecks_(pid, no, checks, user) {
  const ss = getDb_();
  let sh = ss.getSheetByName('Checks');
  if (!sh) { sh = ss.insertSheet('Checks'); sh.getRange(1, 1, 1, SHEETS.Checks.length).setValues([SHEETS.Checks]).setFontWeight('bold'); sh.setFrozenRows(1); }
  const t = now_();
  const r = readTable_('Checks').find(x => String(x.projectId) === String(pid) && Number(x.stepNo) === no);
  if (r) sh.getRange(r._row, 3, 1, 3).setNumberFormat('@').setValues([[checks, t, user || '']]);
  else appendRowsText_(sh, [[pid, String(no), checks, t, user || '']]);
}

// FAT measurement values (X1/X2) per project step — Measures sheet (created on first save)
function saveMeasure_(b) {
  const items = Array.isArray(b.items) ? b.items : [];
  if (!b.projectId || !items.length) throw new Error('측정값이 없습니다.');
  if (b.track !== 'mfg' && b.track !== 'qa') throw new Error('측정값 구분(제조/품질)이 없습니다. 화면을 새로고침(Ctrl+F5)한 뒤 다시 시도하세요.'); // 구분 누락 시 품질에 잘못 저장되는 것을 막음
  const mfg = b.track === 'mfg'; // 제조 FAT 측정값: MfgMeasures (same columns, kept apart from 품질)
  const ss = getDb_();
  const shName = mfg ? 'MfgMeasures' : 'Measures';
  let sh = ss.getSheetByName(shName);
  if (!sh) {
    sh = ss.insertSheet(shName);
    sh.getRange(1, 1, 1, SHEETS.Measures.length).setValues([SHEETS.Measures]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const hw = SHEETS.Measures.length; // older sheets: add the 'detail' header once
  if (String(sh.getRange(1, hw).getValue()) !== SHEETS.Measures[hw - 1]) sh.getRange(1, hw).setValue(SHEETS.Measures[hw - 1]).setFontWeight('bold');
  const t = now_();
  const prow = projectRow_(b.projectId);
  const proj = rowObj_('Projects', prow);
  const det = [], writes = [];
  items.forEach(it => {
    const no = Number(it.stepNo); const def = STEPS[no - 1];
    if (!def || !def.measure) return;
    const row = findRow_(sh, r => String(r[0]) === String(b.projectId) && Number(r[1]) === no);
    const curRow = row < 0 ? null : sh.getRange(row, 1, 1, hw).getValues()[0];
    const oldDetail = curRow ? String(curRow[hw - 1] || '') : '';
    let vib = it.vib && typeof it.vib === 'object' ? vibClean_(it.vib) : null; // 진동: {x1:{L:{v,f},S:{v,f}}, x2:{...}}
    if (it.prev) {
      const who = curRow ? who3_({ updatedAt: curRow[4], updatedBy: curRow[5] }) : '';
      if (vib) {
        const m = vibMerge_(vib, it.prev.vib, oldDetail, def.name, who, b.force3);
        vib = m.vib; if (m.kept) ['x1', 'x2'].forEach(x => { it[x] = vibMax_(vib[x]); });
      } else {
        const cv = { x1: curRow ? curRow[2] : '', x2: curRow ? curRow[3] : '' };
        const set = merge3_(Object.assign({ force3: b.force3 }, it), it.prev, cv, { x1: def.name + ' X1', x2: def.name + ' X2' }, who);
        ['x1', 'x2'].forEach(x => { if (set[x] === undefined) it[x] = cv[x]; });
      }
    }
    const vals = [String(b.projectId), String(no), String(it.x1 == null ? '' : it.x1).trim(), String(it.x2 == null ? '' : it.x2).trim(), t, b.user || '', vib ? JSON.stringify(vib) : oldDetail];
    writes.push([row, vals]);
    det.push(no + '. ' + def.name + (vib ? ' ' + vibText_(vib) : ' X1=' + (vals[2] || '-') + ', X2=' + (vals[3] || '-')));
  });
  writes.forEach(([row, vals]) => { if (row < 0) appendText_(sh, vals); else sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]); });
  touchProject_(prow, b.user);
  history_(b.user, 'measure', proj, null, (mfg ? '제조 · ' : '') + det.join(' / '));
  return bootstrap_();
}

// 진동 측정값 detail: keep only numeric-looking values and short file labels
// keys: L=LONG/LEFT, S=SHORT/RIGHT (LT/RT = v79 이전 LEFT/RIGHT 별도 기록, 읽기 호환용)
const VIB_KEYS = [['L', 'LONG/LEFT'], ['S', 'SHORT/RIGHT'], ['LT', 'LEFT'], ['RT', 'RIGHT']];
function vibClean_(v) {
  const o = {};
  ['x1', 'x2'].forEach(h => { const src = v[h] || {}; o[h] = {};
    VIB_KEYS.forEach(([k]) => { const c = src[k] || {}; const val = String(c.v == null ? '' : c.v).trim().slice(0, 20); o[h][k] = { v: val, f: val ? String(c.f || '').trim().slice(0, 40) : '' }; });
  });
  return o;
}
// three-way per cell (X1/X2 × LONG/LEFT, SHORT/RIGHT): cells the user did not change keep the sheet value
function vibRead_(d) { // stored JSON -> {x1:{L,S},x2:{L,S}}; v79 이전 LT/RT는 L/S로 합침 (큰 값)
  let o = null; try { o = d ? (typeof d === 'string' ? JSON.parse(d) : d) : null; } catch (_) { o = null; }
  const c = (h, k) => { const x = (o && o[h] && o[h][k]) || {}; return { v: norm3_(x.v), f: norm3_(x.f) }; };
  const pick = (a, b) => (!b.v ? a : !a.v || Number(b.v) > Number(a.v) ? b : a);
  const hh = h => ({ L: pick(c(h, 'L'), c(h, 'LT')), S: pick(c(h, 'S'), c(h, 'RT')) });
  return { x1: hh('x1'), x2: hh('x2') };
}
function vibMerge_(nv, prev, cur, label, who, force) {
  const p = vibRead_(prev), c = vibRead_(cur), bad = []; let kept = false;
  ['x1', 'x2'].forEach(h => [['L', 'LONG/LEFT'], ['S', 'SHORT/RIGHT']].forEach(([k, l]) => {
    const n = nv[h][k], pv = p[h][k].v, cv = c[h][k].v;
    if (n.v === pv) { if (cv !== n.v) { nv[h][k] = c[h][k]; kept = true; } return; }
    if (!force && cv !== pv && cv !== n.v) bad.push(label + ' ' + h.toUpperCase() + ' ' + l);
  }));
  if (bad.length) { const e = new Error('다른 사람이 먼저 수정한 항목입니다: ' + bad.join(', ') + (who ? ' (' + who + ')' : '')); e.code = 'CONFLICT'; throw e; }
  return { vib: nv, kept: kept };
}
function vibMax_(h) { return ['L', 'S'].map(k => h[k].v).filter(x => x !== '' && isFinite(Number(x))).reduce((m, x) => (m === '' || Number(x) > Number(m) ? x : m), ''); }
function vibText_(v) {
  return ['x1', 'x2'].map(h => { const ks = VIB_KEYS.filter(([k]) => v[h][k].v); return h.toUpperCase() + ' ' + (ks.length ? ks.map(([k, l]) => l + '=' + v[h][k].v + (v[h][k].f ? '(' + v[h][k].f + ')' : '')).join(' ') : '-'); }).join(' / ');
}

// ===== FAT 그래프 PNG (측정값 업로드와 함께 Drive 저장) =====
// One PNG per project + track(qa/mfg) + step + hand(X1/X2); re-upload replaces it (old file → Drive trash). Served via fatGraph_ (base64).
const FATGR_HEAD = ['projectId', 'track', 'stepNo', 'hand', 'fileId', 'fileName', 'size', 'updatedAt', 'updatedBy'];
const FATGR_MAX_BYTES = 2 * 1024 * 1024;
function fatGraphFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FATGR_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { /* recreate */ } }
  const f = DriveApp.createFolder('Track FAT 그래프');
  props.setProperty('FATGR_FOLDER_ID', f.getId());
  return f;
}
function saveFatGraph_(b) {
  if (b.track !== 'mfg' && b.track !== 'qa') throw new Error('측정값 구분(제조/품질)이 없습니다. 화면을 새로고침(Ctrl+F5)한 뒤 다시 시도하세요.');
  const no = Number(b.stepNo); const def = STEPS[no - 1];
  if (!def || !def.measure) throw new Error('측정 공정이 아닙니다.');
  const hand = b.hand === 'X2' ? 'X2' : 'X1';
  const bytes = Utilities.base64Decode(String(b.data || '').replace(/^data:image\/png;base64,/, ''));
  if (!bytes.length) throw new Error('그래프 이미지가 없습니다.');
  if (bytes.length > FATGR_MAX_BYTES) throw new Error('그래프 이미지는 2MB 이하만 올릴 수 있습니다.');
  const prow = projectRow_(b.projectId);
  const proj = rowObj_('Projects', prow);
  const sh = tableSheet_('FatGraphs', FATGR_HEAD);
  const old = findRow_(sh, r => String(r[0]) === String(b.projectId) && String(r[1]) === b.track && Number(r[2]) === no && String(r[3]) === hand);
  if (old > 0) {
    const fid = String(sh.getRange(old, 5).getValue());
    if (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (_) { /* already gone */ } }
  }
  const name = String(b.fileName || (proj.projectName + '_' + hand + '_' + (def.name || ''))).replace(/[\\\/:*?"<>|]/g, '_').replace(/\.png$/i, '') + '.png';
  const file = fatGraphFolder_().createFile(Utilities.newBlob(bytes, 'image/png', name));
  const t = now_();
  const vals = [String(b.projectId), b.track, String(no), hand, file.getId(), name, String(bytes.length), t, b.user || ''];
  if (old > 0) sh.getRange(old, 1, 1, vals.length).setNumberFormat('@').setValues([vals]); else appendRowsText_(sh, [vals]);
  touchProject_(prow, b.user);
  history_(b.user, 'measure', proj, null, (b.track === 'mfg' ? '제조 · ' : '') + '그래프 업로드 ' + no + '. ' + def.name + ' ' + hand);
  return bootstrap_();
}
function fatGraph_(p) {
  const sheet = getDb_().getSheetByName('FatGraphs');
  const r = sheet ? readTable_('FatGraphs').filter(x => String(x.projectId) === String(p.id) && String(x.track) === String(p.track) && Number(x.stepNo) === Number(p.no) && String(x.hand) === String(p.hand))[0] : null;
  if (!r || !r.fileId) throw new Error('업로드된 그래프가 없습니다.');
  const blob = DriveApp.getFileById(String(r.fileId)).getBlob();
  return { name: String(r.fileName), updatedAt: String(r.updatedAt || ''), data: Utilities.base64Encode(blob.getBytes()) };
}

function saveSummary_(b) {
  if (b.track === 'mfg') { // 제조 요약: MfgSummary (one row per project)
    const prow = projectRow_(b.projectId);
    const sh = tableSheet_('MfgSummary', ['projectId', 'summaryProgress', 'summaryIssue', 'updatedAt', 'updatedBy']);
    const row = findRow_(sh, r => String(r[0]) === String(b.projectId));
    const cr = row < 0 ? ['', '', '', '', ''] : sh.getRange(row, 1, 1, 5).getValues()[0];
    const co = { summaryProgress: cr[1], summaryIssue: cr[2], updatedAt: cr[3], updatedBy: cr[4] };
    const sv = Object.assign(co, merge3_(b, b.prev, co, { summaryProgress: '진행사항 요약', summaryIssue: '이슈사항 요약' }, who3_(co)));
    const vals = [String(b.projectId), String(sv.summaryProgress || ''), String(sv.summaryIssue || ''), now_(), b.user || ''];
    if (row < 0) appendText_(sh, vals); else sh.getRange(row, 1, 1, vals.length).setNumberFormat('@').setValues([vals]);
    touchProject_(prow, b.user);
    history_(b.user, 'saveSummary', rowObj_('Projects', prow), null, '제조 · 진행: ' + (b.summaryProgress || '-') + ' / 이슈: ' + (b.summaryIssue || '-'));
    return bootstrap_();
  }
  const ps = getDb_().getSheetByName('Projects');
  const row = projectRow_(b.projectId);
  const h = SHEETS.Projects;
  const co = rowObj_('Projects', row);
  const sv = Object.assign({}, co, merge3_(b, b.prev, co, { summaryProgress: '진행사항 요약', summaryIssue: '이슈사항 요약' }, who3_(co)));
  ps.getRange(row, h.indexOf('summaryProgress') + 1, 1, 2).setNumberFormat('@').setValues([[String(sv.summaryProgress || ''), String(sv.summaryIssue || '')]]);
  touchProject_(row, b.user);
  history_(b.user, 'saveSummary', rowObj_('Projects', row), null, '진행: ' + (b.summaryProgress || '-') + ' / 이슈: ' + (b.summaryIssue || '-'));
  return bootstrap_();
}

// mark an active project as shipped (slot cleared) — used when its current step is set to 출하완료
function shipRow_(row, user) {
  const ps = getDb_().getSheetByName('Projects');
  const proj = rowObj_('Projects', row);
  if (proj.state !== 'active') return;
  ps.getRange(row, 2).setValue('');
  ps.getRange(row, SHEETS.Projects.indexOf('state') + 1).setValue('shipped');
  history_(user, 'shipped', proj, null, '출하완료 공정 지정' + (proj.slot ? ' / ' + proj.slot + '번 비움' : ''));
}

function release_(b) {
  const ps = getDb_().getSheetByName('Projects');
  const row = projectRow_(b.projectId);
  const proj = rowObj_('Projects', row);
  const state = b.state === 'removed' ? 'removed' : 'shipped';
  ps.getRange(row, 2).setValue('');
  ps.getRange(row, SHEETS.Projects.indexOf('state') + 1).setValue(state);
  touchProject_(row, b.user);
  history_(b.user, state, proj, null, proj.slot ? proj.slot + '번 비움' : '');
  return bootstrap_();
}

function saveNote_(b) {
  const id = String(b.id || '').trim();
  if (!id) throw new Error('기타사항 칸 ID가 필요합니다.');
  const sh = getDb_().getSheetByName('Notes');
  if (String(sh.getRange(1, 5).getValue()) !== 'style') sh.getRange(1, 5).setValue('style'); // text size/weight column
  const row = findRow_(sh, r => r[0] === id);
  if (row > 0 && b.prev) { const c = sh.getRange(row, 1, 1, 4).getValues()[0]; if (merge3_(b, b.prev, { content: c[1] }, { content: '내용' }, who3_({ updatedAt: c[2], updatedBy: c[3] })).content === undefined) return bootstrap_(); } // nothing changed: a newer text by someone else stays
  const vals = [[id, String(b.content || ''), now_(), b.user || '', String(b.style || '')]];
  if (row < 0) appendText_(sh, vals[0]); else sh.getRange(row, 1, 1, 5).setNumberFormat('@').setValues(vals);
  history_(b.user, 'note', null, null, id + ': ' + String(b.content || '').replace(/^<!--rt-->/, '').replace(/<br\s*\/?>|<\/div>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  return bootstrap_();
}

// steps before stepNo: not completed -> 완료 (work done, records just not entered) ; steps from stepNo: 생략 -> 대기
// a step counts as done when it is before the start step; starting at the last step (출하완료) means everything is done
// first step of the parallel group containing step n (n itself when not grouped)
function groupStart_(n, defs) {
  defs = defs || STEPS;
  const d = defs[n - 1];
  if (!d || !d.par) return n;
  return Math.min.apply(null, defs.filter(s => s.par === d.par).map(s => s.no));
}
// starting at a grouped step keeps every step of that group open
function startDone_(no, start, mfg) { return mfg ? no < groupStart_(start, MFG_STEPS) : (no < groupStart_(start) || start >= STEPS.length); }
function mfgSkipDetail_(n) { return n > MFG_STEPS.length ? '제조 전 공정 완료 처리' : '제조 ' + n + '번 공정부터 진행 (이전 공정 완료 처리)'; }
function skipDetail_(n) { return n >= STEPS.length ? n + '. ' + STEPS[STEPS.length - 1].name + ' (전 공정 완료 처리, 출하완료로 이동)' : n + '번 공정부터 진행 (이전 공정 완료 처리)'; }
function applySkip_(st, vals, pid, n, mfg) {
  const si = SHEETS.Steps.indexOf('status');
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][0]) !== String(pid)) continue;
    const no = Number(vals[i][1]); const s = vals[i][si];
    let ns = s;
    if (startDone_(no, n, mfg) && s !== '완료' && s !== '생략') ns = '완료';
    if (!startDone_(no, n, mfg) && s === '생략') ns = '대기';
    if (ns !== s) { st.getRange(i + 1, si + 1, 1, 1).setNumberFormat('@').setValue(ns); vals[i][si] = ns; }
  }
}
function skipTo_(b) {
  const n = Number(b.stepNo);
  if (!n) throw new Error('시작 공정이 필요합니다.');
  const mfg = b.track === 'mfg';
  const st = mfg ? mfgSheet_() : getDb_().getSheetByName('Steps');
  applySkip_(st, st.getDataRange().getValues(), b.projectId, n, mfg);
  const prow = projectRow_(b.projectId);
  touchProject_(prow, b.user);
  history_(b.user, 'skip', rowObj_('Projects', prow), null, mfg ? mfgSkipDetail_(n) : skipDetail_(n));
  if (!mfg && n >= STEPS.length) shipRow_(prow, b.user);
  return bootstrap_();
}
// apply the same current step to several projects at once
function bulkSkipTo_(b) {
  const n = Number(b.stepNo);
  const ids = Array.isArray(b.projectIds) ? b.projectIds.map(String) : [];
  if (!n || !ids.length) throw new Error('대상과 공정이 필요합니다.');
  const mfg = b.track === 'mfg';
  const st = mfg ? mfgSheet_() : getDb_().getSheetByName('Steps');
  const vals = st.getDataRange().getValues();
  ids.forEach(pid => {
    let prow;
    try { prow = projectRow_(pid); } catch (_) { return; }
    applySkip_(st, vals, pid, n, mfg);
    touchProject_(prow, b.user);
    history_(b.user, 'skip', rowObj_('Projects', prow), null, '일괄 지정: ' + (mfg ? mfgSkipDetail_(n) : skipDetail_(n)));
    if (!mfg && n >= STEPS.length) shipRow_(prow, b.user);
  });
  return bootstrap_();
}

function updateProject_(b) {
  const ps = getDb_().getSheetByName('Projects');
  const row = projectRow_(b.projectId);
  const proj = rowObj_('Projects', row);
  const name = String(b.projectName || '').trim();
  if (!name) throw new Error('프로젝트명이 필요합니다.');
  if (name !== proj.projectName && readTable_('Projects').some(p => p.state === 'active' && p.projectName === name && p.id !== proj.id)) {
    throw new Error('이미 등록된 진행중 프로젝트입니다.');
  }
  ps.getRange(row, SHEETS.Projects.indexOf('projectName') + 1).setNumberFormat('@').setValue(name);
  touchProject_(row, b.user);
  history_(b.user, 'edit', { id: proj.id, projectName: name, slot: proj.slot }, null, proj.projectName + ' → ' + name);
  return bootstrap_();
}

function restore_(b) {
  const ps = getDb_().getSheetByName('Projects');
  const row = projectRow_(b.projectId);
  const proj = rowObj_('Projects', row);
  if (readTable_('Projects').some(p => p.state === 'active' && p.projectName === proj.projectName && p.id !== proj.id)) {
    throw new Error('같은 이름의 진행중 프로젝트가 있습니다.');
  }
  ps.getRange(row, 2).setValue(''); // always comes back 미배치: its old slot may be taken
  ps.getRange(row, SHEETS.Projects.indexOf('state') + 1).setValue('active');
  touchProject_(row, b.user);
  history_(b.user, 'restore', proj, null, '진행중으로 복원 (미배치)');
  return bootstrap_();
}

// ===== Sync tab (reference sheet -> Projects) =====
function syncSheet_() {
  const ss = getDb_();
  let sh = ss.getSheetByName('SyncState');
  if (!sh) {
    sh = ss.insertSheet('SyncState');
    sh.getRange(1, 1, 1, SHEETS.SyncState.length).setValues([SHEETS.SyncState]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

// items: [{ name, startStep, slot }] ; existing names are skipped, unusable slots fall back to 미배치
function syncProjects_(b) {
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length) throw new Error('동기화할 프로젝트가 없습니다.');
  const ss = getDb_();
  const all = readTable_('Projects').filter(p => p.state === 'active' || p.state === 'shipped');
  const taken = {};
  const occ = {};
  all.forEach(p => { taken[p.projectName] = true; if (p.state === 'active' && p.slot !== '') occ[Number(p.slot)] = true; });
  const user = b.user || '';
  const t = now_();
  const base = 'P' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss');
  const pRows = [], sRows = [], hRows = [], skipped = [], mfgNew = [], mfgDone = [];
  items.forEach((it, k) => {
    const name = String(it.name || '').trim();
    if (!name) return;
    if (taken[name]) { skipped.push(name); return; }
    taken[name] = true;
    const start = Math.min(Math.max(Number(it.startStep) || 1, 1), STEPS.length);
    const ship = start >= STEPS.length;
    let slot = it.slot && !ship ? Number(it.slot) : '';
    let note = ship ? ' / 출하완료로 등록' : '';
    if (slot && (occ[slot] || (isPackSlot_(slot) && start < PACK_MIN_STEP))) { note = ' (' + slot + '번 배치 불가 → 미배치)'; slot = ''; }
    if (slot) occ[slot] = true;
    const id = cid_(it.cid, 'P') || base + ('00' + k).slice(-3) + Math.floor(Math.random() * 90 + 10);
    pRows.push([id, String(slot), name, ship ? 'shipped' : 'active', '', '', t, user, t, user]);
    STEPS.forEach(s => sRows.push([id, s.no, s.name, startDone_(s.no, start) ? '완료' : '대기', '', '', '', '', '', s.file, '', '', '', '']));
    (start > 1 || ship ? mfgDone : mfgNew).push(id);
    hRows.push(histArr_(user, 'sync', { id: id, projectName: name, slot: slot }, null,
      '참조 시트 동기화 · ' + (slot ? slot + '번 배치' : '미배치') + (start > 1 ? ' / ' + start + '번 공정부터 시작 (이전 공정 완료 처리)' : '') + note));
  });
  if (pRows.length) {
    appendRowsText_(ss.getSheetByName('Projects'), pRows);
    const st = ss.getSheetByName('Steps');
    st.getRange(st.getLastRow() + 1, 1, sRows.length, sRows[0].length).setValues(sRows);
    appendRowsText_(ss.getSheetByName('History'), hRows);
    if (mfgNew.length) addMfgRows_(mfgNew, false);
    if (mfgDone.length) addMfgRows_(mfgDone, true);
  }
  return Object.assign(bootstrap_(), { syncResult: { created: pRows.length, skipped: skipped } });
}

// cancel sync = remove the (active) projects from the board/management list; history is kept
function unsync_(b) {
  const ids = Array.isArray(b.projectIds) ? b.projectIds.map(String) : [];
  if (!ids.length) throw new Error('취소할 프로젝트가 없습니다.');
  const ss = getDb_();
  const ps = ss.getSheetByName('Projects');
  const si = SHEETS.Projects.indexOf('state') + 1;
  const hRows = [];
  readTable_('Projects').forEach(p => {
    if (ids.indexOf(String(p.id)) === -1 || p.state !== 'active') return;
    ps.getRange(p._row, 2).setValue('');
    ps.getRange(p._row, si).setValue('removed');
    touchProject_(p._row, b.user);
    hRows.push(histArr_(b.user, 'unsync', p, null, p.slot !== '' ? p.slot + '번 비움' : ''));
  });
  appendRowsText_(ss.getSheetByName('History'), hRows);
  return bootstrap_();
}

// exclude (on=true) / include (on=false) reference rows from the sync list
function exclude_(b) {
  const names = Array.isArray(b.names) ? b.names.map(n => String(n).trim()).filter(String) : [];
  if (!names.length) throw new Error('대상이 없습니다.');
  const on = b.on !== false;
  const sh = syncSheet_();
  const cur = {};
  readTable_('SyncState').forEach(r => { cur[String(r.name)] = r._row; });
  const t = now_();
  const add = [], del = [], hRows = [];
  names.forEach(n => {
    if (on) {
      if (cur[n]) sh.getRange(cur[n], 2, 1, 3).setValues([['excluded', t, b.user || '']]);
      else add.push([n, 'excluded', t, b.user || '']);
    } else if (cur[n]) del.push(cur[n]);
    hRows.push(histArr_(b.user, on ? 'exclude' : 'include', { id: '', projectName: n, slot: '' }, null, ''));
  });
  appendRowsText_(sh, add);
  del.sort((x, y) => y - x).forEach(r => sh.deleteRow(r));
  appendRowsText_(getDb_().getSheetByName('History'), hRows);
  return bootstrap_();
}

// ===== Nonconformance (부적합 처리현황) =====
function ncrSheet_() {
  const ss = getDb_();
  let sh = ss.getSheetByName('Ncr');
  if (!sh) {
    sh = ss.insertSheet('Ncr');
    sh.getRange(1, 1, 1, SHEETS.Ncr.length).setValues([SHEETS.Ncr]).setFontWeight('bold');
    sh.setFrozenRows(1);
  } else if (sh.getMaxColumns() < SHEETS.Ncr.length || String(sh.getRange(1, SHEETS.Ncr.length).getValue()) !== 'gone') { // before v85: no id / gone columns
    if (sh.getMaxColumns() < SHEETS.Ncr.length) sh.insertColumnsAfter(sh.getMaxColumns(), SHEETS.Ncr.length - sh.getMaxColumns());
    sh.getRange(1, 1, 1, SHEETS.Ncr.length).setValues([SHEETS.Ncr]).setFontWeight('bold');
  }
  return sh;
}
// records up to 2026 keep the plain NO. they were saved with
function yearNo_(year, no) { return Number(year) > 2026 ? year + '-' + no : String(no); }
const ncrNorm_ = (v) => String(v || '').replace(/\s+/g, '').toUpperCase();
// read the source tab (hidden rows included: getValues ignores row visibility); header row found by text
// year tabs: '부적합 처리현황' (gid tab: collects every year since 2026, so its NO. stay plain numbers whatever its title says) and '부적합 처리현황 (2027)', newest two years. A tab that cannot be read is skipped
// (its year stays out of `years`, so nothing of that year is hidden); an error is thrown only when no tab can be read.
function readNcrSource_() {
  const tabs = [];
  SpreadsheetApp.openById(NCR_SPREADSHEET_ID).getSheets().forEach(sh => {
    const m = sh.getName().replace(/\s+/g, '').match(/^부적합처리현황(?:\((20\d{2})년?\))?$/);
    if (!m && sh.getSheetId() !== NCR_SHEET_GID) return;
    let y = sh.getSheetId() === NCR_SHEET_GID ? 2026 : m && m[1] ? Number(m[1]) : 0;
    if (!y) { const t = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].join(' ').match(/(20\d{2})\s*년/) : null; y = t ? Number(t[1]) : 2026; }
    if (y >= 2026 && !tabs.some(t => t.y === y)) tabs.push({ sh: sh, y: y });
  });
  if (!tabs.length) throw new Error('부적합 시트(' + NCR_SHEET_NAME + ')를 찾을 수 없습니다.');
  const out = [], errs = [];
  out.years = [];
  tabs.sort((a, b) => a.y - b.y).slice(-2).forEach(t => {
    try { readNcrTab_(t.sh, t.y).forEach(o => out.push(o)); out.years.push(t.y); }
    catch (e) { errs.push(t.sh.getName() + ': ' + (e.message || e)); }
  });
  if (!out.years.length) throw new Error(errs.join(' / '));
  if (errs.length) console.error('ncr source ' + errs.join(' / '));
  return out;
}
function readNcrTab_(sh, yr) {
  const vals = sh.getDataRange().getDisplayValues();
  let hr = -1;
  for (let i = 0; i < Math.min(vals.length, 10); i++) { if (vals[i].some(c => ncrNorm_(c).indexOf('발주프로젝트') !== -1)) { hr = i; break; } }
  if (hr < 0) throw new Error('부적합 시트에서 "발주 프로젝트 명" 헤더를 찾을 수 없습니다.');
  const head = vals[hr].map(ncrNorm_);
  const col = {};
  NCR_HEAD.forEach(([f, t]) => { const k = head.findIndex(h => h.indexOf(ncrNorm_(t)) !== -1); if (k !== -1) col[f] = k; });
  if (col.no === undefined) col.no = 0;
  if (col.done === undefined) col.done = col.no + 1;
  if (col.partNo !== undefined) col.qty = col.partNo + 1;
  if (col.project === undefined) throw new Error('발주 프로젝트 명 열을 찾을 수 없습니다.');
  // NO. restarts at 1 every year: from 2027 on the key is 'YYYY-NO'
  return vals.slice(hr + 1).map(r => {
    const o = {};
    Object.keys(col).forEach(f => { o[f] = String(r[col[f]] === undefined ? '' : r[col[f]]).trim(); });
    if (o.no) o.no = yearNo_(yr, o.no);
    return o;
  }).filter(o => o.no && o.project);
}
// ---------- pairing saved rows with sheet rows ----------
// The sheet's NO. is a row-number formula: adding or deleting a row shifts every later number. Rows are therefore paired by content
// (keys, strictest first; the same number wins between equal rows), and by number only when `same` says it is the same row with corrected text.
// Hidden rows (gone / deleted) come after the rows on screen, so an old copy never takes the place of a row someone checked.
// part (optional): row -> 품명+품번. Rows with the same text but another part are different rows unless their number is the same too.
function matchRows_(db, src, noOf, keys, same, part) {
  const hit = src.map(() => null), used = {};
  const take = (j, i) => { hit[j] = db[i]; used[i] = true; };
  const off = d => !!(d.gone || d.deleted);
  const sameNo = (d, s) => !!s.no && noOf(d) === s.no, alike = (d, s) => !part || !part(d) || !part(s) || part(d) === part(s);
  keys.forEach(key => {
    const by = {};
    db.forEach((d, i) => { const k = used[i] ? '' : key(d); if (k) (by[k] = by[k] || []).push(i); });
    const sk = src.map((s, j) => (hit[j] ? '' : key(s)));
    [false, true].forEach(h => [sameNo, alike].forEach(fit => src.forEach((s, j) => {
      const l = !hit[j] && sk[j] && by[sk[j]]; if (!l) return;
      const i = l.filter(x => !used[x] && off(db[x]) === h && fit(db[x], s))[0]; if (i !== undefined) take(j, i);
    })));
  });
  const no = {};
  db.forEach((d, i) => { if (!used[i]) (no[noOf(d)] = no[noOf(d)] || []).push(i); });
  src.forEach((s, j) => { if (hit[j] || !s.no || !no[s.no]) return; const i = no[s.no].filter(x => !used[x] && same(db[x], s))[0]; if (i !== undefined) take(j, i); });
  return { hit: hit, left: db.filter((_, i) => !used[i]) };
}
// month and day only: the same date reads '12/29', '2026.12.29' or '2026. 1. 5' depending on the cell format
const dayKey_ = (v) => { const p = String(v || '').match(/\d+/g) || [], i = p.length > 2 && p[2].length < 4 ? 1 : 0; return p.length < 2 ? ncrNorm_(v) : ('0' + p[i]).slice(-2) + ('0' + p[i + 1]).slice(-2); };
const rowKey_ = (fs, need) => (o => (need && !ncrNorm_(o[need]) ? '' : fs.map(f => (f === 'date' ? dayKey_ : ncrNorm_)(o[f])).join('|')));
const noYear_ = (no) => { const m = String(no).match(/^(20\d{2})-/); return m ? Number(m[1]) : 2026; };
// rows that left the sheet are hidden, never deleted; a sudden large drop (sheet being edited, new year's list) hides nothing
const goneOk_ = (gone, live) => gone <= 30 || gone <= live * 0.25;

const isTrue_ = (v) => v === true || String(v).toUpperCase() === 'TRUE';
const NCR_BY_SHEET = '시트'; // updatedBy when 처리완료 came from the sheet
// one-way sync: new row -> append; known row -> every field follows the sheet.
// 처리완료: done in the sheet = done on the site. Not done in the sheet: a check made on the site stays, one that came from the sheet is taken back.
function syncNcr_(b) {
  const src = b._src || readNcrSource_();
  const names = {};
  readTable_('Projects').filter(p => p.state === 'active' || p.state === 'shipped').forEach(p => { names[ncrNorm_(p.projectName)] = true; });
  const rows = src.filter(o => names[ncrNorm_(o.project)]);
  const sh = ncrSheet_(), H = SHEETS.Ncr, t = now_(), user = b.user || '';
  const db = readTable_('Ncr').filter(r => String(r.no) !== '').map(r => { const o = { _row: r._row }; H.forEach(k => { o[k] = String(r[k] === undefined || r[k] === null ? '' : r[k]); }); o.done = isTrue_(r.done); return o; });
  db.sort((x, y) => (x.gone ? 1 : 0) - (y.gone ? 1 : 0) || x._row - y._row);
  const live = db.filter(r => !r.gone).length;
  const inYear = f => (o => { const k = f(o); return k && noYear_(o.no) + '|' + k; }); // dates have no year: never pair rows of different years
  const m = matchRows_(db, rows, d => d.no, [
    rowKey_(['date', 'project', 'item', 'partNo', 'qty', 'vendor', 'defect', 'finder', 'content']),
    rowKey_(['date', 'project', 'item', 'partNo', 'defect', 'content'], 'content'),
    rowKey_(['date', 'project', 'content'], 'content'),
  ].map(inYear), (d, s) => ncrNorm_(d.project) === ncrNorm_(s.project) && (d.content && ncrNorm_(d.content) === ncrNorm_(s.content) || dayKey_(d.date) === dayKey_(s.date) && ncrNorm_(d.item + d.partNo) === ncrNorm_(s.item + s.partNo)));
  const n = { added: 0, filled: 0, done: 0, moved: 0, hidden: 0 }, add = [], dirty = {};
  const base = 'N' + Date.now().toString(36); let seq = 0;
  const newId = () => base + (seq++).toString(36);
  rows.forEach((s, i) => {
    const d = m.hit[i], sd = isTrue_(s.done);
    if (!d) { n.added++; const o = Object.assign({}, s, { done: sd ? 'TRUE' : 'FALSE', syncedAt: t, updatedAt: '', updatedBy: '', id: newId(), gone: '' }); add.push(H.map(k => o[k] || '')); return; }
    let ch = false;
    if (NCR_FIELDS.some(f => d[f] !== (s[f] || ''))) { NCR_FIELDS.forEach(f => { d[f] = s[f] || ''; }); n.filled++; ch = true; }
    if (d.no !== s.no) { d.no = s.no; n.moved++; ch = true; }
    if (d.gone) { d.gone = ''; ch = true; }
    const nd = sd || (d.done && !(d.updatedBy === '' || d.updatedBy === NCR_BY_SHEET));
    if (nd !== d.done) { d.done = nd; d.updatedAt = t; d.updatedBy = NCR_BY_SHEET; n.done++; ch = true; }
    if (!d.id) { d.id = newId(); ch = true; }
    if (ch) { d.syncedAt = t; dirty[d._row] = d; }
  });
  const gone = m.left.filter(d => !d.gone && src.years.indexOf(noYear_(d.no)) !== -1);
  if (goneOk_(gone.length, live)) gone.forEach(d => { d.gone = t; n.hidden++; dirty[d._row] = d; });
  else console.warn('ncr sync ' + WS + ': ' + gone.length + '/' + live + ' rows missing in the sheet - not hidden');
  db.forEach(d => { if (!d.id) { d.id = newId(); dirty[d._row] = d; } });
  const rs = Object.keys(dirty).map(Number);
  if (rs.length) { // one read + one write for all changed rows
    const r0 = Math.min.apply(null, rs), r1 = Math.max.apply(null, rs);
    const rg = sh.getRange(r0, 1, r1 - r0 + 1, H.length), v = rg.getValues().map(r => r.map(x => (x instanceof Date ? fmtDate_(x) : x === true ? 'TRUE' : x === false ? 'FALSE' : String(x === null || x === undefined ? '' : x))));
    rs.forEach(r => { const d = dirty[r]; v[r - r0] = H.map(k => (k === 'done' ? (d.done ? 'TRUE' : 'FALSE') : d[k])); });
    rg.setNumberFormat('@').setValues(v);
  }
  appendRowsText_(sh, add);
  PropertiesService.getScriptProperties().setProperty(wsKey_('NCR_SYNCED_AT'), t);
  // hourly auto sync logs only when something changed
  const any = n.added || n.filled || n.done || n.moved || n.hidden;
  if (!b.auto || any) appendRowsText_(getDb_().getSheetByName('History'), [histArr_(user, 'ncrSync', { id: '', projectName: '', slot: '' }, null, (b.auto ? '자동 · ' : '') + '신규 ' + n.added + '건 / 내용 변경 ' + n.filled + '건 / 완료 반영 ' + n.done + '건 / 번호 변경 ' + n.moved + '건 / 시트에 없어 숨김 ' + n.hidden + '건')]);
  if (b.auto) return n;
  return Object.assign(bootstrap_(), { ncrResult: Object.assign({ matched: rows.length }, n) });
}
// ids = row ids (NO. can shift in the sheet); nos: pages opened before v85
function setNcrDone_(b) {
  const ids = Array.isArray(b.ids) ? b.ids.map(String) : [], nos = !ids.length && Array.isArray(b.nos) ? b.nos.map(String) : [];
  if (!ids.length && !nos.length) throw new Error('대상이 없습니다.');
  const on = b.done !== false;
  const sh = ncrSheet_();
  const t = now_();
  const hRows = [];
  readTable_('Ncr').forEach(r => {
    if (r.gone || (ids.length ? ids.indexOf(String(r.id)) === -1 : nos.indexOf(String(r.no)) === -1)) return;
    sh.getRange(r._row, 2).setNumberFormat('@').setValue(on ? 'TRUE' : 'FALSE');
    sh.getRange(r._row, SHEETS.Ncr.indexOf('updatedAt') + 1, 1, 2).setNumberFormat('@').setValues([[t, b.user || '사이트']]);
    hRows.push(histArr_(b.user, on ? 'ncrDone' : 'ncrUndone', { id: '', projectName: r.project, slot: '' }, null, 'NO ' + r.no + ' · ' + (r.item || '') + ' · ' + (r.content || '')));
  });
  if (!hRows.length) throw new Error('부적합 건을 찾을 수 없습니다. 새로고침한 뒤 다시 시도하세요.');
  appendRowsText_(getDb_().getSheetByName('History'), hRows);
  return bootstrap_();
}

// ===== 사용자 목록 (상단 사용자 선택, 담당자 자동 입력) — Users sheet, shared by every PC =====
// users are shared by every workspace (kept in the 트랙 DB)
function usersDb_() { return WS === 'dev' ? openDb_(PropertiesService.getScriptProperties().getProperty('DB_ID')) : getDb_(); }
function usersSheet_() {
  const ss = usersDb_();
  let sh = ss.getSheetByName('Users');
  if (!sh) { sh = ss.insertSheet('Users'); sh.getRange(1, 1, 1, 3).setValues([['name', 'addedAt', 'addedBy']]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function addUser_(b) {
  const name = String(b.name || '').trim().slice(0, 30);
  if (!name) throw new Error('이름을 입력하세요.');
  const sh = usersSheet_();
  if (findRow_(sh, r => String(r[0]).trim() === name) < 0) appendRowsText_(sh, [[name, now_(), b.user || '']]);
  return bootstrap_();
}
function removeUser_(b) {
  const name = String(b.name || '').trim();
  const sh = usersSheet_();
  const row = findRow_(sh, r => String(r[0]).trim() === name);
  if (row > 0) sh.deleteRow(row);
  return bootstrap_();
}

// ===== 기타 탭: 협의사항 / 회의록 / 기타 (Board) + 참고자료 (RefFiles, 파일 본문은 Drive 폴더) =====
// read: anyone with the site (doGet board, loaded only when the tab opens); write: WRITE_KEY (품질 비밀번호)
const BOARD_HEAD = ['id', 'kind', 'date', 'author', 'attendees', 'content', 'applyDate', 'status', 'note', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'];
const BOARD_KINDS = { agree: '협의사항', minutes: '회의록', misc: '기타' };
const REFFILE_HEAD = ['id', 'title', 'author', 'date', 'desc', 'fileName', 'fileId', 'size', 'mime', 'url', 'createdAt', 'createdBy'];
const REF_MAX_BYTES = 20 * 1024 * 1024;
function tableSheet_(name, head) {
  const ss = getDb_();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function boardData_() {
  tableSheet_('Board', BOARD_HEAD); tableSheet_('RefFiles', REFFILE_HEAD);
  const strip = o => { delete o._row; Object.keys(o).forEach(k => { o[k] = String(o[k] === null || o[k] === undefined ? '' : o[k]); }); return o; };
  return { board: readTable_('Board').map(strip), refs: readTable_('RefFiles').map(strip), serverTime: now_() };
}
function saveBoard_(b) {
  const kind = String(b.kind || '');
  if (!BOARD_KINDS[kind]) throw new Error('잘못된 분류입니다.');
  if (!String(b.content || '').trim()) throw new Error('내용을 입력하세요.');
  if (kind === 'minutes' && b.status && ['보류', '검토', '승인'].indexOf(b.status) < 0) throw new Error('진행현황 값이 올바르지 않습니다.');
  const sh = tableSheet_('Board', BOARD_HEAD);
  const t = now_();
  const f = { kind: kind, date: b.date, author: b.author, attendees: b.attendees, content: b.content, applyDate: b.applyDate, status: b.status, note: b.note };
  const row = b.id ? findRow_(sh, r => String(r[0]) === String(b.id)) : -1;
  if (row > 0) {
    const cur = sh.getRange(row, 1, 1, BOARD_HEAD.length).getValues()[0];
    const co = {}; BOARD_HEAD.forEach((k, i) => { co[k] = cur[i]; });
    const set = merge3_(b, b.prev, co, { date: '날짜', author: '작성자', attendees: '참석자', content: '내용', applyDate: '적용일자', status: '진행현황', note: '비고' }, who3_(co));
    if (b.prev) Object.keys(f).forEach(k => { if (k !== 'kind' && set[k] === undefined) f[k] = norm3_(co[k]); });
    Object.keys(f).forEach(k => { cur[BOARD_HEAD.indexOf(k)] = String(f[k] || ''); });
    cur[BOARD_HEAD.indexOf('updatedAt')] = t; cur[BOARD_HEAD.indexOf('updatedBy')] = b.user || '';
    sh.getRange(row, 1, 1, BOARD_HEAD.length).setNumberFormat('@').setValues([cur.map(String)]);
  } else {
    const id = cid_(b.id, 'B') || 'B' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10);
    const o = Object.assign({ id: id, createdAt: t, createdBy: b.user || '', updatedAt: '', updatedBy: '' }, f);
    appendRowsText_(sh, [BOARD_HEAD.map(k => String(o[k] || ''))]);
  }
  history_(b.user, 'board', null, null, BOARD_KINDS[kind] + (row > 0 ? ' 수정' : ' 등록') + ': ' + String(b.content).slice(0, 60));
  return boardData_();
}
function deleteBoard_(b) {
  const sh = tableSheet_('Board', BOARD_HEAD);
  const row = findRow_(sh, r => String(r[0]) === String(b.id));
  if (row > 0) { const kind = String(sh.getRange(row, 2).getValue()); sh.deleteRow(row); history_(b.user, 'board', null, null, (BOARD_KINDS[kind] || kind) + ' 삭제'); }
  return boardData_();
}
// 참고자료: file (base64, ≤20MB) -> Drive folder 'Track 참고자료' (private; downloads go through refFile_) or a link only
function refFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('REF_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (_) { /* recreate */ } }
  const f = DriveApp.createFolder('Track 참고자료');
  props.setProperty('REF_FOLDER_ID', f.getId());
  return f;
}
function authorizeDrive() { return refFolder_().getName(); } // run once from the editor to grant Drive access
function saveRef_(b) {
  const title = String(b.title || '').trim();
  if (!title) throw new Error('제목을 입력하세요.');
  const sh = tableSheet_('RefFiles', REFFILE_HEAD);
  const t = now_();
  const o = { id: 'R' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmmss') + Math.floor(Math.random() * 90 + 10), title: title, author: b.author, date: b.date, desc: b.desc, fileName: '', fileId: '', size: '', mime: '', url: String(b.url || '').trim(), createdAt: t, createdBy: b.user || '' };
  if (b.data) {
    const bytes = Utilities.base64Decode(String(b.data));
    if (bytes.length > REF_MAX_BYTES) throw new Error('파일은 20MB 이하만 올릴 수 있습니다.');
    const file = refFolder_().createFile(Utilities.newBlob(bytes, b.mime || 'application/octet-stream', String(b.fileName || 'file')));
    o.fileName = file.getName(); o.fileId = file.getId(); o.size = String(bytes.length); o.mime = b.mime || '';
  }
  if (!o.fileId && !o.url) throw new Error('파일 또는 링크가 필요합니다.');
  if (o.url && !/^https?:\/\//i.test(o.url)) throw new Error('링크는 http:// 또는 https:// 로 시작해야 합니다.');
  appendRowsText_(sh, [REFFILE_HEAD.map(k => String(o[k] || ''))]);
  history_(b.user, 'board', null, null, '참고자료 등록: ' + title);
  return boardData_();
}
function deleteRef_(b) {
  const sh = tableSheet_('RefFiles', REFFILE_HEAD);
  const row = findRow_(sh, r => String(r[0]) === String(b.id));
  if (row > 0) {
    const fid = String(sh.getRange(row, REFFILE_HEAD.indexOf('fileId') + 1).getValue());
    if (fid) { try { DriveApp.getFileById(fid).setTrashed(true); } catch (_) { /* already gone */ } } // Drive 휴지통 (30일 복구 가능)
    const title = String(sh.getRange(row, 2).getValue());
    sh.deleteRow(row);
    history_(b.user, 'board', null, null, '참고자료 삭제: ' + title);
  }
  return boardData_();
}
function refFile_(id) {
  const r = readTable_('RefFiles').filter(x => String(x.id) === String(id))[0];
  if (!r || !r.fileId) throw new Error('파일을 찾을 수 없습니다.');
  const blob = DriveApp.getFileById(String(r.fileId)).getBlob();
  return { name: String(r.fileName), mime: blob.getContentType(), data: Utilities.base64Encode(blob.getBytes()) };
}

// ===== 부적합 자동 동기화 (매 정각) =====
// Run installNcrTrigger() once from the editor (authorizes triggers). Each run re-schedules itself at the next full hour,
// and a 1-hour backstop trigger restarts the chain if a run is ever missed.
function autoSyncNcr() {
  const props = PropertiesService.getScriptProperties(), lock = LockService.getScriptLock();
  try { scheduleNextNcr_(); } catch (e) { console.error('schedule: ' + e); }
  // the backstop trigger only works when the hourly chain has stopped (no finished run in the last 40 minutes)
  if (Date.now() - Number(props.getProperty('AUTO_SYNC_DONE') || 0) < 40 * 60000 && new Date().getMinutes() > 5) return;
  const locked = (fn) => { if (!lock.tryLock(60000)) throw new Error('lock'); try { fn(); SpreadsheetApp.flush(); } finally { lock.releaseLock(); } };
  let src = null; // 부적합 처리현황 is read once, without the lock
  try { src = readNcrSource_(); } catch (e) { console.error('autoSyncNcr source: ' + e); }
  ['track', 'dev'].forEach(ws => {
    useWs_(ws);
    if (ws === 'dev' && !props.getProperty('DEV_DB_ID')) return; // 개발 DB not created yet
    try { migrate_(); if (src) locked(() => syncNcr_({ user: 'auto', auto: true, _src: src })); } catch (e) { console.error('autoSyncNcr ' + ws + ': ' + e); }
  });
  try { bizAutoSync_(locked); } catch (e) { console.error('autoSyncNcr biz: ' + e); } // 비즈타워 이슈 (Biz.gs)
  props.setProperty('AUTO_SYNC_DONE', String(Date.now()));
}
function scheduleNextNcr_() {
  const back = PropertiesService.getScriptProperties().getProperty('NCR_BACKSTOP');
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'autoSyncNcr' && t.getEventType() === ScriptApp.EventType.CLOCK && t.getUniqueId() !== back)
    .forEach(t => ScriptApp.deleteTrigger(t));
  const next = new Date(); next.setMinutes(0, 0, 0); next.setHours(next.getHours() + 1);
  ScriptApp.newTrigger('autoSyncNcr').timeBased().at(next).create();
}
function installNcrTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'autoSyncNcr').forEach(t => ScriptApp.deleteTrigger(t));
  const back = ScriptApp.newTrigger('autoSyncNcr').timeBased().everyHours(1).create();
  PropertiesService.getScriptProperties().setProperty('NCR_BACKSTOP', back.getUniqueId());
  scheduleNextNcr_();
  return ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'autoSyncNcr').length + ' triggers';
}

// ===== 제조 track (MfgSteps) =====
function mfgSheet_() {
  const ss = getDb_();
  let sh = ss.getSheetByName('MfgSteps');
  if (!sh) {
    sh = ss.insertSheet('MfgSteps');
    sh.getRange(1, 1, 1, SHEETS.MfgSteps.length).setValues([SHEETS.MfgSteps]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
// done=true: 제조 already finished (quality work started / shipped) -> all 완료
function addMfgRows_(ids, done) {
  if (!ids.length || WS === 'dev') return; // 개발 has no 제조 track
  const sh = mfgSheet_();
  const rows = [];
  ids.forEach(id => MFG_STEPS.forEach(s => rows.push([id, String(s.no), s.name, done ? '완료' : '대기', '', '', '', '', '', String(s.file), '', '', '', ''])));
  appendRowsText_(sh, rows);
}
// v2: rebuild every project's 제조 rows in the new order (records kept by step name)
function migrateMfg2_(stamp) {
  const ss = getDb_();
  const sh = mfgSheet_();
  sh.copyTo(ss).setName('MfgSteps_bak_' + stamp);
  const head = SHEETS.MfgSteps;
  const vals = sh.getDataRange().getValues(); vals.shift();
  const by = {}, order = [];
  vals.forEach(r => { const pid = String(r[0]); if (!pid) return; if (!by[pid]) { by[pid] = []; order.push(pid); } by[pid].push(r); });
  const si = head.indexOf('status');
  const out = [];
  order.forEach(pid => {
    const rows = by[pid];
    const allDone = rows.length > 0 && rows.every(r => r[si] === '완료' || r[si] === '생략');
    const map = {};
    rows.forEach(r => { const no = MFG_OLD_NAMES[String(r[2]).trim()]; if (no && !map[no]) map[no] = r; });
    MFG_STEPS.forEach(s => {
      const r = map[s.no];
      if (r) { const c = r.slice(0, head.length).map(v => (v instanceof Date ? fmtDate_(v) : String(v === null || v === undefined ? '' : v))); c[1] = String(s.no); c[2] = s.name; out.push(c); }
      else out.push([pid, String(s.no), s.name, allDone ? '완료' : '대기', '', '', '', '', '', String(s.file), '', '', '', '']);
    });
  });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(sh.getLastColumn(), head.length)).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, head.length).setNumberFormat('@').setValues(out);
  history_('system', 'steps', null, null, '제조 공정 10단계로 변경 (MFG_VERSION 2, 프로젝트 ' + order.length + '건, 백업 MfgSteps_bak_' + stamp + ')');
}
function migrateMfg_() {
  mfgSheet_();
  const have = {};
  readTable_('MfgSteps').forEach(r => { have[String(r.projectId)] = true; });
  const started = {};
  readTable_('Steps').forEach(s => { if (String(s.status) !== '대기') started[String(s.projectId)] = true; });
  const done = [], fresh = [];
  readTable_('Projects').filter(p => p.state === 'active' || p.state === 'shipped').forEach(p => {
    const id = String(p.id); if (have[id]) return;
    (p.state === 'shipped' || started[id] ? done : fresh).push(id);
  });
  addMfgRows_(done, true);
  addMfgRows_(fresh, false);
  history_('system', 'steps', null, null, '제조 공정 생성 (MFG_VERSION ' + MFG_VERSION + ', 완료 ' + done.length + ' / 대기 ' + fresh.length + ')');
}

// ===== Migrations (run once per version, lazily from doGet/doPost; sheets backed up first) =====
function migrate_() {
  const props = PropertiesService.getScriptProperties();
  if (WS === 'dev') return migrateDev_(props);
  if (props.getProperty('STEPS_VERSION') === STEPS_VERSION && props.getProperty('LAYOUT_VERSION') === LAYOUT_VERSION && props.getProperty('MFG_VERSION') === MFG_VERSION) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmm');
    if (props.getProperty('STEPS_VERSION') !== STEPS_VERSION) { migrateSteps_(stamp, Number(props.getProperty('STEPS_VERSION') || 0)); props.setProperty('STEPS_VERSION', STEPS_VERSION); }
    if (props.getProperty('LAYOUT_VERSION') !== LAYOUT_VERSION) { migrateLayout_(stamp); props.setProperty('LAYOUT_VERSION', LAYOUT_VERSION); }
    if (props.getProperty('MFG_VERSION') !== MFG_VERSION) { if (!props.getProperty('MFG_VERSION')) migrateMfg_(); else migrateMfg2_(stamp); props.setProperty('MFG_VERSION', MFG_VERSION); }
  } finally {
    lock.releaseLock();
  }
}

// 개발: first access creates the 개발 DB (setup), later versions rebuild the layout / refresh step names
function migrateDev_(props) {
  if (props.getProperty('DEV_DB_ID') && props.getProperty('DEV_LAYOUT_VERSION') === DEV_LAYOUT_VERSION && props.getProperty('DEV_STEPS_VERSION') === DEV_STEPS_VERSION) return;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const stamp = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyMMddHHmm');
    if (!props.getProperty('DEV_DB_ID')) { setup(); props.setProperty('DEV_STEPS_VERSION', DEV_STEPS_VERSION); }
    if (props.getProperty('DEV_LAYOUT_VERSION') !== DEV_LAYOUT_VERSION) { migrateLayout_(stamp); props.setProperty('DEV_LAYOUT_VERSION', DEV_LAYOUT_VERSION); }
    if (props.getProperty('DEV_STEPS_VERSION') !== DEV_STEPS_VERSION) { migrateSteps_(stamp, 99); props.setProperty('DEV_STEPS_VERSION', DEV_STEPS_VERSION); }
  } finally {
    lock.releaseLock();
  }
}

// rebuild the Layout sheet from DEFAULT_LAYOUT (project slots are kept: they are stored on Projects)
function migrateLayout_(stamp) {
  const ss = getDb_();
  const sh = ss.getSheetByName('Layout');
  if (!sh) return;
  if (sh.getLastRow() > 1) sh.copyTo(ss).setName('Layout_bak_' + stamp);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), LAYOUT_HEAD.length).clearContent();
  sh.getRange(2, 1, DEFAULT_LAYOUT.length, LAYOUT_HEAD.length).setValues(DEFAULT_LAYOUT);
  history_('system', 'layout', null, null, '배치도 변경 (LAYOUT_VERSION ' + curLayoutVersion_() + ', 백업 시트 생성)');
}

// step-list migration by row count: 14 (v1) -> 16 (v2) -> 17 (v3); every run also refreshes step names/file flags (v4 rename)
function migrateSteps_(stamp, prev) {
  const ss = getDb_();
  const sh = ss.getSheetByName('Steps');
  const h = SHEETS.Steps;
  const I = k => h.indexOf(k);
  const vals = sh.getDataRange().getValues();
  vals.shift();
  if (!vals.length) return;
  sh.copyTo(ss).setName('Steps_bak_' + stamp);
  const pState = {};
  readTable_('Projects').forEach(p => { pState[String(p.id)] = p.state; });
  const byP = {}, order = [];
  vals.forEach(r => {
    const id = String(r[0] || '');
    if (!id) return;
    if (!byP[id]) { byP[id] = []; order.push(id); }
    byP[id].push(r.slice(0, h.length));
  });
  const blank = (id, no, status) => { const r = h.map(() => ''); r[0] = id; r[I('stepNo')] = no; r[I('status')] = status; return r; };
  // insert a new step at position k: later steps shift by one; new step is 완료 if any later step already started
  const insertAt = (id, rows, k) => {
    let after = pState[id] === 'shipped';
    rows.forEach(r => {
      const no = Number(r[I('stepNo')]);
      if (no >= k) { r[I('stepNo')] = no + 1; if (String(r[I('status')]) !== '대기') after = true; }
    });
    rows.push(blank(id, k, after ? '완료' : '대기'));
  };
  const out = [];
  const custom = !!PropertiesService.getScriptProperties().getProperty('STEP_DEFS_QA'); // 관리자 편집 목록이면 이름만 갱신
  order.forEach(id => {
    const rows = byP[id];
    if (!custom && rows.length === 14) { // v1 -> v2
      insertAt(id, rows, 11);
      rows.push(blank(id, 16, pState[id] === 'shipped' ? '완료' : '대기'));
    }
    if (!custom && rows.length === 16) insertAt(id, rows, 12); // v2 -> v3
    if (!custom && prev < 5 && rows.length === 17) { // v4 -> v5: old 12 클리닝,13 패킹리스트,14 출하사진,15 서류 스캔 -> 13,14,15,12
      const map = { 12: 13, 13: 14, 14: 15, 15: 12 };
      rows.forEach(r => { const no = Number(r[I('stepNo')]); if (map[no]) r[I('stepNo')] = map[no]; });
      // moved-forward 서류 스캔: done when a later step (14+) already started (same rule as earlier inserts)
      const scan = rows.find(r => Number(r[I('stepNo')]) === 12);
      const later = rows.some(r => Number(r[I('stepNo')]) >= 14 && String(r[I('status')]) !== '대기') || pState[id] === 'shipped';
      if (scan && String(scan[I('status')]) === '대기' && later) scan[I('status')] = '완료';
    }
    rows.sort((a, b) => Number(a[I('stepNo')]) - Number(b[I('stepNo')]));
    rows.forEach(r => {
      const d = STEPS[Number(r[I('stepNo')]) - 1];
      if (d) { r[I('stepName')] = d.name; r[I('fileRequired')] = d.file; }
      out.push(r.map(v => v instanceof Date ? fmtDate_(v) : (v === null || v === undefined ? '' : String(v))));
    });
  });
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), h.length).clearContent();
  sh.getRange(2, 1, out.length, h.length).setNumberFormat('@').setValues(out);
  history_('system', 'steps', null, null, '공정 목록 갱신 (STEPS_VERSION ' + STEPS_VERSION + ', 백업 시트 생성)');
}
