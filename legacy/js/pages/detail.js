/* =========================================================
   pages/detail.js — 물건 상세 분석
   ========================================================= */
AW.pages.detail = {
  title: (params) => { const p = AW.state.find(params[0]); return p ? p.complex : '물건 상세'; },
  render(view, params) {
    const self = this;
    const u = AW.ui, M = AW.modules;
    const cfg = AW.state.cfg();
    const a = AW.state.analyzeOne(params[0]);
    if (!a) { view.innerHTML = '<div class="empty">물건을 찾을 수 없습니다. <a href="#/list">목록으로</a></div>'; return; }
    const p = a.p, client = AW.state.activeClient();
    self._bid = self._bidFor === p.id && self._bid ? self._bid : (a.est.ok ? a.est.plans[0].bid : p.minPrice);
    self._bidFor = p.id;
    const sec = [];

    /* 요약 헤더 */
    sec.push(`<div class="card">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <div>
          <div class="row">${u.verdictBadge(a.verdict)}<span class="num muted">${p.court} ${p.caseNo}</span><span class="tag">${p.kind}</span><span class="tag tag-warn">${p.status}</span>${u.rightTags(p, cfg)}</div>
          <div style="font-size:20px;font-weight:700;margin-top:6px">${u.esc(p.complex)}</div>
          <div class="muted">${u.esc(p.address)} · 전용 ${p.areaM2}㎡ (${u.pyeong(p.areaM2)}평)</div>
        </div>
        <div class="row">
          <button class="star ${AW.state.isFav(p.id) ? 'on' : ''}" id="d-fav" style="font-size:22px" aria-label="관심물건">${AW.icon('star')}</button>
          <a class="btn btn-outline btn-sm" href="#/list">목록</a>
        </div>
      </div>
      <hr class="hr">
      <div class="grid grid-kpi">
        <div><div class="small muted">감정가</div><div class="strong num">${u.won(p.appraisal)}</div></div>
        <div><div class="small muted">최저가 (${Math.round(p.minPrice / p.appraisal * 100)}%)</div><div class="strong num">${u.won(p.minPrice)}</div></div>
        <div><div class="small muted">시세 (${a.mkt.source})</div><div class="strong num">${u.won(a.mkt.value)}</div></div>
        <div><div class="small muted">감정가÷시세</div><div class="strong num">${u.pct(a.am)}</div></div>
        <div><div class="small muted">매각기일</div><div class="strong num">${u.dateLabel(p.saleDate)} <span class="tag tag-blue">${u.dday(p.saleDate)}</span></div></div>
        <div><div class="small muted">점수</div><div class="strong num">${a.score ? a.score.total + ' / 100' : '—'}</div></div>
      </div>
    </div>`);

    /* 3단 게이트 */
    if (M.isOn('det.gates')) {
      const gateCard = (g, i) => {
        const items = [
          ...g.reasons.map((r) => `<li class="up">${u.esc(r)}</li>`),
          ...g.checks.map((r) => `<li>확인: ${u.esc(r)}</li>`),
          ...g.cautions.map((r) => `<li style="color:var(--warn)">주의: ${u.esc(r)}</li>`)
        ];
        let body = items.length ? `<ul>${items.join('')}</ul>` : '<div class="small muted">걸리는 항목 없음</div>';
        if (g.skipped) body = '<div class="small muted">고객 미선택 — 상단에서 고객을 고르면 판정합니다</div>';
        const extra = i === 0 ? `<div class="small muted" style="margin-top:6px">말소기준권리: ${p.malso}</div>` : '';
        return `<div class="card gate v-${g.skipped ? 'check' : g.verdict}">
          <div class="row" style="justify-content:space-between"><b>게이트 ${i + 1} · ${g.name}</b>${g.skipped ? '<span class="badge badge-check">생략</span>' : u.verdictBadge(g.verdict)}</div>
          ${body}${extra}</div>`;
      };
      sec.push(`<div class="grid grid-3">${a.gates.map(gateCard).join('')}</div>`);
      if (a.score) {
        sec.push(`<div class="notice">점수 ${a.score.total} = 가격 메리트 ${a.score.meritPts}/40 (시세 대비 ${u.pct(a.score.merit)} 여유) + 환금성 ${a.score.liqPts}/40 + 리스크 ${a.score.riskPts}/20</div>`);
      }
    }

    const two = [];
    /* 예상 낙찰가 */
    if (M.isOn('det.estimate')) {
      if (!a.est.ok) {
        two.push(`<div class="card"><h2>예상 낙찰가</h2><div class="notice warn">산정 불가 — ${u.esc(a.est.reason)}</div>
          <p class="small muted">표본이 부족할 때는 숫자를 억지로 내지 않습니다. 인근 사례를 직접 수집해 판단하세요.</p></div>`);
      } else {
        const e = a.est;
        const pts = [p.minPrice, e.interval[0], e.interval[1], a.mkt.value, a.breakEven].filter(Boolean);
        const lo = Math.min(...pts) * 0.97, hi = Math.max(...pts) * 1.03;
        const pos = (v) => ((v - lo) / (hi - lo) * 100).toFixed(2);
        const mark = (v, cls, label, below) => v ? `<div class="mark ${cls} ${below ? 'b' : ''}" style="left:${pos(v)}%"><span>${label}</span></div>` : '';
        two.push(`<div class="card"><h2>예상 낙찰가 3안 <span class="sub">모델 v3 · 표본 ${e.sample}건</span></h2>
          <div class="plans">${e.plans.map((pl) => `<div class="plan ${pl.key}">
            <div class="name">${pl.label}</div><div class="bid">${u.wonFull(pl.bid)}</div>
            <div class="meta">감정가 대비 ${u.pct(pl.bid / p.appraisal)} · 낙찰확률 ${u.pct(pl.prob, 0)}</div>
            <div class="meta">${u.esc(pl.note)}${pl.clamped ? ' · 최저가로 상향' : ''}</div>
            <button class="btn btn-sm btn-ghost" data-usebid="${pl.bid}" style="margin-top:6px;padding-left:0">이 금액으로 계산 →</button></div>`).join('')}</div>
          <div class="band" aria-hidden="true"><div class="track"></div>
            <div class="ci" style="left:${pos(e.interval[0])}%;width:${pos(e.interval[1]) - pos(e.interval[0])}%"></div>
            ${mark(p.minPrice, 'min', '최저가', true)}${mark(e.pred, 'pred', '점추정')}${mark(a.mkt.value, 'mkt', '시세', true)}${mark(a.breakEven, 'be', '수익한계')}
          </div>
          <dl class="kv small" style="margin-top:14px">
            <dt>68% 예측구간</dt><dd>${u.won(e.interval[0])} ~ ${u.won(e.interval[1])}</dd>
            <dt>수익성 한계선</dt><dd>${u.won(a.breakEven)} <span class="muted">(입찰가+부대비용 = 시세)</span></dd>
            <dt>적용 낙찰가율</dt><dd>${u.pct(e.r, 2)} <span class="muted">(앵커 ${u.pct(e.anchorRate, 2)} → 축소추정)</span></dd>
            <dt>표본 경로</dt><dd>${e.path.join(' → ')}</dd>
            <dt>감정가÷시세 보정</dt><dd>${e.corr == null ? '<span class="muted">꺼짐 (지역 재적합 전)</span>' : `ê = ${e.corr.toFixed(3)}`}</dd>
          </dl>
          <hr class="hr">
          <div class="row"><label for="d-bid" class="strong">내 입찰가</label>
            <input type="number" id="d-bid" step="10000" value="${self._bid}" style="max-width:200px">
            <span class="num">→ 낙찰확률 <b id="d-prob">${u.pct(AW.est.prob(self._bid, e.pred, cfg), 0)}</b></span>
            <span class="small muted" id="d-bidwon">${u.won(self._bid)}</span></div>
          <p class="small muted" style="margin-bottom:0">과거 사례 기반 추정이며 최종 입찰가는 고객이 결정합니다. 응찰자수 등 사후 변수는 쓰지 않습니다.</p>
        </div>`);
      }
    }

    /* 자금 */
    if (M.isOn('det.funds')) {
      if (!client) {
        two.push(`<div class="card"><h2>자금·대출 한도</h2><div class="empty">상단에서 고객을 선택하면 대출 한도와 필요 현금을 계산합니다</div></div>`);
      } else {
        const ln = AW.loan.limit(p, client, self._bid, a.mkt.value, cfg);
        const cost = AW.est.costs(p, self._bid, cfg).total;
        const need = self._bid + cost - ln.value;
        const ok = need <= client.cash && client.cash >= p.minPrice * 0.1;
        two.push(`<div class="card"><h2>자금·대출 한도 <span class="sub">${u.esc(client.name)} · 입찰가 ${u.won(self._bid)} 기준</span></h2>
          ${ln.manual ? `<div class="notice warn">${ln.binding}: ${u.won(ln.value)}</div>` : `
          <div class="small muted" style="margin-bottom:6px">${ln.regulated ? '토지거래허가구역' : '비규제지역'} · ${AW.HOUSE_STATUS[ln.status]}${ln.statusNote ? ` (${ln.statusNote})` : ''}</div>
          <table class="data"><tbody>${ln.rows.map((r) => `<tr><td>${u.esc(r.label)}</td><td class="r ${r.key === ln.bindingKey ? 'strong down' : ''}">${u.won(r.value)}${r.key === ln.bindingKey ? ' ◀ 적용' : ''}</td></tr>`).join('')}</tbody></table>`}
          <dl class="kv" style="margin-top:12px">
            <dt>대출 한도</dt><dd class="strong">${u.won(ln.value)}</dd>
            <dt>입찰가 + 부대비용</dt><dd>${u.won(self._bid + cost)}</dd>
            <dt>필요 현금</dt><dd class="strong ${need > client.cash ? 'up' : ''}">${u.won(need)}</dd>
            <dt>가용 현금</dt><dd>${u.won(client.cash)}</dd>
            <dt>입찰보증금 (최저가 10%)</dt><dd>${u.won(p.minPrice * 0.1)}</dd>
            <dt>고객 최대 입찰가</dt><dd class="strong">${a.maxBid ? u.wonFull(a.maxBid) : '<span class="up">자금 부족</span>'}</dd>
          </dl>
          <div class="row" style="margin-top:10px">${ok ? '<span class="badge badge-pass"><span class="dot"></span>자금 가능</span>' : '<span class="badge badge-exclude"><span class="dot"></span>자금 부족</span>'}
          <span class="tag">대출기준 ${cfg.loan.basisDate} · 최신 기준 확인 필요</span><span class="tag">6개월 내 전입 필수</span></div>
        </div>`);
      }
    }

    /* 부대비용 */
    if (M.isOn('det.costs')) {
      const c = AW.est.costs(p, self._bid, cfg);
      two.push(`<div class="card"><h2>부대비용 <span class="sub">입찰가 ${u.won(self._bid)} 기준</span></h2>
        <table class="data"><tbody>${c.items.map((x) => `<tr><td>${x.label}</td><td class="r">${u.won(x.value)}</td></tr>`).join('')}
        <tr><td class="strong">합계</td><td class="r strong">${u.won(c.total)} <span class="muted small">(${u.pct(c.total / self._bid)})</span></td></tr></tbody></table></div>`);
    }

    /* 시세 */
    if (M.isOn('det.market')) {
      const m = a.mkt;
      two.push(`<div class="card"><h2>시세·실거래 <span class="sub">동일단지·동일평형</span></h2>
        ${m.source === '실거래' ? `<div class="small muted" style="margin-bottom:8px">최근 ${Math.round(m.windowDays / 30)}개월 ${m.n}건 중앙값 = <b>${u.won(m.value)}</b>${m.widened ? ' (기간 확장)' : ''} · 12개월 ${m.n12}건${p.households ? ` · 동일평형 세대수 ${p.households.toLocaleString()} · 연 회전율 ${u.pct(m.n12 / p.households)}` : ''}</div>` :
          m.source === '수동입력' ? '<div class="notice warn">실거래 데이터 없음 — 수동 입력 시세를 사용 중입니다</div>' : '<div class="notice warn">12개월 실거래 0건 — 시세 검증 불가</div>'}
        ${p.trades.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>계약일</th><th class="r">층</th><th class="r">거래가</th></tr></thead>
          <tbody>${p.trades.map((t) => `<tr><td class="num">${t.date}</td><td class="r">${t.floor}층</td><td class="r">${u.won(t.price)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      </div>`);
    }

    /* 낙찰사례 */
    if (M.isOn('det.comps')) {
      const comps = AW.state.comps().filter((c) => c.cat === p.cat && c.gu === p.gu && c.stage === p.stage && AW.est.daysBefore(c.date, p.saleDate) > 0)
        .sort((x, y) => y.date.localeCompare(x.date));
      two.push(`<div class="card"><h2>낙찰사례 표본 <span class="sub">동일구·동일단계 ${comps.length}건</span></h2>
        ${comps.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>매각일</th><th>위치</th><th class="r">감정가÷시세</th><th class="r">낙찰가율</th></tr></thead>
        <tbody>${comps.map((c) => `<tr><td class="num">${c.date}</td><td>${c.dong} · ${c.complex}</td><td class="r">${u.pct(c.am)}</td><td class="r strong">${u.pct(c.rate)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">사례 없음</div>'}
      </div>`);
    }

    /* 메모 */
    if (M.isOn('det.memo')) {
      const memo = AW.state.memo(p.id);
      two.push(`<div class="card"><h2>내 메모·체크리스트 <span class="sub" id="d-saved">자동 저장</span></h2>
        <div class="stack" style="gap:8px">${cfg.checklist.map((c, i) => `<label class="check"><input type="checkbox" data-ck="${i}" ${memo.checks[c] ? 'checked' : ''}> ${c}</label>`).join('')}</div>
        <textarea id="d-memo" style="margin-top:12px" placeholder="임장 메모, 고객 의견, 입찰 전략…" aria-label="메모">${u.esc(memo.text)}</textarea></div>`);
    }

    if (two.length) sec.push(`<div class="grid grid-2">${two.join('')}</div>`);
    view.innerHTML = `<div class="stack">${sec.join('')}</div>`;

    /* 이벤트 */
    view.querySelector('#d-fav').onclick = () => { AW.state.toggleFav(p.id); self.render(view, params); };
    view.querySelectorAll('[data-usebid]').forEach((b) => b.onclick = () => { self._bid = +b.dataset.usebid; self.render(view, params); });
    const bidIn = view.querySelector('#d-bid');
    if (bidIn) {
      bidIn.oninput = () => {
        const v = +bidIn.value || 0;
        view.querySelector('#d-prob').textContent = u.pct(AW.est.prob(v, a.est.pred, cfg), 0);
        view.querySelector('#d-bidwon').textContent = u.won(v);
      };
      bidIn.onchange = () => { self._bid = Math.max(p.minPrice, +bidIn.value || p.minPrice); self.render(view, params); };
    }
    const memoEl = view.querySelector('#d-memo');
    if (memoEl) {
      const save = () => {
        const m = { text: memoEl.value, checks: {} };
        view.querySelectorAll('[data-ck]').forEach((ck) => { if (ck.checked) m.checks[cfg.checklist[+ck.dataset.ck]] = true; });
        AW.state.saveMemo(p.id, m);
        view.querySelector('#d-saved').textContent = '저장됨';
      };
      memoEl.oninput = save;
      view.querySelectorAll('[data-ck]').forEach((ck) => ck.onchange = save);
    }
  }
};
