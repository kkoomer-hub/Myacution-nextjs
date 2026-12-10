/* =========================================================
   pages/dashboard.js — 홈 대시보드
   ========================================================= */
AW.pages.dashboard = {
  title: () => '대시보드',
  render(view) {
    const u = AW.ui, M = AW.modules;
    const all = AW.state.analyzeAll();
    const client = AW.state.activeClient();
    const count = (v) => all.filter((a) => a.verdict === v).length;
    const open = (id) => `#/detail/${encodeURIComponent(id)}`;
    const parts = [];

    if (client) {
      parts.push(`<div class="notice">현재 고객 <b>${u.esc(client.name)}</b> 기준으로 자금 게이트까지 판정 중입니다. 상단에서 고객을 바꿀 수 있습니다.</div>`);
    }

    if (M.isOn('dash.kpi')) {
      const week = all.filter((a) => { const d = AW.est.daysBefore(AW.dayOffset(0), a.p.saleDate); return d >= 0 && d <= 7; }).length;
      parts.push(`<div class="grid grid-kpi">
        <div class="card kpi"><div class="label">진행 물건</div><div class="value">${all.length}</div></div>
        <div class="card kpi ok"><div class="label">통과</div><div class="value">${count('pass')}</div></div>
        <div class="card kpi warn"><div class="label">주의</div><div class="value">${count('caution')}</div></div>
        <div class="card kpi kpi-check"><div class="label">확인필요</div><div class="value">${count('check')}</div></div>
        <div class="card kpi bad"><div class="label">배제</div><div class="value">${count('exclude')}</div></div>
        <div class="card kpi"><div class="label">7일 내 입찰</div><div class="value">${week}</div></div>
      </div>`);
    }

    const cards = [];
    if (M.isOn('dash.week')) {
      const rows = all.filter((a) => { const d = AW.est.daysBefore(AW.dayOffset(0), a.p.saleDate); return d >= 0 && d <= 14; })
        .sort((x, y) => x.p.saleDate.localeCompare(y.p.saleDate));
      cards.push(`<div class="card"><h2>입찰 일정 <span class="sub">14일 이내</span></h2>
        ${rows.length ? `<ul class="list-plain">${rows.map((a) => `<li>
          <span class="num strong" style="width:92px">${u.dateLabel(a.p.saleDate)}</span>
          <span class="tag tag-blue">${u.dday(a.p.saleDate)}</span>
          <a class="grow ellipsis" href="${open(a.p.id)}">${u.esc(a.p.complex)} <span class="muted small">${u.esc(a.p.gu)}</span></a>
          ${u.verdictBadge(a.verdict)}</li>`).join('')}</ul>` : '<div class="empty">예정된 입찰이 없습니다</div>'}
      </div>`);
    }

    if (M.isOn('dash.top')) {
      const top = all.filter((a) => a.score).sort((x, y) => y.score.total - x.score.total).slice(0, 5);
      cards.push(`<div class="card"><h2>점수 TOP 5 <span class="sub">통과·주의 물건</span></h2>
        ${top.length ? `<ul class="list-plain">${top.map((a, i) => `<li>
          <span class="strong num" style="width:18px">${i + 1}</span>
          <div class="grow"><a href="${open(a.p.id)}" class="ellipsis" style="display:block">${u.esc(a.p.complex)}</a>
            <span class="small muted">안정안 ${u.won(a.est.ok ? a.est.plans[0].bid : null)} · 시세 대비 ${u.pct(a.discount)} 할인</span></div>
          <div style="width:90px"><div class="bar"><i style="width:${a.score.total}%"></i></div></div>
          <span class="num strong" style="width:28px;text-align:right">${a.score.total}</span></li>`).join('')}</ul>`
          : '<div class="empty">통과한 물건이 없습니다</div>'}
      </div>`);
    }

    if (M.isOn('dash.clients')) {
      const cl = AW.state.clients().map((c) => {
        const res = AW.state.analyzeAll(c);
        const ok = res.filter((a) => a.verdict === 'pass' || a.verdict === 'caution').length;
        return { c, ok };
      });
      cards.push(`<div class="card"><h2>고객별 매칭 <span class="sub">자금 게이트 통과 물건 수</span></h2>
        <ul class="list-plain">${cl.map(({ c, ok }) => `<li>
          <div class="grow"><a href="#/clients/${c.id}">${u.esc(c.name)}</a>
          <div class="small muted">${AW.HOUSE_STATUS[c.houseStatus]} · 가용현금 ${u.won(c.cash)}</div></div>
          <span class="num strong">${ok}건</span></li>`).join('')}</ul></div>`);
    }

    if (M.isOn('dash.fav')) {
      const favs = all.filter((a) => AW.state.isFav(a.p.id));
      cards.push(`<div class="card"><h2>관심물건 <span class="sub">${favs.length}건</span></h2>
        ${favs.length ? `<ul class="list-plain">${favs.map((a) => `<li>
          ${u.verdictBadge(a.verdict)}<a class="grow ellipsis" href="${open(a.p.id)}">${u.esc(a.p.complex)}</a>
          <span class="small muted num">${u.dday(a.p.saleDate)}</span></li>`).join('')}</ul>`
          : '<div class="empty">목록에서 ★를 눌러 관심물건을 추가하세요</div>'}</div>`);
    }

    if (M.isOn('dash.drop')) {
      const drops = all.filter((a) => a.p.stage >= 2 && a.verdict !== 'exclude').sort((x, y) => y.p.stage - x.p.stage);
      cards.push(`<div class="card"><h2>유찰로 가격 매력 <span class="sub">2회 이상 유찰 · 배제 제외</span></h2>
        ${drops.length ? `<ul class="list-plain">${drops.map((a) => `<li>
          <span class="tag tag-warn">${a.p.status}</span>
          <a class="grow ellipsis" href="${open(a.p.id)}">${u.esc(a.p.complex)}</a>
          <span class="small num">최저가 ${u.won(a.p.minPrice)} <span class="muted">(${Math.round(a.p.minPrice / a.p.appraisal * 100)}%)</span></span></li>`).join('')}</ul>`
          : '<div class="empty">해당 물건이 없습니다</div>'}</div>`);
    }

    if (cards.length) parts.push(`<div class="grid grid-2">${cards.join('')}</div>`);
    if (!parts.length) parts.push('<div class="empty">켜진 위젯이 없습니다. <a href="#/settings">설정</a>에서 위젯을 켜세요.</div>');
    parts.push('<p class="small muted">샘플 데이터입니다. 단지명·주소·사건번호는 모두 가상입니다.</p>');
    view.innerHTML = `<div class="stack">${parts.join('')}</div>`;
  }
};
