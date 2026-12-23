// 변경사항 (업데이트 이력) — 머리글 오른쪽 버튼(최근 접속 · 현재 시각) + 이력 창 (날짜별 타임라인).
// 새 배포 때 CHANGELOG 맨 앞에 항목을 추가합니다.
// ws: 표시할 사이트 — T 트랙 · D 개발 · B 비즈타워 (여러 개 가능, 예 'TD')
// cat: 'feat' 기능 추가 | 'impr' 개선 | 'fix' 오류 수정
(function (root) {
  'use strict';
  const CHANGELOG = [
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'impr', t: '저장 · 편집 속도 개선', b: ['저장을 누르면 화면에 바로 반영되고, 여러 건은 한 번에 묶어 서버로 보냅니다.', '열려 있는 탭과 바뀐 공정만 다시 그려 느린 PC에서도 반응이 빨라졌습니다.', '매시간 자동 동기화가 자료를 읽는 동안 저장을 막지 않습니다 (시간당 2회 → 1회).'] },
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'impr', t: '저장이 끝나지 않아도 입력 내용 보관 · 자동 재시도', b: ['통신 오류나 서버 혼잡이면 자동으로 다시 저장하고, 새로고침하거나 창을 닫아도 다음 접속 때 이어서 저장합니다.', '저장하지 못한 내용은 \'저장 실패\' 목록에 남아 다시 저장 · 복사할 수 있습니다.', '다른 사람이 먼저 고친 항목은 덮어쓰지 않고 알려 줍니다. 서로 다른 항목을 고쳤다면 둘 다 저장됩니다.'] },
    { v: 'v82', ws: 'TD', d: '2026-12-24', cat: 'fix', t: '입력이 사라지던 오류 수정', b: ['공정 하나를 저장하면 같은 창의 다른 입력이 지워지던 문제를 고쳤습니다.', '새로고침 도중 저장하면 이전 값으로 돌아가던 문제를 고쳤습니다.'] },
    { v: 'v82', ws: 'T', d: '2026-12-24', cat: 'impr', t: '기타 탭 글 저장 · 삭제 즉시 반영', b: ['협의사항 · 회의록 · 기타 글이 누르는 즉시 반영됩니다 (참고자료 파일 업로드 제외).'] },
    { v: 'v82', ws: 'B', d: '2026-12-24', cat: 'fix', t: '작성 중 내용 유지 · 중복 등록 방지', b: ['자동 갱신이 작성 중인 이슈 · 조치 내용을 지우던 문제를 고쳤습니다.', '저장 중 새로고침해도 같은 이슈 · 조치 기록이 두 번 등록되지 않습니다.', '표에서 두 번째로 끌어 선택할 때 선택이 풀리지 않던 문제를 고쳤습니다.'] },
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'fix', t: '2027년 부적합 NO. 분리', b: ['해가 바뀌어 NO.가 1번부터 다시 시작해도 2026년 기록을 덮어쓰지 않습니다 (2027년부터 \'2027-1\' 형식).'] },
    { v: 'v81', ws: 'DB', d: '2026-12-23', cat: 'feat', t: 'BACKLOG 전체 조회 · 프로젝트 직접 입력', b: ['연도와 관계없이 BACKLOG의 SYSTEM · SYSTEM편성대기 · HISTORY에 있는 프로젝트를 모두 검색해 등록 · 배치할 수 있습니다.', 'BACKLOG에 없는 프로젝트는 이름을 직접 입력해 추가합니다.', '목록은 매시간 갱신되며, 바로 반영하려면 창의 \'목록 새로고침\'을 누르세요.'] },
    { v: 'v81', ws: 'DB', d: '2026-12-23', cat: 'feat', t: '카드에서 배치 추가 · 해제', b: ['빈 칸을 누르면 검색 또는 직접 입력으로 바로 배치하고, 카드의 ✕로 배치를 해제합니다.', '배치를 해제해도 공정 · 이슈 기록은 남습니다.'] },
    { v: 'v81', ws: 'B', d: '2026-12-23', cat: 'feat', t: '1공장 로봇 배치존 5칸 · 3공장 15칸', b: ['1공장에 장비 15칸과 별도로 로봇 배치존 5칸을 추가했습니다.', '3공장을 10칸에서 15칸으로 늘렸습니다.', '프로젝트 관리 탭에 \'프로젝트 배치\' 버튼을 추가하고, 직접 입력한 프로젝트도 표에 표시합니다.'] },
    { v: 'v80', ws: 'T', d: '2026-12-23', cat: 'feat', t: '진동 CSV 20개 일괄 계산 · 대시보드 한 번에 저장', b: ['FAT 테스트 > 진동에서 X1 · X2 파일을 섞어 한 번에 넣으면 핸드 · 방향별 최대값 4개를 표시합니다.', '파일명과 맞는 프로젝트가 1건이면 자동 선택하고, 확인창에서 기존 값 → 새 값을 보여준 뒤 비밀번호 한 번으로 함께 저장합니다.', '파일명에 X1/X2가 없으면 핸드를 직접 지정할 수 있습니다.', '파일별 표에 열 필터 · 정렬 · 엑셀 다운로드 · 범위 복사를 추가했습니다.'] },
    { v: 'v80', ws: 'T', d: '2026-12-23', cat: 'impr', t: '진동 측정값을 LONG/LEFT · SHORT/RIGHT 2칸으로 통합', b: ['LONG 또는 LEFT, SHORT 또는 RIGHT 측정값을 같은 칸에 표시합니다 (제조 · 품질 · 통합 창).', '기존 LEFT/RIGHT 값도 새 칸에 표시되며, 한 핸드에 둘 다 있으면 큰 값을 표시합니다.'] },
    { v: 'v79', ws: 'TDB', d: '2026-12-18', cat: 'fix', t: '변경사항 창이 비어 보이던 오류 수정', b: ['변경사항 버튼을 눌러도 이력이 표시되지 않던 문제를 고쳤습니다 (분류 값 오류로 목록 그리기가 중단됨).'] },
    { v: 'v79', ws: 'TDB', d: '2026-12-18', cat: 'impr', t: '변경사항을 사이트(대시보드)별로 분리 · 업데이트 이력 창 개편', b: ['트랙 · 개발 · 비즈타워 각 사이트에 해당하는 업데이트만 기록 · 표시합니다.', '이력 창을 날짜별 타임라인으로 바꾸고, 날짜마다 기능 추가 · 개선 · 오류 수정으로 묶어 건수를 표시합니다.', '항목마다 버전 · 제목 · 배포 순번을 표시하고 \'자세히\'로 내용을 펼칩니다.', '새 업데이트 빨간 점과 최근 접속 시각도 사이트별로 따로 기억합니다. (휴대폰 화면에서는 표시하지 않음)'] },
    { v: 'v78', ws: 'B', d: '2026-12-17', cat: 'impr', t: '비즈타워 속도 · 화면 개선', b: ['배치 · 저장 · 삭제가 누르는 즉시 화면에 반영되고 서버 저장은 뒤에서 순서대로 처리됩니다 (저장 중 건수 표시).', '저장이 끝나기 전에 새로고침해도 추가한 이슈는 유지되고 삭제한 이슈는 다시 나타나지 않습니다.', '배치 후 이슈 연동은 1분 안에 백그라운드에서 실행됩니다.', '상단을 트랙 사이트와 같게 정리 (관리자 · 사용자 · 로그아웃 · 새로고침 · 변경사항). 비즈타워 전용 사용자 목록.', '공장 탭 숫자 = 미결 이슈가 있는 프로젝트 수. 화면 전체 폭 사용, 카드가 화면을 꽉 채우도록 크기 자동 조절.', '화면 캡처를 공장별로 잘림 없이 한 장의 이미지로 (통합 탭에서는 공장 선택).'] },
    { v: 'v77', ws: 'B', d: '2026-12-17', cat: 'feat', t: '비즈타워 사이트 추가 (장비별 이슈 · 조치현황)', b: ['사이트 선택에 \'비즈타워\'를 추가했습니다: 통합 · 1공장 · 2공장 · 3공장 · 수입검사 · 프로젝트 관리 탭.', '성남 프로젝트(참조 시트 사업장=성남)를 1공장 15칸 · 2공장 6칸 · 3공장 10칸에 배치하면 수입/공정 · 품질검수(제조) 부적합 관리대장의 해당 이슈를 매 정각 자동으로 가져옵니다 (조치사항이 자체처리 · 정상진행인 건 제외).', '수입검사 이슈는 직접 입력합니다 (원인 · 세부귀책 드롭다운).', '이슈마다 조치 타임라인 · 사진 업로드(휴대폰 촬영) · 상태(미조치/조치중/완료/보류) · 예정일 경과 시 지연 표시.', '일 · 주 · 월 · 프로젝트별 묶음, 열 필터 · 정렬 · 엑셀 다운로드 · 범위 복사, 전체 화면 캡처, 출하일 지난 장비 자동 제외.'] },
    { v: 'v76', ws: 'TD', d: '2026-12-09', cat: 'impr', t: '변경사항을 머리글 오른쪽 · 업데이트 이력 창 형식 변경', b: ['좌측 하단 카드를 없애고 머리글 오른쪽에 [변경사항 버전] · 최근 접속 · 현재 시각을 표시합니다 (휴대폰 화면에서는 숨김).', '[변경사항]을 누르면 업데이트 이력 창이 열립니다 (검색 · 분류 거르기 · 자세히).', '새 버전이 나오면 아직 안 본 사람에게 빨간 점이 표시됩니다.'] },
    { v: 'v75', ws: 'TD', d: '2026-12-09', cat: 'fix', t: '프로젝트 목록 병행 공정 겹침 수정', b: ['프로젝트 목록 \'현재 공정\' 열에서 병행 공정(예: 12~15번)이 옆 진척률 칸과 겹치던 문제를 고쳤습니다.', '병행 공정은 \'병행 n개 공정\' 표시 아래 한 줄에 하나씩 표시됩니다.', '프로젝트 동기화 탭의 \'사이트 현재 공정\'도 같은 방식으로 표시합니다.'] },
    { v: 'v75', ws: 'T', d: '2026-12-09', cat: 'feat', t: '진동 CSV 파일명 LEFT/RIGHT 인식', b: ['파일명에 LEFT 또는 RIGHT가 있으면 자동 인식합니다.', 'LEFT/RIGHT 파일은 LEFT/RIGHT 값으로, LONG/SHORT 파일은 LONG/SHORT 값으로 그대로 기록합니다 (서로 변환하지 않음).', '프로젝트 창 진동 측정값에 LEFT/RIGHT 입력칸이 추가되었습니다.'] },
    { v: 'v75', ws: 'T', d: '2026-12-09', cat: 'impr', t: 'FAT 테스트 하위 탭 순서 · 변경사항 표시', b: ['FAT 테스트 하위 탭 순서: FAT · Resolution 계산 · 진동 (진동을 맨 오른쪽으로).', '좌측 하단에 \'변경사항\' 카드를 추가했습니다. 누르면 이 업데이트 이력이 열립니다.'] },
    { v: 'v74', ws: 'T', d: '2026-12-02', cat: 'feat', t: '관리자 공정 편집 (품질·제조)', b: ['관리자 메뉴에서 공정 순서 변경·추가·삭제·이름·병렬 그룹·패킹 칸 기준을 편집할 수 있습니다 (트랙만).', '저장 전 변경 요약을 확인하며, 기존 진행 기록은 새 번호로 옮겨집니다.'] },
    { v: 'v73', ws: 'T', d: '2026-12-02', cat: 'feat', t: 'FAT 진동 탭 · 통합 창 FAT 측정값 · 로그아웃', b: ['FAT 테스트 > 진동: 여러 CSV의 파일별 MIN-MAX와 구분별 최대값·파일 번호를 계산해 업로드합니다.', '통합 대시보드 프로젝트 창 맨 위에 제조/품질 FAT 측정값 표를 표시합니다.', 'FAT·진동 측정값 업로드는 건마다 비밀번호를 입력합니다.', '헤더에 로그아웃(초기화) 버튼을 추가했습니다.'] },
    { v: 'v73', ws: 'T', d: '2026-12-02', cat: 'impr', t: '모바일 배치 현황 요약', b: ['좁은 화면에서 배치 번호·프로젝트·현재 공정·진척률 요약 목록을 표시합니다.', '터치 기기에서 카드 끌기를 해제해 대시보드 전환이 정상 동작합니다.'] },
    { v: 'v71', ws: 'T', d: '2026-11-27', cat: 'feat', t: 'FAT 그래프 PNG 업로드 · 그래프 확인', b: ['반복정밀도·AWC 측정값 업로드 시 그래프 PNG도 저장됩니다.', '프로젝트 창 측정값 오른쪽 \'그래프 확인\' 버튼으로 볼 수 있습니다.', 'FAT 제조 프로젝트 목록에 품질 검수 중·패킹 칸 프로젝트도 표시합니다.'] },
    { v: 'v71', ws: 'T', d: '2026-11-27', cat: 'fix', t: '제조/품질 FAT 측정값 구분 필수화', b: ['업로드할 때마다 구분(제조/품질)을 직접 선택해야 하며, 서버도 구분 없는 저장을 거부합니다.'] },
    { v: 'v70', ws: 'TD', d: '2026-11-25', cat: 'feat', t: '관리자 메뉴 · 비밀번호 변경', b: ['관리자 비밀번호로 품질·제조·관리자 비밀번호를 변경할 수 있습니다.'] },
    { v: 'v69', ws: 'T', d: '2026-11-20', cat: 'impr', t: '통합 창 이슈 전체 표시 · 기타사항 전체 보기', b: ['통합 프로젝트 창에서 제조/품질 이슈를 잘림 없이 표시합니다.', '기타사항을 누르면 전체 내용 창이 열립니다.'] },
    { v: 'v67', ws: 'T', d: '2026-11-10', cat: 'impr', t: '통합 대시보드 배치예정 + 패킹 16칸', b: ['통합 대시보드 가운데 영역에 배치예정 8칸과 패킹 8칸을 함께 표시합니다.'] },
    { v: 'v66', ws: 'T', d: '2026-11-04', cat: 'feat', t: '제조 요약 · 제조 FAT 측정값', b: ['제조 프로젝트 창에 진행/이슈 요약과 FAT 측정값을 추가했습니다.', 'FAT 측정값 업로드 시 제조/품질을 구분합니다.'] },
    { v: 'v65', ws: 'T', d: '2026-11-04', cat: 'feat', t: '제조 대시보드 배치예정존 8칸', b: ['제조 대시보드에 배치예정 8칸을 추가하고, 카드를 끌어 장비 칸과 옮길 수 있습니다.'] },
    { v: 'v64', ws: 'TDB', d: '2026-10-31', cat: 'impr', t: '사이트 전환 드롭다운', b: ['제목 옆 트랙/개발 전환을 드롭다운으로 바꿨습니다.'] },
    { v: 'v63', ws: 'D', d: '2026-10-31', cat: 'impr', t: '개발: 등록 창 · 동기화 탭 TYPE/구분 · 3~6 병행', b: ['등록 창 검색 결과가 1건이면 자동 선택되어 바로 등록할 수 있습니다.', '동기화 탭에 TYPE(J열)과 구분(O열)을 표시하고 프로젝트 그룹은 숨겼습니다.', '배치 카드 프로젝트명 옆에 TYPE을 표시합니다.', '3~6번 공정을 병행 공정으로 설정했습니다.'] },
    { v: 'v62', ws: 'TD', d: '2026-10-31', cat: 'feat', t: '개발 워크스페이스', b: ['한 사이트에서 트랙/개발을 전환합니다. 개발은 12공정 · 배치 8칸 · 장비 위치 직접 입력.'] },
    { v: 'v61', ws: 'T', d: '2026-10-30', cat: 'feat', t: '통합 진척률 · 그룹별 진척률', b: ['통합 대시보드에 통합/제조/품질 평균 진척률과 프로젝트 그룹별 진척률 막대를 표시합니다.'] },
    { v: 'v59', ws: 'T', d: '2026-10-29', cat: 'feat', t: 'Resolution 계산 · 기타 탭', b: ['FAT 테스트 > Resolution 계산, 테스트 정보 프로젝트 직접 입력, 상위 \'기타\' 탭(협의사항/회의록/참고자료/기타)을 추가했습니다.'] },
    { v: 'v58', ws: 'T', d: '2026-10-28', cat: 'feat', t: '화면 복사 · 품질 16단계 표시', b: ['\'화면 복사\'로 공정 목록과 배치도를 이미지로 복사합니다.', '품질 공정 수는 16단계(출하 제외)로 계산합니다.'] },
    { v: 'v53', ws: 'T', d: '2026-10-28', cat: 'feat', t: '제조 10단계 · 품질 4~6 병행', b: ['제조 공정 10단계, 제조 시작 공정·일괄 적용, 품질 4~6번 병행, 제조 창 부적합 이력을 추가했습니다.'] },
    { v: 'v52', ws: 'TD', d: '2026-10-28', cat: 'feat', t: '사용자 목록 · 담당자 자동 입력', b: ['상단 사용자 버튼에서 사용자를 추가하고, 담당자가 비어 있으면 작성자가 자동 입력됩니다.'] },
    { v: 'v51', ws: 'T', d: '2026-10-28', cat: 'impr', t: '대시보드별 비밀번호 · 기타사항 분리', b: ['제조/품질 비밀번호와 기타사항을 분리했습니다.'] },
    { v: 'v48', ws: 'T', d: '2026-10-28', cat: 'feat', t: 'FAT 점 체크 · 범위 삭제 · 측정값 업로드', b: ['그래프 점 클릭 체크, Index 범위 선택 삭제, P-P Diameter 측정값 업로드, 부적합 처리현황 매 정각 자동 동기화.'] },
    { v: 'v47', ws: 'T', d: '2026-10-28', cat: 'feat', t: '대시보드 통합 / 제조 / 품질', b: ['대시보드를 통합(조회 전용)·제조·품질로 나눴습니다.'] },
    { v: 'v46', ws: 'T', d: '2026-10-28', cat: 'impr', t: '굵게 서식 · 체크 항목 · 병행 공정', b: ['진행/이슈 Ctrl+B 굵게, 서류 스캔 QC/IO 시트 체크, 12~15번 병행 공정.'] },
    { v: 'v40', ws: 'T', d: '2026-10-24', cat: 'impr', t: '탭 그룹 · 대시보드 카드 목록', b: ['상단 탭을 대시보드 / 프로젝트 관리 / FAT 테스트로 묶고, 통계 카드를 누르면 프로젝트 목록이 열립니다.'] },
    { v: 'v39', ws: 'T', d: '2026-10-24', cat: 'feat', t: 'FAT 테스트 탭', b: ['로그를 붙여넣어 반복정밀도 결과값·그래프를 계산하고 PNG/엑셀로 내보냅니다.'] },
    { v: 'v35', ws: 'T', d: '2026-10-23', cat: 'impr', t: '공정 순서 변경 · 병행 공정', b: ['패킹 서류 스캔을 클리닝 앞으로 옮기고 병행 공정을 도입했습니다.'] },
    { v: 'v33', ws: 'T', d: '2026-10-23', cat: 'feat', t: '부적합 처리현황 탭', b: ['공정별 부적합 관리대장과 동기화하고, 웹에서 처리완료를 체크합니다.'] },
    { v: 'v30', ws: 'T', d: '2026-10-23', cat: 'feat', t: 'FAT 측정값 · 기타사항 서식', b: ['FAT 측정 공정 X1/X2 입력, 기타사항 부분 굵게/크기, 전체 공정표가 스크롤을 따라옵니다.'] },
    { v: 'v15', ws: 'T', d: '2026-10-22', cat: 'feat', t: '배치도 개편 · 드래그 이동', b: ['출입문·패킹 8칸 배치도, 카드를 끌어 패킹존으로 이동.'] },
    { v: 'v10', ws: 'T', d: '2026-10-22', cat: 'feat', t: '프로젝트 동기화 탭', b: ['참조 시트 프로젝트를 동기화해 등록합니다.'] },
    { v: 'v1', ws: 'T', d: '2026-10-21', cat: 'feat', t: '트랙 진행현황 사이트 구축', b: ['배치도 형태의 진행현황, 프로젝트별 공정 상태·일정·담당자·이슈 관리.'] },
  ];
  const CATS = [['feat', '기능 추가', 'k-add'], ['impr', '개선', 'k-imp'], ['fix', '오류 수정', 'k-fix']];
  const CAT = Object.fromEntries(CATS.map(([k, l, c]) => [k, { l, c }]));
  const catOf = (k) => CAT[k] ? k : (k === 'imp' ? 'impr' : 'feat');
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* ignore */ } } };
  const SS = { get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* ignore */ } } };

  // 현재 사이트: biz.html → 비즈타워, ?ws=dev 또는 저장된 선택 dev → 개발, 그 외 트랙 (app.js와 같은 기준)
  function siteCode() {
    try {
      if (/biz\.html$/i.test(location.pathname) || (document.body && document.body.classList.contains('biz'))) return 'B';
      const q = new URLSearchParams(location.search).get('ws');
      const w = q || LS.get('track.ws') || '';
      return w === 'dev' ? 'D' : w === 'biz' ? 'B' : 'T';
    } catch (_) { return 'T'; }
  }
  const SITE_KEY = { T: 'track', D: 'dev', B: 'biz' };
  let SITE = 'T', LIST = [], CUR = '';
  function init() {
    SITE = siteCode();
    LIST = CHANGELOG.filter(x => String(x.ws || 'T').includes(SITE)).map(x => Object.assign({}, x, { cat: catOf(x.cat) }));
    const vs = [...new Set(LIST.map(x => x.v))]; LIST.forEach(x => { x.no = vs.length - vs.indexOf(x.v); }); // 배포 순번 (사이트별 버전 순서, 오래된 것부터 1)
    CUR = LIST.length ? LIST[0].v : '';
  }
  const kSeen = () => 'track.cl.seen.' + SITE_KEY[SITE];
  const kVisit = () => 'track.cl.visit.' + SITE_KEY[SITE];
  const kPrev = () => 'track.cl.prev.' + SITE_KEY[SITE];
  const curId = () => LIST.length ? LIST[0].v + '|' + LIST[0].t : '';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const fmtAt = (t) => { const d = new Date(Number(t)); return isNaN(d) ? '-' : `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fmtClock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const dotDate = (s) => String(s).replace(/-/g, '.');

  // 최근 접속 = 이 탭을 열기 전 마지막 접속 시각 (사이트별, 탭 안에서 새로고침해도 유지)
  function lastVisit() {
    let prev = SS.get(kPrev());
    if (prev === null) { prev = LS.get(kVisit()) || LS.get('track.cl.visit') || ''; SS.set(kPrev(), prev); }
    LS.set(kVisit(), String(Date.now()));
    return prev;
  }

  const CSS = `
.cl-ov .cl-sheet.tl { width: min(980px, 100%); height: min(820px, calc(100dvh - 40px)); }
.cl-sheet.tl .cl-list { padding: 14px 6px 8px 0; }
.cl-day { display: grid; grid-template-columns: 96px 22px minmax(0, 1fr); align-items: start; }
.cl-day + .cl-day { margin-top: 22px; }
.cl-dl { text-align: right; padding-top: 16px; }
.cl-dl .dv { font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; }
.cl-dl .dd { font-size: 12px; color: var(--text-3); margin-top: 3px; font-variant-numeric: tabular-nums; }
.cl-rail { position: relative; align-self: stretch; }
.cl-rail::before { content: ''; position: absolute; left: 50%; top: 0; bottom: -22px; border-left: 1px solid var(--line); }
.cl-day:last-child .cl-rail::before { bottom: 0; }
.cl-rail::after { content: ''; position: absolute; left: calc(50% - 4px); top: 22px; width: 9px; height: 9px; border-radius: 50%; background: #1f3a8a; }
.cl-card { border: 1px solid var(--line); border-radius: 12px; background: var(--surface); padding: 6px 18px 12px; margin-left: 6px; }
.cl-sec + .cl-sec { margin-top: 6px; }
.cl-sh { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 14px; padding: 12px 0 10px; border-bottom: 1px solid var(--line); }
.cl-sh .cnt { font-size: 11px; font-weight: 600; color: #3b5bdb; background: #e7edff; border-radius: 2em; padding: 1px 8px; }
.cl-row { padding: 10px 0 8px; }
.cl-row + .cl-row { border-top: 1px dashed var(--line); }
.cl-rh { display: flex; align-items: center; gap: 10px; }
.cl-vb { flex: none; font-size: 12px; font-weight: 700; border-radius: 4px; padding: 2px 7px; background: #e8ecf7; color: #1f2a44; font-variant-numeric: tabular-nums; }
.cl-vb.cur { background: #1f3a8a; color: #fff; }
.cl-tt { font-weight: 600; font-size: 13.5px; min-width: 0; flex: 1; }
.cl-dep { flex: none; font-size: 11px; color: var(--text-2); border: 1px solid var(--line-strong); border-radius: 2em; padding: 1px 9px; }
.cl-row details { margin-top: 6px; }
.cl-row summary { cursor: pointer; color: var(--text-2); font-size: 12px; list-style: none; display: inline-flex; align-items: center; gap: 4px; }
.cl-row summary::-webkit-details-marker { display: none; }
.cl-row summary::before { content: '▸'; font-size: 10px; }
.cl-row details[open] summary::before { content: '▾'; }
.cl-box { margin-top: 8px; background: var(--surface-2); border-radius: 8px; padding: 10px 14px; font-size: 13px; line-height: 1.65; }
.cl-box p { margin: 0; }
.cl-box p + p { margin-top: 2px; }
@media (prefers-color-scheme: dark) {
  .cl-rail::after, .cl-vb.cur { background: #6d8cff; }
  .cl-vb { background: #26304a; color: #dbe3ff; }
  .cl-sh .cnt { background: #22305a; color: #a9bcff; }
}
@media (max-width: 640px) { .cl-day { grid-template-columns: 1fr; } .cl-rail { display: none; } .cl-dl { text-align: left; padding: 0 0 6px; display: flex; gap: 8px; align-items: baseline; } .cl-card { margin-left: 0; padding: 4px 12px 10px; } }`;
  function injectCss() {
    if (document.getElementById('clCss')) return;
    const st = document.createElement('style'); st.id = 'clCss'; st.textContent = CSS; document.head.appendChild(st);
  }

  function mountInfo() {
    const btn = document.getElementById('vbtn'); if (!btn || btn.dataset.on) return;
    btn.dataset.on = '1';
    init(); injectCss();
    const prev = lastVisit();
    const vv = document.getElementById('vver'); if (vv) vv.textContent = CUR;
    const vl = document.getElementById('vlast'); if (vl) vl.textContent = prev ? fmtAt(prev) : '처음 접속';
    const now = document.getElementById('vnow');
    if (now) { const tick = () => { now.textContent = fmtClock(new Date()); }; tick(); setInterval(tick, 1000); }
    btn.addEventListener('click', open);
    markNew();
  }
  function markNew() { const b = document.getElementById('vbtn'); if (b) b.classList.toggle('isnew', !!LIST.length && LS.get(kSeen()) !== curId()); }

  const F = { q: '', cat: '' };
  let lastFocus = null;
  function open() {
    if (document.getElementById('clOv')) return;
    if (!LIST.length && !CUR) init();
    injectCss();
    lastFocus = document.activeElement;
    LS.set(kSeen(), curId()); markNew();
    const ov = document.createElement('div');
    ov.id = 'clOv'; ov.className = 'overlay cl-ov';
    ov.innerHTML = `
      <div class="cl-sheet tl" role="dialog" aria-modal="true" aria-labelledby="clTitle">
        <div class="cl-head"><h3 id="clTitle">업데이트 이력</h3>
          <input type="search" class="in" id="clQ" placeholder="버전 · 제목 · 본문 검색" autocomplete="off" value="${esc(F.q)}">
          <select id="clCat" aria-label="분류"><option value="">전체</option>${CATS.map(([k, l]) => `<option value="${k}" ${F.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="cl-list" id="clBody"></div>
        <div class="cl-foot"><span id="clCnt"></span><button type="button" class="btn" data-cl-close>닫기</button></div>
      </div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-cl-close]')) close(); });
    ov.querySelector('#clQ').addEventListener('input', (e) => { F.q = e.target.value; paint(); });
    ov.querySelector('#clCat').addEventListener('change', (e) => { F.cat = e.target.value; paint(); });
    document.addEventListener('keydown', onKey);
    paint();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() {
    const ov = document.getElementById('clOv'); if (ov) ov.remove();
    document.removeEventListener('keydown', onKey);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function rowHTML(x, q) {
    const isCur = x.v === CUR;
    return `<div class="cl-row"><div class="cl-rh"><span class="cl-vb ${isCur ? 'cur' : ''}">${esc(x.v)}</span><span class="cl-tt">${esc(x.t)}</span><span class="cl-dep">배포 ${x.no}</span></div>
      <details ${isCur || q ? 'open' : ''}><summary>자세히</summary><div class="cl-box">${(x.b || []).map(l => `<p>${esc(l)}</p>`).join('')}</div></details></div>`;
  }
  function paint() {
    const body = document.getElementById('clBody'); if (!body) return;
    try {
      const q = F.q.trim().toLowerCase();
      const list = LIST.filter(x => (!F.cat || x.cat === F.cat) && (!q || [x.v, x.t, x.d, CAT[x.cat].l].concat(x.b || []).join(' ').toLowerCase().includes(q)));
      document.getElementById('clCnt').textContent = `${list.length}건 · 현재 ${CUR}`;
      if (!list.length) { body.innerHTML = '<div class="cl-empty">조건에 맞는 이력이 없습니다.</div>'; return; }
      const days = [];
      list.forEach(x => { const g = days[days.length - 1]; if (g && g.d === x.d) g.items.push(x); else days.push({ d: x.d, items: [x] }); });
      body.innerHTML = days.map(g => `
        <div class="cl-day"><div class="cl-dl"><div class="dv">${esc(g.items[0].v)}</div><div class="dd">${esc(dotDate(g.d))}</div></div><div class="cl-rail"></div>
          <div class="cl-card">${CATS.map(([k, l]) => { const it = g.items.filter(x => x.cat === k); return it.length ? `<div class="cl-sec"><div class="cl-sh">${l} <span class="cnt">${it.length}건</span></div>${it.map(x => rowHTML(x, q)).join('')}</div>` : ''; }).join('')}</div></div>`).join('');
    } catch (err) {
      body.innerHTML = '<div class="cl-empty">이력을 표시하지 못했습니다.</div>';
      if (root.console) console.error('changelog', err);
    }
  }

  root.TrackChangelog = { open, close, CHANGELOG, get CUR() { return CUR; }, get LIST() { return LIST; }, get SITE() { return SITE; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountInfo); else mountInfo();
})(window);
