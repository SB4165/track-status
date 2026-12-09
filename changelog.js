// 변경사항 (업데이트 이력) — 좌측 하단 카드 + 이력 창. 품질팀 업무 포털의 '변경사항'과 같은 형식.
// 새 배포 때 CHANGELOG 맨 앞에 항목을 추가하면 카드 버전·이력 창이 함께 바뀝니다.
// cat: 'feat' 기능 추가 | 'impr' 개선 | 'fix' 오류 수정
(function (root) {
  'use strict';
  const CHANGELOG = [
    { v: 'v75', d: '2026-12-09', cat: 'fix', t: '프로젝트 목록 병행 공정 겹침 수정', b: ['프로젝트 목록 \'현재 공정\' 열에서 병행 공정(예: 12~15번)이 옆 진척률 칸과 겹치던 문제를 고쳤습니다.', '병행 공정은 \'병행 n개 공정\' 표시 아래 한 줄에 하나씩 표시됩니다.', '프로젝트 동기화 탭의 \'사이트 현재 공정\'도 같은 방식으로 표시합니다.'] },
    { v: 'v75', d: '2026-12-09', cat: 'feat', t: '진동 CSV 파일명 LEFT/RIGHT 인식', b: ['파일명에 LEFT 또는 RIGHT가 있으면 자동 인식합니다.', 'LEFT/RIGHT 파일은 LEFT/RIGHT 값으로, LONG/SHORT 파일은 LONG/SHORT 값으로 그대로 기록합니다 (서로 변환하지 않음).', '프로젝트 창 진동 측정값에 LEFT/RIGHT 입력칸이 추가되었습니다.'] },
    { v: 'v75', d: '2026-12-09', cat: 'impr', t: 'FAT 테스트 하위 탭 순서 · 변경사항 표시', b: ['FAT 테스트 하위 탭 순서: FAT · Resolution 계산 · 진동 (진동을 맨 오른쪽으로).', '좌측 하단에 \'변경사항\' 카드를 추가했습니다. 누르면 이 업데이트 이력이 열립니다.'] },
    { v: 'v74', d: '2026-12-02', cat: 'feat', t: '관리자 공정 편집 (품질·제조)', b: ['관리자 메뉴에서 공정 순서 변경·추가·삭제·이름·병렬 그룹·패킹 칸 기준을 편집할 수 있습니다 (트랙만).', '저장 전 변경 요약을 확인하며, 기존 진행 기록은 새 번호로 옮겨집니다.'] },
    { v: 'v73', d: '2026-12-02', cat: 'feat', t: 'FAT 진동 탭 · 통합 창 FAT 측정값 · 로그아웃', b: ['FAT 테스트 > 진동: 여러 CSV의 파일별 MIN-MAX와 구분별 최대값·파일 번호를 계산해 업로드합니다.', '통합 대시보드 프로젝트 창 맨 위에 제조/품질 FAT 측정값 표를 표시합니다.', 'FAT·진동 측정값 업로드는 건마다 비밀번호를 입력합니다.', '헤더에 로그아웃(초기화) 버튼을 추가했습니다.'] },
    { v: 'v73', d: '2026-12-02', cat: 'impr', t: '모바일 배치 현황 요약', b: ['좁은 화면에서 배치 번호·프로젝트·현재 공정·진척률 요약 목록을 표시합니다.', '터치 기기에서 카드 끌기를 해제해 대시보드 전환이 정상 동작합니다.'] },
    { v: 'v71', d: '2026-11-27', cat: 'feat', t: 'FAT 그래프 PNG 업로드 · 그래프 확인', b: ['반복정밀도·AWC 측정값 업로드 시 그래프 PNG도 저장됩니다.', '프로젝트 창 측정값 오른쪽 \'그래프 확인\' 버튼으로 볼 수 있습니다.', 'FAT 제조 프로젝트 목록에 품질 검수 중·패킹 칸 프로젝트도 표시합니다.'] },
    { v: 'v71', d: '2026-11-27', cat: 'fix', t: '제조/품질 FAT 측정값 구분 필수화', b: ['업로드할 때마다 구분(제조/품질)을 직접 선택해야 하며, 서버도 구분 없는 저장을 거부합니다.'] },
    { v: 'v70', d: '2026-11-25', cat: 'feat', t: '관리자 메뉴 · 비밀번호 변경', b: ['관리자 비밀번호로 품질·제조·관리자 비밀번호를 변경할 수 있습니다.'] },
    { v: 'v69', d: '2026-11-20', cat: 'impr', t: '통합 창 이슈 전체 표시 · 기타사항 전체 보기', b: ['통합 프로젝트 창에서 제조/품질 이슈를 잘림 없이 표시합니다.', '기타사항을 누르면 전체 내용 창이 열립니다.'] },
    { v: 'v67', d: '2026-11-10', cat: 'impr', t: '통합 대시보드 배치예정 + 패킹 16칸', b: ['통합 대시보드 가운데 영역에 배치예정 8칸과 패킹 8칸을 함께 표시합니다.'] },
    { v: 'v66', d: '2026-11-04', cat: 'feat', t: '제조 요약 · 제조 FAT 측정값', b: ['제조 프로젝트 창에 진행/이슈 요약과 FAT 측정값을 추가했습니다.', 'FAT 측정값 업로드 시 제조/품질을 구분합니다.'] },
    { v: 'v65', d: '2026-11-04', cat: 'feat', t: '제조 대시보드 배치예정존 8칸', b: ['제조 대시보드에 배치예정 8칸을 추가하고, 카드를 끌어 장비 칸과 옮길 수 있습니다.'] },
    { v: 'v64', d: '2026-10-31', cat: 'impr', t: '사이트 전환 드롭다운', b: ['제목 옆 트랙/개발 전환을 드롭다운으로 바꿨습니다.'] },
    { v: 'v62', d: '2026-10-31', cat: 'feat', t: '개발 워크스페이스', b: ['한 사이트에서 트랙/개발을 전환합니다. 개발은 12공정 · 배치 8칸 · 장비 위치 직접 입력.'] },
    { v: 'v61', d: '2026-10-30', cat: 'feat', t: '통합 진척률 · 그룹별 진척률', b: ['통합 대시보드에 통합/제조/품질 평균 진척률과 프로젝트 그룹별 진척률 막대를 표시합니다.'] },
    { v: 'v59', d: '2026-10-29', cat: 'feat', t: 'Resolution 계산 · 기타 탭', b: ['FAT 테스트 > Resolution 계산, 테스트 정보 프로젝트 직접 입력, 상위 \'기타\' 탭(협의사항/회의록/참고자료/기타)을 추가했습니다.'] },
    { v: 'v58', d: '2026-10-28', cat: 'feat', t: '화면 복사 · 품질 16단계 표시', b: ['\'화면 복사\'로 공정 목록과 배치도를 이미지로 복사합니다.', '품질 공정 수는 16단계(출하 제외)로 계산합니다.'] },
    { v: 'v53', d: '2026-10-28', cat: 'feat', t: '제조 10단계 · 품질 4~6 병행', b: ['제조 공정 10단계, 제조 시작 공정·일괄 적용, 품질 4~6번 병행, 제조 창 부적합 이력을 추가했습니다.'] },
    { v: 'v52', d: '2026-10-28', cat: 'feat', t: '사용자 목록 · 담당자 자동 입력', b: ['상단 사용자 버튼에서 사용자를 추가하고, 담당자가 비어 있으면 작성자가 자동 입력됩니다.'] },
    { v: 'v51', d: '2026-10-28', cat: 'impr', t: '대시보드별 비밀번호 · 기타사항 분리', b: ['제조/품질 비밀번호와 기타사항을 분리했습니다.'] },
    { v: 'v48', d: '2026-10-28', cat: 'feat', t: 'FAT 점 체크 · 범위 삭제 · 측정값 업로드', b: ['그래프 점 클릭 체크, Index 범위 선택 삭제, P-P Diameter 측정값 업로드, 부적합 처리현황 매 정각 자동 동기화.'] },
    { v: 'v47', d: '2026-10-28', cat: 'feat', t: '대시보드 통합 / 제조 / 품질', b: ['대시보드를 통합(조회 전용)·제조·품질로 나눴습니다.'] },
    { v: 'v46', d: '2026-10-28', cat: 'impr', t: '굵게 서식 · 체크 항목 · 병행 공정', b: ['진행/이슈 Ctrl+B 굵게, 서류 스캔 QC/IO 시트 체크, 12~15번 병행 공정.'] },
    { v: 'v40', d: '2026-10-24', cat: 'impr', t: '탭 그룹 · 대시보드 카드 목록', b: ['상단 탭을 대시보드 / 프로젝트 관리 / FAT 테스트로 묶고, 통계 카드를 누르면 프로젝트 목록이 열립니다.'] },
    { v: 'v39', d: '2026-10-24', cat: 'feat', t: 'FAT 테스트 탭', b: ['로그를 붙여넣어 반복정밀도 결과값·그래프를 계산하고 PNG/엑셀로 내보냅니다.'] },
    { v: 'v35', d: '2026-10-23', cat: 'impr', t: '공정 순서 변경 · 병행 공정', b: ['패킹 서류 스캔을 클리닝 앞으로 옮기고 병행 공정을 도입했습니다.'] },
    { v: 'v33', d: '2026-10-23', cat: 'feat', t: '부적합 처리현황 탭', b: ['공정별 부적합 관리대장과 동기화하고, 웹에서 처리완료를 체크합니다.'] },
    { v: 'v30', d: '2026-10-23', cat: 'feat', t: 'FAT 측정값 · 기타사항 서식', b: ['FAT 측정 공정 X1/X2 입력, 기타사항 부분 굵게/크기, 전체 공정표가 스크롤을 따라옵니다.'] },
    { v: 'v15', d: '2026-10-22', cat: 'feat', t: '배치도 개편 · 드래그 이동', b: ['출입문·패킹 8칸 배치도, 카드를 끌어 패킹존으로 이동.'] },
    { v: 'v10', d: '2026-10-22', cat: 'feat', t: '프로젝트 동기화 탭', b: ['참조 시트 프로젝트를 동기화해 등록합니다.'] },
    { v: 'v1', d: '2026-10-21', cat: 'feat', t: '트랙 진행현황 사이트 구축', b: ['배치도 형태의 진행현황, 프로젝트별 공정 상태·일정·담당자·이슈 관리.'] },
  ];
  const CATS = [['feat', '기능 추가'], ['impr', '개선'], ['fix', '오류 수정']];
  const CATL = Object.fromEntries(CATS);
  const CUR = CHANGELOG[0].v;
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } } };
  const SS = { get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* ignore */ } } };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const fmtAt = (t) => { const d = new Date(Number(t)); return isNaN(d) ? '-' : `${d.getFullYear()}. ${pad(d.getMonth() + 1)}. ${pad(d.getDate())}. ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtClock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const dotDate = (s) => String(s).replace(/-/g, '.');

  // 최근 접속 = 이 탭을 열기 전 마지막 접속 시각 (탭 안에서 새로고침해도 유지)
  function lastVisit() {
    let prev = SS.get('track.cl.prev');
    if (prev === null) { prev = LS.get('track.cl.visit') || ''; SS.set('track.cl.prev', prev); }
    LS.set('track.cl.visit', String(Date.now()));
    return prev;
  }

  function mountCard() {
    if (document.getElementById('clCard')) return;
    const prev = lastVisit();
    const el = document.createElement('aside');
    el.id = 'clCard'; el.className = 'cl-card';
    el.innerHTML = `
      <button type="button" class="cl-row cl-open" id="clOpen" title="업데이트 이력 보기">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/></svg>
        <span class="cl-l">변경사항</span><span class="cl-new" id="clNew" hidden>NEW</span><b class="cl-v">${esc(CUR)}</b></button>
      <div class="cl-row cl-meta"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg><span class="cl-l">최근 접속</span><span class="cl-t">${prev ? esc(fmtAt(prev)) : '처음 접속'}</span></div>
      <div class="cl-row cl-meta"><i class="cl-dot" aria-hidden="true"></i><span class="cl-l">현재</span><span class="cl-t" id="clNow">${fmtClock(new Date())}</span></div>
      <button type="button" class="cl-min" id="clMin" title="접기" aria-label="접기">‹</button>`;
    document.body.appendChild(el);
    document.body.classList.add('has-cl');
    const setMin = (m) => { el.classList.toggle('min', m); document.body.classList.toggle('cl-mini', m); const b = el.querySelector('#clMin'); b.textContent = m ? '›' : '‹'; b.title = m ? '펼치기' : '접기'; b.setAttribute('aria-label', b.title); LS.set('track.cl.min', m ? '1' : ''); };
    setMin(LS.get('track.cl.min') === '1');
    el.querySelector('#clMin').addEventListener('click', () => setMin(!el.classList.contains('min')));
    el.querySelector('#clOpen').addEventListener('click', open);
    const nowEl = el.querySelector('#clNow');
    setInterval(() => { nowEl.textContent = fmtClock(new Date()); }, 1000);
    markNew();
  }
  function markNew() { const n = document.getElementById('clNew'); if (n) n.hidden = LS.get('track.cl.seen') === CUR; }

  const F = { q: '', cat: '' };
  let lastFocus = null;
  function open() {
    if (document.getElementById('clOv')) return;
    lastFocus = document.activeElement;
    LS.set('track.cl.seen', CUR); markNew();
    const ov = document.createElement('div');
    ov.id = 'clOv'; ov.className = 'overlay cl-ov';
    ov.innerHTML = `
      <div class="cl-sheet" role="dialog" aria-modal="true" aria-labelledby="clTitle">
        <div class="cl-head"><div><small>변경 이력</small><h2 id="clTitle">업데이트 이력</h2><p>트랙(Track) 사이트에 추가 · 개선된 내용을 버전별로 확인하세요.</p></div>
          <button type="button" class="icon-btn cl-x" data-cl-close title="닫기" aria-label="닫기">×</button></div>
        <div class="cl-tools">
          <input type="search" class="in" id="clQ" placeholder="버전 · 제목 · 본문 검색" value="${esc(F.q)}">
          <select class="in" id="clCat"><option value="">전체</option>${CATS.map(([k, l]) => `<option value="${k}" ${F.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button type="button" class="btn" data-cl-close>이전 작업으로</button>
        </div>
        <div class="cl-body" id="clBody"></div>
      </div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => {
      if (e.target.closest('[data-cl-close]')) { close(); return; }
      const t = e.target.closest('.cl-it > .cl-tg'); if (t) { const it = t.parentElement; it.classList.toggle('open'); t.setAttribute('aria-expanded', it.classList.contains('open')); }
    });
    ov.querySelector('#clQ').addEventListener('input', (e) => { F.q = e.target.value; paint(); });
    ov.querySelector('#clCat').addEventListener('change', (e) => { F.cat = e.target.value; paint(); });
    document.addEventListener('keydown', onKey);
    paint();
    ov.querySelector('#clQ').focus();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() {
    const ov = document.getElementById('clOv'); if (ov) ov.remove();
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function paint() {
    const body = document.getElementById('clBody'); if (!body) return;
    const q = F.q.trim().toLowerCase();
    const list = CHANGELOG.filter(x => (!F.cat || x.cat === F.cat) && (!q || [x.v, x.t, x.d, CATL[x.cat]].concat(x.b).join(' ').toLowerCase().includes(q)));
    if (!list.length) { body.innerHTML = '<div class="cl-none">조건에 맞는 이력이 없습니다.</div>'; return; }
    const days = []; list.forEach(x => { let g = days.find(d => d.d === x.d); if (!g) days.push(g = { d: x.d, v: x.v, items: [] }); g.items.push(x); });
    const firstOpen = !q && !F.cat; // 기본 화면: 최신 항목들만 펼침
    body.innerHTML = days.map((g, gi) => `
      <section class="cl-day">
        <div class="cl-when"><b>${esc(g.v)}</b><span>${esc(dotDate(g.d))}</span><i aria-hidden="true"></i></div>
        <div class="cl-box">${CATS.filter(([k]) => g.items.some(x => x.cat === k)).map(([k, l]) => { const its = g.items.filter(x => x.cat === k);
          return `<div class="cl-cat"><div class="cl-ch">${l} <span class="cl-n">${its.length}건</span></div>${its.map(x => { const op = (firstOpen && gi === 0) || !!q;
            return `<div class="cl-it ${op ? 'open' : ''}"><div class="cl-tt"><span class="cl-badge ${x.v === CUR ? 'cur' : ''}">${esc(x.v)}</span><b>${esc(x.t)}</b></div>
              <button type="button" class="cl-tg" aria-expanded="${op}">자세히</button><div class="cl-detail">${x.b.map(l2 => `<p>${esc(l2)}</p>`).join('')}</div></div>`; }).join('')}</div>`; }).join('')}</div>
      </section>`).join('');
  }

  root.TrackChangelog = { open, close, CHANGELOG, CUR };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountCard); else mountCard();
})(window);
