/* =========================================================
   pages/clients.js — 고객 관리 · 예산 매칭
   ========================================================= */
AW.pages.clients = {
  title: () => '고객 관리',
  render(view, params) {
    const self = this;
    const u = AW.ui;
    const list = AW.state.clients();
    const selId = params[0] || (AW.state.activeClient() || list[0] || {}).id;
    const c = list.find((x) => x.id === selId) || null;

    const left = `<div class="card"><h2>고객 <span class="sub">${list.length}명</span></h2>
      <ul class="list-plain">${list.map((x) => `<li><a class="grow" href="#/clients/${x.id}" ${x.id === selId ? 'style="font-weight:700"' : ''}>${u.esc(x.name)}</a>
        <span class="small muted">${AW.HOUSE_STATUS[x.houseStatus]}</span></li>`).join('')}</ul>
      <button class="btn btn-outline btn-sm" id="c-new" style="margin-top:12px">+ 고객 추가</button></div>`;

    let right = '<div class="card empty">고객을 선택하세요</div>';
    if (c) {
      const res = AW.state.analyzeAll(c);
      const matched = res.filter((a) => a.verdict === 'pass' || a.verdict === 'caution').sort((x, y) => (y.score ? y.score.total : 0) - (x.score ? x.score.total : 0));
      const fundOnly = res.filter((a) => a.gates[2].verdict !== 'exclude' && a.verdict !== 'pass' && a.verdict !== 'caution');
      const num = (k, label, step = 1000000) => `<div class="field"><label for="c-${k}">${label} <span class="muted" data-won="${k}">${u.won(c[k])}</span></label><input type="number" id="c-${k}" data-k="${k}" step="${step}" value="${c[k]}"></div>`;
      const sidoChips = ['서울', '경기', '인천'].map((s) => `<button class="chip ${c.prefSido.includes(s) ? 'on' : ''}" data-sido="${s}" aria-pressed="${c.prefSido.includes(s)}">${s}</button>`).join('');
      const catChips = AW.CATEGORIES.map((t) => `<button class="chip ${c.prefCats.includes(t.id) ? 'on' : ''}" data-pcat="${t.id}" aria-pressed="${c.prefCats.includes(t.id)}">${t.label}</button>`).join('');

      right = `<div class="stack">
        <div class="card"><h2>고객 정보 <span class="sub">입력 즉시 저장 · 판정에 반영</span></h2>
          <div class="filters">
            <div class="field"><label for="c-name">이름</label><input type="text" id="c-name" data-k="name" value="${u.esc(c.name)}"></div>
            <div class="field"><label for="c-houseStatus">주택 보유 구분</label><select id="c-houseStatus" data-k="houseStatus">${Object.entries(AW.HOUSE_STATUS).map(([k, v]) => `<option value="${k}" ${c.houseStatus === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
            ${num('income', '본인 연소득')}${num('coupleIncome', '부부합산 연소득')}
            ${num('cash', '가용 현금', 10000000)}${num('annualDebtPay', '기존 대출 연 상환액')}
            ${num('nonHousingLoan', '비주택 대출 예상액(수동)', 10000000)}
          </div>
          <div class="row" style="gap:24px;margin-top:12px;align-items:flex-start">
            <div class="field"><span class="label">선호 지역</span><div class="chips">${sidoChips}</div></div>
            <div class="field"><span class="label">선호 용도</span><div class="chips">${catChips}</div></div>
            <label class="check" style="margin-top:18px"><input type="checkbox" data-k="residence" ${c.residence ? 'checked' : ''}> 실거주 (6개월 내 전입 가능)</label>
          </div>
          <div class="field" style="margin-top:12px"><label for="c-note">메모</label><input type="text" id="c-note" data-k="note" value="${u.esc(c.note || '')}"></div>
          <div class="row" style="margin-top:14px">
            <button class="btn btn-sm" id="c-activate">이 고객으로 판정하기</button>
            <button class="btn btn-sm btn-ghost" id="c-del">삭제</button>
          </div>
          ${c.residence ? '' : '<div class="notice warn" style="margin-top:10px">실거주 불가 — 경락잔금대출은 6개월 내 전입 조건이라 사용할 수 없습니다. 대출 한도를 0으로 보고 판단하세요.</div>'}
        </div>
        <div class="card"><h2>매칭 물건 <span class="sub">3단 게이트 모두 통과(주의 포함) ${matched.length}건</span></h2>
          ${matched.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>판정</th><th>물건</th><th class="r">안정안</th><th class="r">최대 입찰가</th><th class="r">점수</th></tr></thead>
          <tbody>${matched.map((a) => `<tr class="clickable" data-go="${a.p.id}"><td>${u.verdictBadge(a.verdict)}</td><td><b>${u.esc(a.p.complex)}</b> <span class="small muted">${a.p.gu} · ${a.p.status}</span></td>
            <td class="r">${u.won(a.est.ok ? a.est.plans[0].bid : null)}</td><td class="r strong">${u.won(a.maxBid)}</td><td class="r">${a.score ? a.score.total : '—'}</td></tr>`).join('')}</tbody></table></div>`
            : '<div class="empty">조건에 맞는 물건이 없습니다</div>'}
          ${fundOnly.length ? `<h3>자금은 되지만 다른 게이트에서 걸린 물건 ${fundOnly.length}건</h3>
            <div class="chips">${fundOnly.map((a) => `<a class="chip" href="#/detail/${a.p.id}">${u.esc(a.p.complex)} · ${AW.screen.VERDICT[a.verdict].label}</a>`).join('')}</div>` : ''}
        </div></div>`;
    }

    view.innerHTML = `<div class="grid grid-side">${left}${right}</div>`;

    /* 이벤트 */
    const save = (patch, rerender) => {
      const all = AW.state.clients();
      const i = all.findIndex((x) => x.id === c.id);
      all[i] = Object.assign(all[i], patch);
      AW.state.saveClients(all);
      AW.renderClientPicker();
      if (rerender) self.render(view, [c.id]);
    };
    view.querySelector('#c-new').onclick = () => {
      const all = AW.state.clients();
      const id = 'c' + Date.now().toString(36);
      all.push({ id, name: '새 고객', houseStatus: 'general', income: 60000000, coupleIncome: 60000000, cash: 200000000, annualDebtPay: 0,
        prefSido: ['서울'], prefCats: ['apt'], residence: true, nonHousingLoan: 0, note: '' });
      AW.state.saveClients(all); AW.renderClientPicker(); AW.router.go('clients/' + id);
    };
    if (!c) return;
    view.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      el.onchange = () => {
        let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (+el.value || 0) : el.value;
        save({ [k]: v }, true);
      };
      if (el.type === 'number') el.oninput = () => { const w = view.querySelector(`[data-won="${k}"]`); if (w) w.textContent = u.won(+el.value || 0); };
    });
    const toggleArr = (key, val) => { const arr = [...c[key]]; const i = arr.indexOf(val); if (i >= 0) arr.splice(i, 1); else arr.push(val); save({ [key]: arr }, true); };
    view.querySelectorAll('[data-sido]').forEach((b) => b.onclick = () => toggleArr('prefSido', b.dataset.sido));
    view.querySelectorAll('[data-pcat]').forEach((b) => b.onclick = () => toggleArr('prefCats', b.dataset.pcat));
    view.querySelector('#c-activate').onclick = () => { AW.state.setActiveClient(c.id); AW.renderClientPicker(); AW.router.go('list'); };
    view.querySelector('#c-del').onclick = () => {
      if (!confirm(`${c.name} 고객을 삭제할까요?`)) return;
      AW.state.saveClients(AW.state.clients().filter((x) => x.id !== c.id));
      if ((AW.state.activeClient() || {}).id === c.id) AW.state.setActiveClient(null);
      AW.renderClientPicker(); AW.router.go('clients');
    };
    view.querySelectorAll('tr[data-go]').forEach((tr) => tr.onclick = () => AW.router.go('detail/' + tr.dataset.go));
  }
};
