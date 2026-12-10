/* =========================================================
   pages/list.js — 물건 검색·목록
   ========================================================= */
AW.listState = AW.listState || {
  cat: 'apt', sido: '', minA: '', maxA: '', minStage: '', from: '', to: '',
  verdicts: [], excludeRights: [], budgetOnly: false, hideExcluded: false, sort: 'dday', dir: 1
};

AW.pages.list = {
  title: () => '물건 검색',
  render(view) {
    const self = this;
    const u = AW.ui, M = AW.modules, S = AW.listState;
    const cfg = AW.state.cfg();
    const client = AW.state.activeClient();
    const all = AW.state.analyzeAll();

    const rightsAll = [...new Set(AW.state.properties().flatMap((p) => p.rights))];
    const sidos = [...new Set(AW.state.properties().map((p) => p.sido))];

    // 필터 적용
    const filtered = all.filter((a) => {
      const p = a.p;
      if (S.cat !== 'all' && p.cat !== S.cat) return false;
      if (S.sido && p.sido !== S.sido) return false;
      if (S.minA && p.appraisal < S.minA * 1e8) return false;
      if (S.maxA && p.appraisal > S.maxA * 1e8) return false;
      if (S.minStage !== '' && p.stage < +S.minStage) return false;
      if (S.from && p.saleDate < S.from) return false;
      if (S.to && p.saleDate > S.to) return false;
      if (S.verdicts.length && !S.verdicts.includes(a.verdict)) return false;
      if (S.excludeRights.some((r) => p.rights.includes(r))) return false;
      if (S.hideExcluded && a.verdict === 'exclude') return false;
      if (S.budgetOnly && client && a.gates[2].verdict === 'exclude') return false;
      return true;
    });

    // 컬럼 정의
    const COLS = [
      { id: 'col.fav', label: AW.icon('star'), cell: (a) => `<button class="star ${AW.state.isFav(a.p.id) ? 'on' : ''}" data-fav="${a.p.id}" aria-label="관심물건">${AW.icon('star')}</button>` },
      { id: 'col.verdict', label: '판정', sort: (a) => AW.screen.VERDICT[a.verdict].rank, cell: (a) => u.verdictBadge(a.verdict) },
      { id: 'col.case', label: '사건번호', sort: (a) => a.p.id, cell: (a) => `<span class="num">${a.p.caseNo}</span><div class="small muted">${a.p.status}</div>` },
      { id: 'col.addr', label: '단지·주소', cls: 'addr', cell: (a) => `<b>${u.esc(a.p.complex)}</b> <span class="tag">${a.p.kind}</span><div class="sub">${u.esc(a.p.address)}</div>` },
      { id: 'col.area', label: '전용(평)', r: 1, sort: (a) => a.p.areaM2, cell: (a) => `${u.pyeong(a.p.areaM2)}<div class="small muted">${a.p.areaM2}㎡</div>` },
      { id: 'col.appraisal', label: '감정가', r: 1, sort: (a) => a.p.appraisal, cell: (a) => u.won(a.p.appraisal) },
      { id: 'col.min', label: '최저가', r: 1, sort: (a) => a.p.minPrice, cell: (a) => `${u.won(a.p.minPrice)}<div class="small muted">${Math.round(a.p.minPrice / a.p.appraisal * 100)}%</div>` },
      { id: 'col.market', label: '시세', r: 1, sort: (a) => a.mkt.value || 0, cell: (a) => a.mkt.value ? `${u.won(a.mkt.value)}<div class="small muted">${a.mkt.source}</div>` : '<span class="muted">검증불가</span>' },
      { id: 'col.am', label: '감정가÷시세', r: 1, sort: (a) => a.am || 9, cell: (a) => a.am ? `<span class="${a.am > cfg.price.maxAppraisalToMarket ? 'up strong' : a.am <= 0.95 ? 'down' : ''}">${u.pct(a.am)}</span>` : '—' },
      { id: 'col.est', label: '예상낙찰(안정)', r: 1, sort: (a) => (a.est.ok ? a.est.plans[0].bid : 0), cell: (a) => a.est.ok ? `<b>${u.won(a.est.plans[0].bid)}</b>` : '<span class="muted">산정불가</span>' },
      { id: 'col.discount', label: '시세대비', r: 1, sort: (a) => a.discount == null ? -9 : a.discount, cell: (a) => a.discount == null ? '—' : a.discount < 0 ? `<span class="up">+${u.pct(-a.discount)}</span>` : `<span class="${a.discount >= 0.1 ? 'down strong' : ''}">−${u.pct(a.discount)}</span>` },
      { id: 'col.maxbid', label: '고객 최대입찰', r: 1, sort: (a) => a.maxBid || 0, cell: (a) => client ? (a.maxBid ? u.won(a.maxBid) : '<span class="up">불가</span>') : '<span class="muted small">고객 미선택</span>' },
      { id: 'col.dday', label: '매각기일', sort: (a) => a.p.saleDate, cell: (a) => `${u.dateLabel(a.p.saleDate)}<div class="small muted">${u.dday(a.p.saleDate)}</div>` },
      { id: 'col.score', label: '점수', r: 1, sort: (a) => (a.score ? a.score.total : -1), cell: (a) => a.score ? `<b>${a.score.total}</b>` : '—' },
      { id: 'col.rights', label: '특수권리', cell: (a) => u.rightTags(a.p, cfg) || '<span class="muted small">없음</span>' }
    ].filter((c) => M.isOn(c.id));

    const sortCol = COLS.find((c) => c.id === 'col.' + S.sort) || COLS.find((c) => c.sort);
    if (sortCol && sortCol.sort) {
      filtered.sort((x, y) => { const a = sortCol.sort(x), b = sortCol.sort(y); return (a > b ? 1 : a < b ? -1 : 0) * S.dir; });
    }

    const catCount = (id) => all.filter((a) => id === 'all' || a.p.cat === id).length;
    const tabs = [...AW.CATEGORIES, { id: 'all', label: '전체' }];
    const chip = (key, val, label, extra = 'on') => {
      const on = S[key].includes(val);
      return `<button class="chip ${on ? extra : ''}" data-chip="${key}" data-val="${val}" aria-pressed="${on}">${label}</button>`;
    };

    view.innerHTML = `
      <div class="tabs" role="tablist">${tabs.map((t) => `<button role="tab" data-cat="${t.id}" class="${S.cat === t.id ? 'active' : ''}">${t.label}<span class="count">${catCount(t.id)}</span></button>`).join('')}</div>
      <div class="card" style="margin-bottom:16px">
        <div class="filters">
          <div class="field"><label for="f-sido">지역</label><select id="f-sido"><option value="">전체</option>${sidos.map((s) => `<option ${S.sido === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
          <div class="field"><span class="label">감정가 (억)</span><div class="range"><input type="number" id="f-minA" min="0" step="0.5" placeholder="최소" value="${S.minA}" aria-label="감정가 최소"><span>~</span><input type="number" id="f-maxA" min="0" step="0.5" placeholder="최대" value="${S.maxA}" aria-label="감정가 최대"></div></div>
          <div class="field"><label for="f-stage">유찰 횟수</label><select id="f-stage"><option value="">전체</option>${[0, 1, 2, 3].map((n) => `<option value="${n}" ${String(S.minStage) === String(n) ? 'selected' : ''}>${n === 0 ? '신건 포함 전체' : n + '회 이상'}</option>`).join('')}</select></div>
          <div class="field"><span class="label">매각기일</span><div class="range"><input type="date" id="f-from" value="${S.from}" aria-label="시작일"><span>~</span><input type="date" id="f-to" value="${S.to}" aria-label="종료일"></div></div>
        </div>
        <hr class="hr">
        <div class="row" style="gap:16px;align-items:flex-start">
          <div class="field"><span class="label">판정</span><div class="chips">${['pass', 'caution', 'check', 'exclude'].map((v) => chip('verdicts', v, AW.screen.VERDICT[v].label)).join('')}</div></div>
          <div class="field"><span class="label">제외할 특수권리</span><div class="chips">${rightsAll.map((r) => chip('excludeRights', r, r, 'on-bad')).join('')}</div></div>
        </div>
        <hr class="hr">
        <div class="row" style="gap:18px">
          <label class="check"><input type="checkbox" id="f-hideEx" ${S.hideExcluded ? 'checked' : ''}> 배제 물건 숨기기</label>
          <label class="check"><input type="checkbox" id="f-budget" ${S.budgetOnly ? 'checked' : ''} ${client ? '' : 'disabled'}> 고객 예산 안의 물건만 ${client ? `<span class="muted">(${u.esc(client.name)})</span>` : '<span class="muted small">— 상단에서 고객 선택</span>'}</label>
          <span class="spacer" style="flex:1"></span>
          <button class="btn btn-outline btn-sm" id="f-reset">필터 초기화</button>
        </div>
      </div>
      <div class="row" style="margin-bottom:8px"><span class="strong">${filtered.length}건</span><span class="muted small">· 행을 누르면 분석 화면으로 이동 · 컬럼은 설정에서 켜고 끌 수 있음</span></div>
      <div class="table-wrap"><table class="data">
        <thead><tr>${COLS.map((c) => {
          const active = sortCol && c.id === sortCol.id;
          return `<th class="${c.r ? 'r' : ''} ${c.sort ? 'sortable' : ''}" ${c.sort ? `data-sort="${c.id.slice(4)}"` : ''} ${active ? `aria-sort="${S.dir > 0 ? 'ascending' : 'descending'}"` : ''}>${c.label}${active ? `<span class="arrow">${AW.icon(S.dir > 0 ? 'chevron-up' : 'chevron-down')}</span>` : ''}</th>`;
        }).join('')}</tr></thead>
        <tbody>${filtered.length ? filtered.map((a) => `<tr class="clickable ${a.verdict === 'exclude' ? 'excluded' : ''}" data-id="${a.p.id}">${COLS.map((c) => `<td class="${c.r ? 'r' : ''} ${c.cls || ''}">${c.cell(a)}</td>`).join('')}</tr>`).join('')
          : `<tr><td colspan="${COLS.length}" class="empty">조건에 맞는 물건이 없습니다</td></tr>`}</tbody>
      </table></div>`;

    // 이벤트
    const rerender = () => self.render(view);
    view.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => { S.cat = b.dataset.cat; rerender(); });
    const bind = (id, key, fn = (v) => v) => { const el = view.querySelector('#' + id); el.onchange = () => { S[key] = fn(el.type === 'checkbox' ? el.checked : el.value); rerender(); }; };
    bind('f-sido', 'sido'); bind('f-minA', 'minA'); bind('f-maxA', 'maxA'); bind('f-stage', 'minStage');
    bind('f-from', 'from'); bind('f-to', 'to'); bind('f-hideEx', 'hideExcluded'); bind('f-budget', 'budgetOnly');
    view.querySelectorAll('[data-chip]').forEach((b) => b.onclick = () => {
      const arr = S[b.dataset.chip], i = arr.indexOf(b.dataset.val);
      if (i >= 0) arr.splice(i, 1); else arr.push(b.dataset.val);
      rerender();
    });
    view.querySelector('#f-reset').onclick = () => {
      Object.assign(S, { sido: '', minA: '', maxA: '', minStage: '', from: '', to: '', verdicts: [], excludeRights: [], budgetOnly: false, hideExcluded: false });
      rerender();
    };
    view.querySelectorAll('th[data-sort]').forEach((th) => th.onclick = () => {
      if (S.sort === th.dataset.sort) S.dir *= -1; else { S.sort = th.dataset.sort; S.dir = 1; }
      rerender();
    });
    view.querySelectorAll('tr[data-id]').forEach((tr) => tr.onclick = (e) => {
      if (e.target.closest('[data-fav]')) return;
      AW.router.go('detail/' + encodeURIComponent(tr.dataset.id));
    });
    view.querySelectorAll('[data-fav]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); AW.state.toggleFav(b.dataset.fav); rerender(); });
  }
};
