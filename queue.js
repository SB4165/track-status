// 저장 대기열 (트랙 · 개발 · 비즈타워 공용): 화면에는 바로 반영하고, 서버에는 순서대로 묶어서 보냅니다.
// - 보내지 못한 저장은 이 브라우저(localStorage)에 남아 새로고침·재접속 후에도 이어서 저장됩니다. 비밀번호는 저장하지 않습니다.
// - 통신 오류·서버 혼잡은 자동으로 다시 시도하고, 서버가 거절한 저장(다른 사람이 먼저 수정 등)은 '저장 실패' 목록에 내용이 남습니다.
// - 저장마다 opId가 있어 같은 저장이 두 번 전송돼도 서버는 한 번만 처리합니다 (Code.gs runOps_).
(function (root) {
  'use strict';
  const MAX_AGE = 24 * 3600e3, MAX_OPS = 20, MAX_BYTES = 6e6;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // o: { prefix, send(ops) -> {results, ...}, hasKey(body), askKey(body) -> Promise<bool>, dropKey(body), onReply(json, doneOps), onChange(), label(body) -> 제목, text(body) -> 내용 }
  root.SaveQueue = function (o) {
    let ops = [], running = false, fails = 0, wake = null, timer = 0, started = false, paused = false, seq = 0;
    const lsKey = (op) => o.prefix + op.opId;
    const put = (op) => { if (op.once) return; try { localStorage.setItem(lsKey(op), JSON.stringify({ opId: op.opId, at: op.at, n: op.n, body: op.body, error: op.error, code: op.code })); } catch (_) { /* storage full: kept in memory, leaving the page asks first */ } };
    const drop = (op) => { ops = ops.filter(x => x !== op); try { localStorage.removeItem(lsKey(op)); } catch (_) { /* ignore */ } };
    const live = () => ops.filter(x => !x.error), failed = () => ops.filter(x => x.error);
    const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    // waiting / failed saves also show as a button above any open window (the header is covered then, and hidden on phones)
    let chip = null;
    const changed = () => {
      if (o.onChange) o.onChange();
      const st = status(), on = st && st.cls !== 'run';
      if (!chip && on) { chip = document.createElement('button'); chip.type = 'button'; chip.className = 'sq-chip'; chip.addEventListener('click', open); document.body.appendChild(chip); }
      if (chip) { chip.hidden = !on; if (on) { chip.textContent = st.text; chip.dataset.sq = st.cls; } }
    };
    // left over from an earlier visit (or another tab: the server skips an opId it already has)
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i); if (!k || k.indexOf(o.prefix) !== 0) continue;
        try { const x = JSON.parse(localStorage.getItem(k)); if (x && x.opId && x.body && x.body.action) { x.adopted = true; if (!x.error && Date.now() - x.at > MAX_AGE) { x.error = '하루 넘게 저장되지 않은 내용입니다. 확인 후 다시 저장하세요.'; x.code = 'OLD'; } ops.push(x); } } catch (_) { /* broken entry */ }
      }
      ops.sort((a, b) => a.at - b.at || (a.n || 0) - (b.n || 0));
    } catch (_) { /* storage blocked */ }

    function add(body, opt) { // opt: { apply, key (one-time password: kept in memory only) }
      const op = Object.assign({ opId: newId(), at: Date.now(), n: ++seq, body }, opt || {}); if (op.key) op.once = true;
      ops.push(op); put(op); paused = false; changed(); kick(30); return op;
    }
    function kick(ms) { if (!started) return; if (running) { return; } clearTimeout(timer); timer = setTimeout(pump, ms || 0); }
    const rest = (ms) => new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); wake = null; r(); } wake = done; });
    async function pump() {
      if (running) return; running = true;
      try {
        while (live().length) {
          const first = live()[0];
          if (!first.once && !o.hasKey(first.body)) { if (!(await o.askKey(first.body))) { paused = true; break; } continue; }
          const batch = []; let size = 0;
          for (const op of live()) { if (!op.once && !o.hasKey(op.body)) break; const n = JSON.stringify(op.body).length; if (batch.length && (batch.length >= MAX_OPS || size + n > MAX_BYTES)) break; batch.push(op); size += n; }
          changed();
          let j;
          try { j = await o.send(batch); } catch (e) { fails++; root.console && console.warn('save retry:', e && e.message); changed(); await rest(Math.min(60, 2 * Math.pow(2, Math.min(fails - 1, 5))) * 1000); continue; }
          const by = {}; ((j && j.results) || []).forEach(r => { by[r.opId] = r; });
          const done = [], bad = []; let again = false;
          batch.forEach(op => {
            const r = by[op.opId];
            if (!r) { again = true; return; } // not reached
            if (!r.ok && r.code === 'BUSY' && (op.tries = (op.tries || 0) + 1) < 8) { again = true; return; } // temporary failure
            if (r.ok) { op.result = r; done.push(op); drop(op); return; }
            if (/비밀번호가 올바르지/.test(r.error || '') && !op.once) { o.dropKey(op.body); return; } // asked again on the next round
            op.error = r.error || '저장 실패'; op.code = r.code || ''; put(op); bad.push(op);
          });
          if (done.length || bad.length) fails = 0; else if (again) fails++;
          if (o.onReply) o.onReply(j, done, bad);
          changed();
          if (again) await rest(Math.min(60, 2 * Math.pow(2, Math.min(Math.max(fails - 1, 0), 5))) * 1000);
        }
      } finally { running = false; changed(); }
      if (o.onIdle && !live().length) o.onIdle();
      if (live().length && !paused) kick(0);
    }
    const go = () => { paused = false; if (wake) wake(); else kick(0); };
    root.addEventListener('online', go);
    root.addEventListener('beforeunload', e => { if (live().length) { e.preventDefault(); e.returnValue = ''; } });

    // status line: '저장 중… (2)' / '저장 대기 2건 · 재시도 중' / '저장 실패 1건'
    function status() {
      const n = live().length, f = failed().length;
      if (f) return { cls: 'bad', text: `저장 실패 ${f}건 — 눌러서 확인` + (n ? ` · 저장 중 ${n}` : '') };
      if (n && paused) return { cls: 'wait', text: `저장 대기 ${n}건 — 눌러서 비밀번호 입력` };
      if (n && fails) return { cls: 'wait', text: `저장 대기 ${n}건 · 자동 재시도 중` };
      if (n) return { cls: 'run', text: `저장 중… (${n})` };
      return null;
    }
    function open() { // click on the status line
      if (!failed().length) { if (live().length) go(); return; }
      const ov = document.createElement('div'); ov.className = 'overlay sq-ov'; ov.style.zIndex = '95';
      const draw = () => {
        const fs = failed(); if (!fs.length) { ov.remove(); return; }
        ov.innerHTML = `<div class="sheet narrow" role="dialog" aria-modal="true" aria-label="저장 실패"><div class="sheet-head"><div><div class="eyebrow">내용은 지워지지 않고 이 브라우저에 남아 있습니다</div><h2>저장 실패 ${fs.length}건</h2></div><div class="head-act"><button class="icon-btn" data-q="x" aria-label="닫기">✕</button></div></div>
          <div class="sheet-body">${fs.map(op => `<div class="sq-it" data-id="${esc(op.opId)}"><b>${esc(o.label(op.body))}</b><small>${new Date(op.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}${op.body.user ? ' · ' + esc(op.body.user) : ''}</small><p class="sq-er">${esc(op.error)}</p>${o.text(op.body) ? `<pre>${esc(o.text(op.body))}</pre>` : ''}
          <div class="sq-b"><button class="btn primary" data-q="re">${op.code === 'CONFLICT' ? '내 내용으로 덮어쓰기' : '다시 저장'}</button><button class="btn" data-q="cp">내용 복사</button><button class="btn danger" data-q="rm">버리기</button></div></div>`).join('')}</div></div>`;
      };
      ov.addEventListener('click', e => {
        const b = e.target.closest('[data-q]'); if (!b) return;
        if (b.dataset.q === 'x') { ov.remove(); return; }
        const id = b.closest('.sq-it').dataset.id, op = ops.find(x => x.opId === id); if (!op) { draw(); return; }
        if (b.dataset.q === 'cp') { const t = o.text(op.body) || o.label(op.body); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = '복사됨'; }).catch(() => { b.textContent = '복사 안 됨 — 직접 선택하세요'; }); return; }
        if (b.dataset.q === 'rm') { if (!root.confirm('이 내용을 버릴까요? 되돌릴 수 없습니다.')) return; drop(op); draw(); changed(); return; }
        if (op.code === 'CONFLICT') op.body.force3 = true;
        drop(op); op.opId = newId(); op.at = Date.now(); op.n = ++seq; op.error = ''; op.code = ''; ops.push(op); put(op); // goes to the end of the queue as a new save
        if (o.onRequeue) o.onRequeue(op); draw(); changed(); go();
      });
      document.body.appendChild(ov); draw();
    }
    return {
      add, open, status, live, failed, retry: go,
      count: () => live().length,
      start() { started = true; changed(); if (live().length) kick(0); },
    };
  };
})(window);
