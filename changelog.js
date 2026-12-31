// 변경사항 (업데이트 이력) — 머리글 오른쪽 버튼(최근 접속 · 현재 시각) + 이력 창 (날짜별 타임라인).
// 새 배포 때 CHANGELOG 맨 앞에 항목을 추가합니다.
// ws: 표시할 사이트 — T 트랙 · D 개발 · B 비즈타워 (여러 개 가능, 예 'TD')
// cat: 'feat' 기능 추가 | 'impr' 개선 | 'fix' 오류 수정
// b: 한 줄에 한 가지. 4줄 이상이면 '■ 항목 이름' 다음에 '- 내용'. 화면 버튼은 [버튼 이름] → 테두리로 표시
(function (root) {
  'use strict';
  const CHANGELOG = [
    { v: 'v90', ws: 'TD', d: '2026-12-31', cat: 'feat', t: '공정을 완료하면 다음 공정이 자동으로 열림', b: ['■ 사용 방법', '- 프로젝트 창의 공정에서 [완료]를 누르면 바로 저장되고 다음 공정이 열립니다.', '- 이미 완료했거나 생략한 공정은 건너뜁니다.', '- 뒤에 남은 공정이 없으면 이동하지 않습니다.', '■ 알아 둘 점', '- 그 공정에 입력한 날짜, 담당자, 진행사항, 이슈사항도 함께 저장됩니다.', '- 잘못 눌렀으면 그 공정을 다시 열어 상태를 바꾸고 [저장]을 누릅니다.', '- 대기, 진행, 조치중, 보류, 생략은 전처럼 [저장]을 눌러야 저장됩니다.'] },
    { v: 'v90', ws: 'T', d: '2026-12-31', cat: 'impr', t: '진동 측정값을 진동 구간만 계산', b: ['■ 계산 방법', '- 센서에 들어오고 나가는 구간을 빼고 진동 구간의 최대값과 최소값 차이를 구합니다.', '- 측정 프로그램에서 커서 A와 B로 진동 구간만 잡은 값과 같은 방식입니다.', '- PC용 진동 측정값 계산기 1.2와 같은 값이 나옵니다.', '■ 표시', '- 파일별 표의 계산 구간(줄) 열에서 CSV의 몇 번째 줄을 계산했는지 볼 수 있습니다.', '- 진동 구간을 찾지 못한 파일은 값 대신 확인 필요로 표시하고 계산에서 뺍니다.', '■ 알아 둘 점', '- 값이 전보다 작게 나옵니다.', '- 이미 저장된 값은 바뀌지 않습니다. 필요하면 CSV를 다시 불러와 저장합니다.'] },
    { v: 'v89', ws: 'TB', d: '2026-12-29', cat: 'fix', t: '열 너비 자동 맞춤 오류 수정', b: ['표의 열 경계를 더블클릭하면 가장 긴 내용에 맞춰 너비가 바뀝니다. 처음 한 번만 되던 문제를 고쳤습니다.', '대상은 비즈타워의 모든 표와 트랙 진동 탭의 파일별 표입니다.'] },
    { v: 'v88', ws: 'B', d: '2026-12-29', cat: 'impr', t: '이슈에 품명 · 품번 표시', b: ['■ 표시 위치', '- 이슈 내용 아래에 품명과 품번을 작은 글씨로 표시합니다.', '- 표, 카드, 프로젝트 창, 이슈 창, 화면 캡처에 모두 나옵니다.', '- 내용이 같은 이슈도 어느 부품인지 구분할 수 있습니다.', '■ 검색 · 엑셀', '- 검색창에 품번을 입력해 찾을 수 있습니다.', '- [엑셀 다운로드] 파일에는 품명과 품번이 각각 한 열로 들어갑니다.', '■ 알아 둘 점', '- 부적합 관리대장에서 가져온 이슈에만 나옵니다. 직접 입력한 이슈에는 없습니다.'] },
    { v: 'v88', ws: 'B', d: '2026-12-29', cat: 'impr', t: '출하일이 지나도 미결 이슈가 남은 장비는 계속 표시', b: ['출하일이 지나도 미결 이슈가 있으면 화면과 건수에서 빠지지 않고, 카드에 \'출하일 12/31 지남\'처럼 표시합니다.', '미결 이슈를 모두 완료하면 출하 장비로 숨겨집니다. \'출하 장비 포함\'을 켜면 다시 보입니다.'] },
    { v: 'v88', ws: 'B', d: '2026-12-29', cat: 'fix', t: '이슈 연동 · 표 위치 오류 수정', b: ['■ 이슈 연동', '- 시트에서 행이 밀려도 완료 표시가 내용이 같은 다른 부품의 이슈로 옮겨 가지 않습니다.', '- 시트에서 NO.가 비어 있어 빠졌던 부적합도 가져옵니다. 이슈 창에는 \'NO. 없음\'으로 표시합니다.', '■ 표', '- 저장하거나 자동으로 갱신될 때 표가 맨 위로 올라가던 문제를 고쳤습니다.', '- 대상은 통합, 수입검사, 프로젝트 관리 탭입니다.'] },
    { v: 'v88', ws: 'TD', d: '2026-12-29', cat: 'fix', t: '부적합 처리현황 표 폭 · 중복 등록 수정', b: ['프로젝트명, 품명, 품번이 길면 줄을 바꿔 표시합니다. 불량내용이 화면 밖으로 밀려나지 않습니다.', '시트의 날짜 표시 형식이 바뀌어도 같은 부적합이 두 번 등록되지 않습니다.'] },
    { v: 'v87', ws: 'B', d: '2026-12-29', cat: 'feat', t: '배치 칸 추가 · 삭제', b: ['■ 칸 추가', '- 1공장, 2공장, 3공장 탭에서 [＋ 칸 추가]를 누르면 맨 뒤에 1칸이 생깁니다.', '- 공장별로 15칸까지 추가할 수 있고, 모든 PC에 똑같이 보입니다.', '■ 칸 삭제', '- [－ 칸 삭제]를 누르면 마지막에 추가한 칸부터 지웁니다.', '- 프로젝트가 있는 칸은 먼저 옮기거나 배치를 해제해야 지울 수 있습니다.', '- 처음부터 있던 칸과 로봇 배치존은 지울 수 없습니다.'] },
    { v: 'v87', ws: 'B', d: '2026-12-29', cat: 'fix', t: '화면 캡처 글자 잘림 수정', b: ['[화면 캡처] 이미지에서 제목, 기준 시각, 색상 안내 글자가 가려지던 문제를 고쳤습니다.'] },
    { v: 'v86', ws: 'D', d: '2026-12-29', cat: 'feat', t: '배치된 프로젝트를 끌어서 이동', b: ['■ 옮기는 방법', '- 대시보드에서 카드를 다른 칸으로 끌어 놓고 [예]를 누르면 이동합니다.', '- 프로젝트가 있는 칸에 놓으면 두 프로젝트의 자리를 바꿉니다.', '■ 알아 둘 점', '- 장비 위치 이름은 칸에 그대로 남습니다.', '- 마우스를 쓰는 PC에서만 됩니다. 휴대폰은 프로젝트 창에서 칸을 고릅니다.'] },
    { v: 'v86', ws: 'B', d: '2026-12-29', cat: 'feat', t: '배치된 프로젝트를 끌어서 이동', b: ['■ 같은 공장 안에서', '- 카드를 다른 칸으로 끌어 놓고 [예]를 누르면 이동합니다. 로봇 배치존도 됩니다.', '- 프로젝트가 있는 칸에 놓으면 두 프로젝트의 자리를 바꿉니다.', '■ 다른 공장으로', '- 카드를 위쪽 [1공장] [2공장] [3공장] 탭에 놓으면 그 공장의 첫 빈 칸으로 갑니다.', '- 빈 칸이 없으면 안내만 나오고 이동하지 않습니다.', '■ 알아 둘 점', '- 마우스를 쓰는 PC에서만 됩니다. 휴대폰은 프로젝트 창에서 칸을 고릅니다.'] },
    { v: 'v85', ws: 'TD', d: '2026-12-27', cat: 'fix', t: '부적합 처리현황 건수를 시트와 맞춤', b: ['■ 처리완료', '- 시트에서 완료한 부적합은 사이트에도 완료로 표시됩니다.', '- 시트에서 완료를 취소하면 사이트에서도 미처리로 돌아갑니다.', '- 사이트에서 직접 누른 처리완료는 시트가 미처리여도 그대로 남습니다.', '- 사이트에서 누른 처리완료는 시트에 기록되지 않습니다.', '■ 번호 밀림', '- 시트에서 행을 추가하거나 지워도 완료 표시가 다른 부적합으로 옮겨 가지 않습니다.', '- 시트에서 없어진 부적합은 사이트에서 숨깁니다. 기록은 지우지 않습니다.', '■ 자동 동기화', '- 3시간 넘게 멈추면 최근 동기화 시각 옆에 빨간색으로 알려 줍니다.'] },
    { v: 'v85', ws: 'TDB', d: '2026-12-27', cat: 'impr', t: '저장하지 않고 닫을 때 확인', b: ['입력한 내용을 저장하지 않고 창을 닫거나 새로고침하면 먼저 확인합니다.', '비밀번호를 10분 안에 30번 틀리면 10분 동안 저장이 잠깁니다.'] },
    { v: 'v85', ws: 'TD', d: '2026-12-27', cat: 'fix', t: '입력 · 표시 오류 수정', b: ['■ 진행 · 이슈', '- 입력칸 테두리가 보이지 않던 문제를 고쳤습니다.', '- 자동 요약에서 6.6mm 같은 숫자의 앞자리가 빠지던 문제를 고쳤습니다.', '- 담당자를 지우고 저장하면 화면과 서버의 이름이 다르던 문제를 고쳤습니다.', '■ 기타사항', '- 고치지 않고 저장해도 다른 사람의 글을 덮어쓰던 문제를 고쳤습니다.', '■ 그 밖에', '- 서버에 연결되지 않을 때 관리자 메뉴가 계속 다시 불러오던 문제를 고쳤습니다.', '- 출하완료 프로젝트를 되돌리면 항상 미배치로 돌아옵니다.', '- 창 너비가 좁을 때 사이트 이름과 메뉴가 겹치던 문제를 고쳤습니다.'] },
    { v: 'v85', ws: 'T', d: '2026-12-27', cat: 'fix', t: '기타 탭 한글 검색 · 진동 표 위치 유지', b: ['기타 탭 검색창에서 한글이 풀려 입력되던 문제를 고쳤습니다.', '진동 표가 자동 갱신될 때 맨 위로 올라가던 문제를 고쳤습니다.'] },
    { v: 'v85', ws: 'B', d: '2026-12-27', cat: 'fix', t: '비즈타워 이슈 연동 · 검색 오류 수정', b: ['■ 이슈 연동', '- 사이트에서 고친 담당자가 매시간 시트 값으로 돌아가던 문제를 고쳤습니다.', '- 시트의 담당자가 바뀌면 바뀐 이름을 가져옵니다.', '- 시트에서 행을 추가하거나 지워도 상태와 조치 기록이 다른 이슈로 옮겨 가지 않습니다.', '■ 화면', '- 직접 입력한 공장 이슈는 장비를 옮기면 새 공장에 표시됩니다.', '- 배치를 해제한 장비의 이슈는 다시 배치할 때까지 숨깁니다. 수입검사 이슈는 그대로 보입니다.', '- 이번 주 완료는 완료 상태인 이슈만 셉니다.', '- 통합 탭의 배치 수에서 출하 장비를 뺐습니다. 공장 탭과 같은 기준입니다.', '- 검색창에서 한글이 풀려 입력되던 문제를 고쳤습니다.', '- 표가 갱신되어도 보던 위치를 유지합니다.', '■ 변경 이력', '- 작성자 이름이 없으면 처음 저장할 때 한 번 묻고, 이력에 남깁니다.'] },
    { v: 'v84', ws: 'T', d: '2026-12-27', cat: 'impr', t: '편성대기 장비도 동기화 목록에 표시', b: ['■ 표시 대상', '- BACKLOG의 SYSTEM편성대기 탭에 있는 TRACK 장비도 목록에 나옵니다.', '- 편성대기 장비는 프로젝트명 옆에 \'편성대기\'로 표시합니다.', '- 프로젝트 등록 창에서도 검색할 수 있습니다.', '■ 출하일', '- 편성대기 장비는 출하일이 없으면 \'미정\'으로 나옵니다.', '- 출하일로 조회하면 \'미정\' 장비는 빠집니다. 모두 보려면 [전체]를 누릅니다.', '■ 목록 갱신', '- 목록을 더 빨리 불러옵니다. 시트 내용은 매시간 반영됩니다.', '- 바로 반영하려면 동기화 탭의 [새로고침]을 누릅니다.'] },
    { v: 'v83', ws: 'TDB', d: '2026-12-25', cat: 'impr', t: '업데이트 이력을 읽기 쉽게 정리', b: ['■ 이력 창', '- 왼쪽에 항목 이름, 오른쪽에 내용을 표시합니다.', '- 내용이 길면 항목 이름만 보이고, 이름을 누르면 펼쳐집니다.', '- [모두 펼치기]를 누르면 접힌 내용이 한 번에 열립니다.', '- 화면에 있는 버튼 이름은 테두리로 표시합니다.', '■ 이력 내용', '- 이전 이력을 쉬운 말로 다시 썼습니다.'] },
    { v: 'v83', ws: 'T', d: '2026-12-25', cat: 'impr', t: '빠져 있던 이전 업데이트 추가', b: ['10월에 바뀐 화면 중 이력에 없던 19건을 추가했습니다.', '이력이 늘어나 배포 순번이 전보다 커졌습니다.'] },
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'impr', t: '저장 · 편집 속도 개선', b: ['저장을 누르면 화면에 바로 반영됩니다. 서버 저장은 뒤에서 이어서 처리합니다.', '느린 PC에서도 화면이 더 빨리 반응합니다.', '매시간 자동 동기화 중에도 저장할 수 있습니다.'] },
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'impr', t: '저장이 끝나지 않아도 입력 내용 보관', b: ['■ 자동 재시도', '- 통신 오류나 서버 혼잡이면 자동으로 다시 저장합니다.', '- 새로고침하거나 창을 닫아도 다음에 접속하면 이어서 저장합니다.', '■ 저장하지 못한 내용', '- 화면의 \'저장 실패\' 표시를 누르면 목록이 열립니다.', '- [다시 저장] 또는 [내용 복사]를 누릅니다.', '■ 여러 명이 함께 고칠 때', '- 다른 사람이 먼저 고친 항목은 덮어쓰지 않고 알려 줍니다.', '- 서로 다른 항목을 고쳤다면 둘 다 저장됩니다.'] },
    { v: 'v82', ws: 'TD', d: '2026-12-24', cat: 'fix', t: '입력이 사라지던 오류 수정', b: ['공정 하나를 저장하면 같은 창의 다른 입력이 지워지던 문제를 고쳤습니다.', '새로고침 도중 저장하면 이전 값으로 돌아가던 문제를 고쳤습니다.'] },
    { v: 'v82', ws: 'T', d: '2026-12-24', cat: 'impr', t: '기타 탭 글 저장 · 삭제 즉시 반영', b: ['협의사항 · 회의록 · 기타 글은 저장하거나 삭제하면 바로 반영됩니다.', '참고자료 파일 업로드는 전과 같이 업로드가 끝난 뒤 반영됩니다.'] },
    { v: 'v82', ws: 'B', d: '2026-12-24', cat: 'fix', t: '작성 중 내용 유지 · 중복 등록 방지', b: ['자동 갱신이 작성 중인 이슈 · 조치 내용을 지우던 문제를 고쳤습니다.', '저장 중 새로고침해도 같은 이슈 · 조치 기록이 두 번 등록되지 않습니다.', '표에서 두 번째로 끌어 선택할 때 선택이 풀리지 않던 문제를 고쳤습니다.'] },
    { v: 'v82', ws: 'TDB', d: '2026-12-24', cat: 'fix', t: '2027년 부적합 번호 분리', b: ['해가 바뀌어 번호가 1번부터 다시 시작해도 2026년 기록을 덮어쓰지 않습니다.', '2027년부터 부적합 번호는 \'2027-1\' 형식으로 표시합니다.'] },
    { v: 'v81', ws: 'DB', d: '2026-12-23', cat: 'feat', t: 'BACKLOG 전체 조회 · 프로젝트 직접 입력', b: ['■ 프로젝트 찾기', '- 연도와 관계없이 BACKLOG의 모든 프로젝트를 검색해 등록 · 배치할 수 있습니다.', '- 찾는 범위는 SYSTEM, SYSTEM편성대기, HISTORY입니다.', '■ 직접 입력', '- BACKLOG에 없는 프로젝트는 이름을 직접 입력해 추가합니다.', '■ 목록 갱신', '- 목록은 매시간 갱신됩니다.', '- 바로 반영하려면 [목록 새로고침]을 누릅니다.'] },
    { v: 'v81', ws: 'DB', d: '2026-12-23', cat: 'feat', t: '카드에서 배치 추가 · 해제', b: ['빈 칸을 누르면 프로젝트를 검색하거나 직접 입력해 바로 배치합니다.', '카드의 [✕]를 누르면 배치를 해제합니다.', '배치를 해제해도 공정 · 이슈 기록은 남습니다.'] },
    { v: 'v81', ws: 'B', d: '2026-12-23', cat: 'feat', t: '1공장 로봇 배치존 5칸 · 3공장 15칸', b: ['■ 배치 칸', '- 1공장에 장비 15칸과 별도로 로봇 배치존 5칸을 추가했습니다.', '- 3공장을 10칸에서 15칸으로 늘렸습니다.', '■ 프로젝트 관리 탭', '- [프로젝트 배치] 버튼을 추가했습니다.', '- 직접 입력한 프로젝트도 표에 표시합니다.'] },
    { v: 'v80', ws: 'T', d: '2026-12-23', cat: 'feat', t: '진동 CSV 20개 일괄 계산 · 한 번에 저장', b: ['■ 파일 넣기', '- FAT 테스트 > 진동에서 X1 · X2 파일을 섞어 한 번에 넣을 수 있습니다.', '- 핸드 · 방향별 최대값 4개를 표시합니다.', '- 파일명에 X1/X2가 없으면 핸드를 직접 지정할 수 있습니다.', '■ 저장', '- 파일명과 맞는 프로젝트가 1건이면 자동으로 선택합니다.', '- 확인창에서 기존 값과 새 값을 비교한 뒤 비밀번호 한 번으로 함께 저장합니다.', '■ 파일별 표', '- 열 필터 · 정렬 · 엑셀 다운로드 · 범위 복사를 추가했습니다.'] },
    { v: 'v80', ws: 'T', d: '2026-12-23', cat: 'impr', t: '진동 측정값을 LONG/LEFT · SHORT/RIGHT 2칸으로 통합', b: ['LONG과 LEFT, SHORT와 RIGHT 측정값을 각각 같은 칸에 표시합니다. (제조 · 품질 · 통합 창)', '기존 LEFT/RIGHT 값도 새 칸에 표시합니다. 한 핸드에 둘 다 있으면 큰 값을 표시합니다.'] },
    { v: 'v79', ws: 'TDB', d: '2026-12-18', cat: 'fix', t: '업데이트 이력 창이 비어 보이던 오류 수정', b: ['[변경사항]을 눌러도 이력이 표시되지 않던 문제를 고쳤습니다.'] },
    { v: 'v79', ws: 'TDB', d: '2026-12-18', cat: 'impr', t: '업데이트 이력을 사이트별로 분리', b: ['■ 사이트별 표시', '- 트랙 · 개발 · 비즈타워 사이트마다 해당하는 업데이트만 표시합니다.', '- 새 업데이트를 알리는 빨간 점과 최근 접속 시각도 사이트별로 표시합니다.', '- 휴대폰 화면에서는 표시하지 않습니다.', '■ 이력 창', '- 날짜별로 묶고, 기능 추가 · 개선 · 오류 수정으로 나눠 건수를 표시합니다.', '- 항목마다 버전 · 제목 · 배포 순번을 표시합니다.'] },
    { v: 'v78', ws: 'B', d: '2026-12-17', cat: 'impr', t: '비즈타워 속도 · 화면 개선', b: ['■ 저장', '- 배치 · 저장 · 삭제가 누르는 즉시 화면에 반영됩니다.', '- 저장이 끝나기 전에 새로고침해도 추가하거나 삭제한 이슈가 그대로 유지됩니다.', '- 프로젝트를 배치하면 관련 이슈를 1분 안에 가져옵니다.', '■ 상단 메뉴', '- 트랙 사이트와 같은 구성으로 정리했습니다.', '- 사용자 목록은 비즈타워 전용으로 따로 관리합니다.', '■ 화면', '- 공장 탭의 숫자는 미결 이슈가 있는 프로젝트 수입니다.', '- 화면 전체 폭을 쓰고, 카드 크기를 화면에 맞춥니다.', '■ 화면 캡처', '- [화면 캡처]를 누르면 공장별 화면을 잘림 없이 이미지 한 장으로 만듭니다.', '- 통합 탭에서는 캡처할 공장을 고릅니다.'] },
    { v: 'v77', ws: 'B', d: '2026-12-17', cat: 'feat', t: '비즈타워 사이트 추가 (장비별 이슈 · 조치현황)', b: ['■ 화면 구성', '- 제목 옆 사이트 선택에서 \'비즈타워\'를 고르면 열립니다.', '- 통합 · 1공장 · 2공장 · 3공장 · 수입검사 · 프로젝트 관리 탭이 있습니다.', '■ 프로젝트 배치', '- 사업장이 성남인 프로젝트를 1공장 15칸 · 2공장 6칸 · 3공장 10칸에 배치합니다.', '- 출하일이 지난 장비는 자동으로 제외합니다.', '■ 이슈 자동 가져오기', '- 배치한 프로젝트의 부적합을 매 정각에 가져옵니다.', '- 대상은 수입/공정, 품질검수(제조) 부적합 관리대장입니다.', '- 조치사항이 자체처리 · 정상진행인 건은 제외합니다.', '■ 수입검사', '- 이슈를 직접 입력합니다. 원인과 세부귀책은 목록에서 고릅니다.', '■ 조치 관리', '- 이슈마다 조치 내용을 시간순으로 남기고 사진을 올릴 수 있습니다. (휴대폰 촬영 가능)', '- 상태는 미조치 · 조치중 · 완료 · 보류이며, 예정일이 지나면 지연으로 표시합니다.', '■ 표와 캡처', '- 일 · 주 · 월 · 프로젝트별로 묶어 볼 수 있습니다.', '- 열 필터 · 정렬 · 엑셀 다운로드 · 범위 복사 · 전체 화면 캡처를 지원합니다.'] },
    { v: 'v76', ws: 'TD', d: '2026-12-09', cat: 'impr', t: '변경사항 버튼을 오른쪽 위로 이동', b: ['오른쪽 위에 [변경사항] · 최근 접속 · 현재 시각을 표시합니다. 휴대폰 화면에서는 숨깁니다.', '[변경사항]을 누르면 업데이트 이력 창이 열리고, 검색과 분류 선택을 할 수 있습니다.', '아직 보지 않은 새 버전이 있으면 빨간 점이 표시됩니다.'] },
    { v: 'v75', ws: 'TD', d: '2026-12-09', cat: 'fix', t: '프로젝트 목록 병행 공정 겹침 수정', b: ['프로젝트 목록에서 병행 공정 이름이 옆의 진척률 칸과 겹치던 문제를 고쳤습니다.', '병행 공정은 \'병행 n개 공정\' 표시 아래 한 줄에 하나씩 표시합니다.', '프로젝트 동기화 탭의 \'사이트 현재 공정\'도 같은 방식으로 표시합니다.'] },
    { v: 'v75', ws: 'T', d: '2026-12-09', cat: 'feat', t: '진동 CSV 파일명 LEFT/RIGHT 인식', b: ['파일명에 LEFT 또는 RIGHT가 있으면 자동으로 인식합니다.', '측정값은 파일명에 적힌 방향 그대로 기록합니다. LONG/SHORT로 바꾸지 않습니다.', '프로젝트 창의 진동 측정값에 LEFT/RIGHT 입력칸을 추가했습니다.'] },
    { v: 'v75', ws: 'T', d: '2026-12-09', cat: 'impr', t: 'FAT 테스트 하위 탭 순서 · 변경사항 표시', b: ['FAT 테스트 하위 탭 순서를 FAT · Resolution 계산 · 진동으로 바꿨습니다.', '왼쪽 아래에 \'변경사항\' 카드를 추가했습니다. 누르면 업데이트 이력이 열립니다.'] },
    { v: 'v74', ws: 'T', d: '2026-12-02', cat: 'feat', t: '관리자 공정 편집 (품질 · 제조)', b: ['관리자 메뉴에서 공정의 순서 · 이름 · 병행 여부를 바꾸고, 공정을 추가하거나 삭제합니다.', '저장하기 전에 바뀌는 내용을 요약해 보여 줍니다.', '기존 진행 기록은 새 공정 번호로 옮겨집니다. 삭제한 공정의 기록은 표시되지 않습니다.'] },
    { v: 'v73', ws: 'T', d: '2026-12-02', cat: 'feat', t: 'FAT 진동 탭 · 통합 창 FAT 측정값 · 로그아웃', b: ['■ 진동 탭', '- FAT 테스트 > 진동에서 여러 CSV의 파일별 MIN-MAX를 계산합니다.', '- 구분별 최대값과 파일 번호를 프로젝트에 업로드합니다.', '■ 통합 대시보드', '- 프로젝트 창 맨 위에 제조 · 품질 FAT 측정값 표를 표시합니다.', '■ 측정값 업로드', '- FAT · 진동 측정값은 업로드할 때마다 비밀번호를 입력합니다.', '■ 로그아웃', '- 상단 [로그아웃]을 누르면 이 브라우저에 남은 작성자와 비밀번호를 지웁니다.'] },
    { v: 'v73', ws: 'T', d: '2026-12-02', cat: 'impr', t: '모바일 배치 현황 요약', b: ['휴대폰에서 배치 번호 · 프로젝트 · 현재 공정 · 진척률을 요약 목록으로 표시합니다.', '휴대폰 · 태블릿에서는 카드 끌기를 쓰지 않습니다. 대시보드 전환이 되지 않던 원인을 없앴습니다.'] },
    { v: 'v71', ws: 'T', d: '2026-11-27', cat: 'feat', t: 'FAT 그래프 저장 · 그래프 확인', b: ['반복정밀도 · AWC 측정값을 업로드하면 그래프 이미지도 함께 저장합니다.', '프로젝트 창의 측정값 오른쪽 [그래프 확인]을 누르면 볼 수 있습니다.', 'FAT 제조 프로젝트 목록에 품질 검수 중이거나 패킹 칸에 있는 프로젝트도 표시합니다.'] },
    { v: 'v71', ws: 'T', d: '2026-11-27', cat: 'fix', t: '제조 · 품질 FAT 측정값이 섞이지 않도록 수정', b: ['측정값을 업로드할 때마다 구분(제조 또는 품질)을 직접 골라야 합니다.', '구분을 고르지 않으면 저장되지 않습니다.'] },
    { v: 'v70', ws: 'TD', d: '2026-11-25', cat: 'feat', t: '관리자 메뉴 추가', b: ['상단 [관리자]를 누르면 관리자 메뉴가 열립니다. 관리자만 사용할 수 있습니다.'] },
    { v: 'v69', ws: 'T', d: '2026-11-20', cat: 'impr', t: '통합 창 이슈 전체 표시 · 기타사항 전체 보기', b: ['통합 대시보드의 프로젝트 창에서 제조 · 품질 이슈를 잘림 없이 표시합니다.', '기타사항을 누르면 전체 내용이 창으로 열립니다.'] },
    { v: 'v67', ws: 'T', d: '2026-11-10', cat: 'impr', t: '통합 대시보드 배치예정 + 패킹 16칸', b: ['통합 대시보드 가운데에 배치예정 8칸과 패킹 8칸을 함께 표시합니다.'] },
    { v: 'v66', ws: 'T', d: '2026-11-04', cat: 'feat', t: '제조 요약 · 제조 FAT 측정값', b: ['제조 프로젝트 창에 진행 요약 · 이슈 요약 · FAT 측정값을 추가했습니다.', 'FAT 측정값을 업로드할 때 제조와 품질을 구분해 저장합니다.'] },
    { v: 'v65', ws: 'T', d: '2026-11-04', cat: 'feat', t: '제조 대시보드 배치예정존 8칸', b: ['제조 대시보드에 배치예정 8칸을 추가했습니다.', '카드를 끌어 장비 칸과 배치예정 칸 사이를 옮길 수 있습니다.'] },
    { v: 'v64', ws: 'TDB', d: '2026-10-31', cat: 'impr', t: '사이트 선택을 목록으로 변경', b: ['제목 옆 사이트 이름을 누르면 목록이 열리고, 이동할 사이트를 고릅니다.'] },
    { v: 'v63', ws: 'D', d: '2026-10-31', cat: 'impr', t: '개발: 등록 창 · 동기화 탭 · 병행 공정 개선', b: ['■ 프로젝트 등록', '- 검색 결과가 1건이면 자동으로 선택되어 바로 등록할 수 있습니다.', '■ 프로젝트 동기화 탭', '- TYPE과 구분을 표시하고, 프로젝트 그룹은 숨겼습니다.', '■ 배치 카드', '- 프로젝트명 옆에 TYPE을 표시합니다.', '■ 공정', '- 3~6번을 병행 공정으로 바꿨습니다.'] },
    { v: 'v62', ws: 'TD', d: '2026-10-31', cat: 'feat', t: '개발 사이트 추가', b: ['한 주소에서 트랙과 개발 사이트를 오갈 수 있습니다.', '개발 사이트는 12개 공정과 배치 8칸이며, 장비 위치를 직접 입력합니다.'] },
    { v: 'v61', ws: 'T', d: '2026-10-30', cat: 'feat', t: '통합 진척률 · 그룹별 진척률', b: ['통합 대시보드에 통합 · 제조 · 품질 평균 진척률을 표시합니다.', '프로젝트 그룹별 진척률을 막대로 표시합니다. 막대를 누르면 그룹의 프로젝트 목록이 열립니다.'] },
    { v: 'v59', ws: 'T', d: '2026-10-29', cat: 'feat', t: 'Resolution 계산 · 기타 탭', b: ['FAT 테스트 아래에 Resolution 계산 탭을 추가했습니다.', 'FAT 테스트 정보에서 프로젝트 이름을 직접 입력할 수 있습니다.', '상단에 기타 탭(협의사항 · 회의록 · 참고자료 · 기타)을 추가했습니다.'] },
    { v: 'v58', ws: 'T', d: '2026-10-28', cat: 'feat', t: '화면 복사 · 품질 16단계 표시', b: ['[화면 복사]를 누르면 공정 목록과 배치도를 이미지로 복사합니다.', '품질 공정 수와 진척률은 출하를 뺀 16단계로 계산합니다.'] },
    { v: 'v54', ws: 'T', d: '2026-10-28', cat: 'impr', t: '패킹 완료 시 진척률 100% 표시', b: ['패킹(서류 동봉)까지 끝나면 진척률을 100%로 표시합니다.', '출하하기 전까지는 패킹 칸에 그대로 남습니다.'] },
    { v: 'v53', ws: 'T', d: '2026-10-28', cat: 'feat', t: '제조 10단계 · 품질 4~6 병행', b: ['■ 제조', '- 제조 공정을 10단계로 나눴습니다.', '- 제조 프로젝트 창에서 시작 공정을 정할 수 있습니다.', '- 제조 프로젝트 창에 부적합 이력을 표시합니다.', '- 프로젝트 목록의 [일괄 적용]에서 제조 공정도 고를 수 있습니다.', '■ 품질', '- 4~6번 공정(진동 · 반복정밀도 · AWC)을 병행 공정으로 바꿨습니다.'] },
    { v: 'v52', ws: 'TD', d: '2026-10-28', cat: 'feat', t: '사용자 목록 · 담당자 자동 입력', b: ['상단 사용자 버튼에서 사용자를 추가합니다. 추가한 이름은 모든 PC에 표시됩니다.', '공정 담당자가 비어 있으면 작성자 이름이 자동으로 들어갑니다. 직접 고칠 수도 있습니다.'] },
    { v: 'v51', ws: 'T', d: '2026-10-28', cat: 'impr', t: '제조 · 품질 기타사항 분리', b: ['제조와 품질 대시보드의 기타사항을 따로 작성합니다.', '통합 대시보드에는 품질 기타사항을 표시합니다.'] },
    { v: 'v49', ws: 'T', d: '2026-10-28', cat: 'impr', t: 'FirstPoint가 없는 FAT 로그 지원', b: ['FirstPoint 줄이 없는 로그도 그래프와 결과값을 계산합니다.', '이때는 로그의 측정값 전체를 사용하고, 화면에 \'FirstPoint 없음\'을 표시합니다.'] },
    { v: 'v48', ws: 'T', d: '2026-10-28', cat: 'feat', t: 'FAT 점 체크 · 범위 삭제 · 측정값 업로드', b: ['■ 점 고르기', '- 그래프의 점을 누르면 측정값 표에 체크됩니다.', '- Index 범위를 입력해 여러 점을 체크하고 [선택 삭제]로 지웁니다.', '■ 측정값 업로드', '- 반복정밀도 · AWC의 P-P Diameter를 프로젝트의 측정값으로 저장합니다.', '■ 부적합 처리현황', '- 매 정각에 자동으로 동기화합니다.'] },
    { v: 'v47', ws: 'T', d: '2026-10-28', cat: 'feat', t: '대시보드 통합 / 제조 / 품질', b: ['대시보드를 통합 · 제조 · 품질로 나눴습니다.', '통합 대시보드는 조회만 할 수 있습니다.'] },
    { v: 'v46', ws: 'T', d: '2026-10-28', cat: 'impr', t: '굵게 서식 · 체크 항목 · 병행 공정', b: ['진행 · 이슈 내용에서 글자를 고르고 Ctrl+B를 누르면 굵게 표시합니다.', '패킹 서류 스캔 공정에 QC시트 · IO시트 체크 항목을 추가했습니다.', '12~15번 공정을 병행 공정으로 묶었습니다.'] },
    { v: 'v45', ws: 'T', d: '2026-10-24', cat: 'impr', t: '진행 · 이슈 입력칸 자동 늘어남', b: ['세부 진행사항과 이슈사항 입력칸이 내용 길이에 맞춰 늘어납니다.'] },
    { v: 'v43', ws: 'T', d: '2026-10-24', cat: 'impr', t: 'FAT 프로젝트 목록 정리', b: ['배치된 프로젝트 중 현재 공정이 3~6번인 프로젝트만 목록에 표시합니다.'] },
    { v: 'v42', ws: 'T', d: '2026-10-24', cat: 'feat', t: 'FAT 테스트 정보 입력 · 파일 이름 자동 지정', b: ['프로젝트 · 핸드 · 테스트 종류 · 번호 · 날짜를 입력합니다.', '내보내는 PNG · 엑셀의 파일 이름이 테스트 정보로 자동 지정됩니다.', '테스트 정보를 모두 입력해야 내보낼 수 있습니다.'] },
    { v: 'v41', ws: 'T', d: '2026-10-24', cat: 'feat', t: 'FAT 그래프와 측정값 표 연결', b: ['표에서 행을 누르면 그래프에 그 점의 위치를 표시합니다.', '그래프에서 점을 누르면 Index와 측정값을 보여 주고, 표의 해당 행으로 이동합니다.'] },
    { v: 'v40', ws: 'T', d: '2026-10-24', cat: 'impr', t: '상단 탭 정리 · 통계 카드 목록', b: ['상단 탭을 대시보드 · 프로젝트 관리 · FAT 테스트로 묶었습니다.', '대시보드의 통계 카드를 누르면 해당 프로젝트 목록이 열립니다.'] },
    { v: 'v39', ws: 'T', d: '2026-10-24', cat: 'feat', t: 'FAT 테스트 탭', b: ['로그를 붙여넣거나 파일을 고르면 반복정밀도 결과값과 그래프를 계산합니다.', '결과는 PNG와 엑셀로 내보낼 수 있습니다.'] },
    { v: 'v36', ws: 'T', d: '2026-10-23', cat: 'feat', t: '프로젝트 창에 부적합 이력 표시', b: ['프로젝트를 누르면 그 장비의 부적합 건수와 미처리 건수를 불량 소분류별로 표시합니다.', '[세부 조회]를 누르면 내용이 표로 열립니다.', '[부적합 탭에서 보기]를 누르면 부적합 처리현황 탭으로 이동합니다.'] },
    { v: 'v35', ws: 'T', d: '2026-10-23', cat: 'impr', t: '공정 순서 변경 · 병행 공정', b: ['패킹 서류 스캔 공정을 클리닝 앞으로 옮겼습니다.', '패킹 서류 스캔과 클리닝을 동시에 진행할 수 있는 병행 공정으로 표시합니다.'] },
    { v: 'v34', ws: 'T', d: '2026-10-23', cat: 'impr', t: '부적합 동기화 방식 변경', b: ['동기화하면 부적합 내용이 구글 시트의 최신 내용으로 바뀝니다.', '사이트에서 체크한 처리완료는 그대로 유지됩니다.'] },
    { v: 'v33', ws: 'T', d: '2026-10-23', cat: 'feat', t: '부적합 처리현황 탭', b: ['공정별 부적합 관리대장에서 트랙 프로젝트의 부적합을 가져옵니다.', '사이트에서 처리완료를 체크할 수 있습니다. 체크는 구글 시트에 반영되지 않습니다.'] },
    { v: 'v30', ws: 'T', d: '2026-10-23', cat: 'feat', t: 'FAT 측정값 · 기타사항 서식', b: ['FAT 측정 공정에 X1 · X2 측정값을 입력할 수 있습니다.', '기타사항에서 고른 글자만 굵게 하거나 크기를 바꿀 수 있습니다.', '전체 공정표가 화면 스크롤을 따라 움직입니다.'] },
    { v: 'v28', ws: 'T', d: '2026-10-23', cat: 'feat', t: '로봇 스펙 표 · 전체 공정표', b: ['배치도 오른쪽 아래에 로봇 스펙 표를 추가했습니다.', '배치도 왼쪽에 전체 공정과 공정별 프로젝트 수를 표시합니다. 화면이 좁으면 숨겨집니다.'] },
    { v: 'v27', ws: 'T', d: '2026-10-22', cat: 'impr', t: '카드 요약 문장 전체 표시', b: ['카드의 진행 · 이슈 요약에서 문장이 중간에 잘리지 않습니다.', '여러 항목은 번호별로 줄을 바꿔 표시합니다.', '내용이 많으면 글자를 줄이고, 그래도 넘치면 카드에 마우스를 올려 전체를 볼 수 있습니다.'] },
    { v: 'v24', ws: 'T', d: '2026-10-22', cat: 'impr', t: '출하 공정 지정 시 출하완료로 이동', b: ['현재 공정을 마지막 출하 공정으로 지정하면 프로젝트가 출하완료로 바뀌고 배치 칸이 비워집니다.'] },
    { v: 'v23', ws: 'T', d: '2026-10-22', cat: 'feat', t: '현재 공정 일괄 지정', b: ['프로젝트 목록에서 여러 건을 체크하고 공정을 고른 뒤 [일괄 적용]을 누릅니다.', '고른 공정보다 앞의 공정은 완료로 처리됩니다.', '출하완료 프로젝트에 배지를 표시합니다.'] },
    { v: 'v17', ws: 'T', d: '2026-10-22', cat: 'impr', t: '동기화 표 정렬', b: ['프로젝트 동기화 표의 열 제목을 누르면 정렬됩니다.', '최종 동기화 시각을 새로고침 버튼 아래로 옮겼습니다.'] },
    { v: 'v15', ws: 'T', d: '2026-10-22', cat: 'feat', t: '배치도 개편 · 드래그 이동', b: ['배치도에 출입문과 패킹 8칸을 추가했습니다.', '카드를 패킹 칸으로 끌면 확인창이 열리고, [예]를 누르면 이동합니다.', '12번에 클리닝(제조) 공정을 추가했습니다.'] },
    { v: 'v14', ws: 'T', d: '2026-10-22', cat: 'impr', t: '프로젝트 창 한 번에 저장', b: ['프로젝트 창 위쪽의 [저장]을 누르면 바꾼 요약과 공정을 한 번에 저장합니다.', '프로젝트 창은 [✕]로만 닫힙니다. 바깥을 눌러도 닫히지 않습니다.'] },
    { v: 'v13', ws: 'T', d: '2026-10-22', cat: 'impr', t: '로봇 배선 해체 · 출하 공정 추가', b: ['11번 로봇 배선 해체(제조)와 마지막 출하완료 공정을 추가했습니다.', '기존 프로젝트의 진행 기록은 새 공정 번호에 맞춰 옮겼습니다.'] },
    { v: 'v12', ws: 'T', d: '2026-10-22', cat: 'impr', t: '프로젝트 목록 기준 변경 · 출하일 표시', b: ['프로젝트 목록을 BACKLOG STATUS의 SYSTEM 시트에서 가져옵니다.', '동기화 탭에 등록일 대신 출하일을 표시합니다. 비어 있으면 \'미정\'으로 표시합니다.'] },
    { v: 'v10', ws: 'T', d: '2026-10-22', cat: 'feat', t: '프로젝트 동기화 탭', b: ['참조 시트에 있는 프로젝트를 골라 사이트에 등록합니다.', '조건부 · 일괄 · 선택 동기화를 할 수 있습니다.'] },
    { v: 'v4', ws: 'T', d: '2026-10-21', cat: 'feat', t: '원하는 공정부터 시작 · 공정 생략', b: ['프로젝트를 등록할 때 시작 공정을 고를 수 있습니다.', '등록한 프로젝트는 [이 공정부터 진행]으로 현재 공정을 바꿉니다.', '필요 없는 공정은 \'생략\'으로 표시할 수 있습니다.'] },
    { v: 'v3', ws: 'T', d: '2026-10-21', cat: 'feat', t: '프로젝트 수정 · 삭제 · 장비 타입 표시', b: ['등록한 프로젝트의 이름을 고치거나 프로젝트를 삭제할 수 있습니다.', '배치 칸마다 전용 장비 타입을 표시합니다.'] },
    { v: 'v2', ws: 'T', d: '2026-10-21', cat: 'feat', t: '프로젝트 관리 탭 · 기타사항 · 엑셀 다운로드', b: ['프로젝트를 개수 제한 없이 등록하고, 배치 번호를 고르면 배치도에 표시합니다.', '배치도의 기타사항을 눌러 내용을 적을 수 있습니다.', '진행현황과 변경 이력을 엑셀로 내려받을 수 있습니다.'] },
    { v: 'v1', ws: 'T', d: '2026-10-21', cat: 'feat', t: '트랙 진행현황 사이트 구축', b: ['장비 배치도에서 프로젝트별 진행현황을 확인합니다.', '프로젝트마다 공정 상태 · 일정 · 담당자 · 이슈를 관리합니다.'] },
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
.cl-box ul { margin: 0; padding-left: 16px; list-style: disc; }
.cl-box li { margin: 0; overflow-wrap: anywhere; }
.cl-box li + li { margin-top: 2px; }
.cl-row .cl-g { margin: 0; }
.cl-row .cl-g + .cl-g { border-top: 1px solid var(--line); }
.cl-row .cl-g > summary { display: grid; grid-template-columns: 14px minmax(0, 1fr); gap: 0; align-items: baseline; padding: 6px 0; font-size: 13px; font-weight: 600; color: var(--text); }
.cl-g[open] { display: grid; grid-template-columns: 168px minmax(0, 1fr); gap: 0 14px; }
.cl-g > ul { padding-top: 6px; padding-bottom: 6px; }
.cl-key { display: inline-block; border: 1px solid var(--line-strong); border-radius: 4px; background: var(--surface); padding: 0 5px; font-size: 12px; line-height: 1.5; font-weight: 600; white-space: nowrap; }
@media (prefers-color-scheme: dark) {
  .cl-rail::after, .cl-vb.cur { background: #6d8cff; }
  .cl-vb { background: #26304a; color: #dbe3ff; }
  .cl-sh .cnt { background: #22305a; color: #a9bcff; }
}
@media (max-width: 640px) { .cl-g[open] { grid-template-columns: minmax(0, 1fr); } .cl-g > ul { padding-top: 0; } .cl-rh { flex-wrap: wrap; } .cl-tt { flex: 1 1 60%; } .cl-day { grid-template-columns: 1fr; } .cl-rail { display: none; } .cl-dl { text-align: left; padding: 0 0 6px; display: flex; gap: 8px; align-items: baseline; } .cl-card { margin-left: 0; padding: 4px 12px 10px; } }`;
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

  const F = { q: '', cat: '', all: false };
  let lastFocus = null;
  function open() {
    if (document.getElementById('clOv')) return;
    if (!LIST.length && !CUR) init();
    injectCss();
    lastFocus = document.activeElement;
    LS.set(kSeen(), curId()); markNew(); F.all = false;
    const ov = document.createElement('div');
    ov.id = 'clOv'; ov.className = 'overlay cl-ov';
    ov.innerHTML = `
      <div class="cl-sheet tl" role="dialog" aria-modal="true" aria-labelledby="clTitle">
        <div class="cl-head"><h3 id="clTitle">업데이트 이력</h3>
          <input type="search" class="in" id="clQ" placeholder="버전 · 제목 · 본문 검색" autocomplete="off" value="${esc(F.q)}">
          <select id="clCat" aria-label="분류"><option value="">전체</option>${CATS.map(([k, l]) => `<option value="${k}" ${F.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <button type="button" class="btn" id="clAll" aria-pressed="false">모두 펼치기</button></div>
        <div class="cl-list" id="clBody"></div>
        <div class="cl-foot"><span id="clCnt"></span><button type="button" class="btn" data-cl-close>닫기</button></div>
      </div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-cl-close]')) close(); });
    ov.querySelector('#clQ').addEventListener('input', (e) => { F.q = e.target.value; paint(); });
    ov.querySelector('#clAll').addEventListener('click', () => { F.all = !F.all; paint(); });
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
  // 본문 줄 → [{ n: 항목 이름, l: [내용] }]
  function parts(b) {
    const out = [];
    (b || []).forEach(s => {
      if (s.startsWith('■ ')) { out.push({ n: s.slice(2), l: [] }); return; }
      if (!out.length) out.push({ n: '', l: [] });
      out[out.length - 1].l.push(s.replace(/^- /, ''));
    });
    return out;
  }
  const lineHTML = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<span class="cl-key">$1</span>');
  const ulHTML = (l) => `<ul>${l.map(s => `<li>${lineHTML(s)}</li>`).join('')}</ul>`;
  function rowHTML(x, q) {
    const ps = parts(x.b), n = ps.reduce((a, p) => a + p.l.length, 0), op = F.all || q ? 'open' : '';
    // 3줄 이하는 바로 표시, 긴 내용은 항목 이름만 보이게 접음
    const body = n <= 3 ? ulHTML([].concat(...ps.map(p => p.l))) : ps.map(p => p.n ? `<details class="cl-g" ${op}><summary>${esc(p.n)}</summary>${ulHTML(p.l)}</details>` : ulHTML(p.l)).join('');
    return `<div class="cl-row"><div class="cl-rh"><span class="cl-vb ${x.v === CUR ? 'cur' : ''}">${esc(x.v)}</span><span class="cl-tt">${esc(x.t)}</span><span class="cl-dep">배포 ${x.no}</span></div>
      <div class="cl-box">${body}</div></div>`;
  }
  function paint() {
    const body = document.getElementById('clBody'); if (!body) return;
    try {
      const q = F.q.trim().toLowerCase();
      const al = document.getElementById('clAll'); al.textContent = F.all ? '모두 접기' : '모두 펼치기'; al.setAttribute('aria-pressed', F.all);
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
