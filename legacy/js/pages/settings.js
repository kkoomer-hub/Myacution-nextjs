/* =========================================================
   pages/settings.js — 모듈 켜기·끄기, 판정 기준, 대출·모델 파라미터
   ========================================================= */
AW.pages.settings = {
  title: () => '설정',
  render(view) {
    const self = this;
    const u = AW.ui, M = AW.modules;
    const cfg = AW.state.cfg();
    const groups = [...new Set(M.LIST.map((m) => m.group))];

    const modCards = groups.map((g) => `<div class="card"><h2>${g}</h2><div class="toggle-list">
      ${M.LIST.filter((m) => m.group === g).map((m) => `<label class="check"><input type="checkbox" data-mod="${m.id}" ${M.isOn(m.id) ? 'checked' : ''}> ${m.label}</label>`).join('')}
    </div></div>`).join('');

    const rightRows = Object.keys(cfg.rights).map((r) => `<tr><td>${r}</td><td>
      <select data-right="${r}" aria-label="${r} 분류">${[['exclude', '즉시 배제'], ['caution', '주의'], ['ignore', '무시']].map(([v, l]) => `<option value="${v}" ${cfg.rights[r] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('');

    const numField = (sec, key, label, val, step, hint = '') => `<div class="field"><label for="s-${sec}-${key}">${label}</label>
      <input type="number" id="s-${sec}-${key}" data-sec="${sec}" data-key="${key}" step="${step}" value="${val}">${hint ? `<span class="small muted">${hint}</span>` : ''}</div>`;

    const theme = AW.store.get('theme', 'system');
    view.innerHTML = `<div class="stack">
      <div class="notice">여기서 바꾼 값은 이 브라우저에 저장되고 모든 화면의 판정에 바로 반영됩니다. 기본값은 <code>js/config.js</code>에 있습니다.</div>
      <h2 style="font-size:var(--fs-h2);margin:8px 0 0">화면 모듈 켜기·끄기</h2>
      <div class="grid grid-3">${modCards}</div>

      <div class="grid grid-2">
        <div class="card"><h2>게이트 1 · 권리 분류 <span class="sub">즉시 배제 / 주의 / 무시</span></h2>
          <div class="table-wrap"><table class="data"><tbody>${rightRows}</tbody></table></div></div>
        <div class="stack">
          <div class="card"><h2>게이트 2 · 가격 기준</h2><div class="filters">
            ${numField('price', 'maxAppraisalToMarket', '감정가÷시세 배제선', cfg.price.maxAppraisalToMarket, 0.01, '1.10 = 110% 초과 시 배제')}
            ${numField('price', 'minMarginRatio', '수익 배제선 (시세 대비)', cfg.price.minMarginRatio, 0.01, '0.95 = 총비용 ≥ 시세 95%면 배제')}
          </div></div>
          <div class="card"><h2>부대비용</h2><div class="filters">
            ${numField('costs', 'consultingFeeRate', '컨설팅 수수료율', cfg.costs.consultingFeeRate, 0.001)}
            ${numField('costs', 'legalFeeRate', '법무비 등', cfg.costs.legalFeeRate, 0.001)}
            ${numField('costs', 'evictionCost', '명도비 (원)', cfg.costs.evictionCost, 100000)}
            ${numField('costs', 'acqTaxNonHousing', '비주택 취득세율', cfg.costs.acqTaxNonHousing, 0.001)}
          </div></div>
          <div class="card"><h2>예상 낙찰가 모델</h2><div class="filters">
            ${numField('model', 'K', '축소추정 K', cfg.model.K, 1)}
            ${numField('model', 'minAnchor', '최소 앵커 표본', cfg.model.minAnchor, 1)}
            ${numField('model', 'sigma', '잔차 표준편차 σ', cfg.model.sigma, 0.001)}
          </div>
          <label class="check" style="margin-top:12px"><input type="checkbox" id="s-corr" ${cfg.model.correction.enabled ? 'checked' : ''}> 감정가÷시세 보정 사용</label>
          <div class="filters" style="margin-top:8px">
            ${numField('corr', 'a', '보정 a', cfg.model.correction.a, 0.001)}
            ${numField('corr', 'b', '보정 b', cfg.model.correction.b, 0.001)}
          </div>
          <p class="small muted">기본 a·b는 동탄 61건 적합값입니다. 수도권 사례 30건 이상으로 재적합한 뒤 켜는 것을 권장합니다.</p></div>
        </div>
      </div>

      <div class="card"><h2>대출 기준 <span class="sub">기준일 ${cfg.loan.basisDate} · 최신 기준 확인 필요</span></h2><div class="filters">
        ${numField('loan', 'dsrRatio', 'DSR 비율', cfg.loan.dsrRatio, 0.01)}
        ${numField('loan', 'rate', '대출 금리', cfg.loan.rate, 0.001)}
        ${numField('loan', 'stressRate', '스트레스 가산금리', cfg.loan.stressRate, 0.001)}
        ${numField('loan', 'years', '상환 기간(년)', cfg.loan.years, 1)}
        ${numField('loan', 'bidCapRatio', '낙찰가 대비 한도', cfg.loan.bidCapRatio, 0.01)}
      </div>
      <p class="small muted">LTV 표·방공제·시가구간 캡·토지거래허가구역 목록은 <code>js/config.js</code>의 <code>loan</code> 항목에서 수정합니다.</p></div>

      <div class="card"><h2>화면</h2><div class="row">
        <label for="s-theme">테마</label><select id="s-theme" style="max-width:200px">
          ${[['system', '시스템 설정 따름'], ['light', '라이트'], ['dark', '다크']].map(([v, l]) => `<option value="${v}" ${theme === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span style="flex:1"></span>
        <button class="btn btn-outline btn-sm" id="s-reset">판정 기준·모듈 초기화</button>
      </div></div>
    </div>`;

    view.querySelectorAll('[data-mod]').forEach((el) => el.onchange = () => M.set(el.dataset.mod, el.checked));
    view.querySelectorAll('[data-right]').forEach((el) => el.onchange = () => AW.state.setCfg('rights', { [el.dataset.right]: el.value }));
    view.querySelectorAll('[data-sec]').forEach((el) => el.onchange = () => {
      const v = +el.value; if (isNaN(v)) return;
      if (el.dataset.sec === 'corr') {
        const cur = AW.state.cfg().model.correction;
        AW.state.setCfg('model', { correction: Object.assign({}, cur, { [el.dataset.key]: v }) });
      } else AW.state.setCfg(el.dataset.sec, { [el.dataset.key]: v });
    });
    view.querySelector('#s-corr').onchange = (e) => {
      const cur = AW.state.cfg().model.correction;
      AW.state.setCfg('model', { correction: Object.assign({}, cur, { enabled: e.target.checked }) });
    };
    view.querySelector('#s-theme').onchange = (e) => { AW.store.set('theme', e.target.value); AW.applyTheme(); };
    view.querySelector('#s-reset').onclick = () => {
      if (!confirm('판정 기준과 모듈 설정을 기본값으로 되돌릴까요? (고객·메모·관심물건은 유지)')) return;
      AW.store.remove('config'); M.reset(); self.render(view);
    };
  }
};
