'use client';
/* =========================================================
   Settings — 모듈 켜기·끄기, 판정 기준, 대출·모델 파라미터, 테마
   ========================================================= */
import Link from 'next/link';
import { MODULES, isOn } from '@/lib/modules';
import { actions, useApp } from '@/lib/state/AppStateProvider';
import type { ConfigSection } from '@/lib/state/config-merge';
import type { RightClass, Theme } from '@/lib/types';
import { CommitInput, Select } from '../ui';

const RIGHT_OPTIONS: [RightClass, string][] = [['exclude', '즉시 배제'], ['caution', '주의'], ['ignore', '무시']];
const THEMES: [Theme, string][] = [['system', '시스템 설정 따름'], ['light', '라이트'], ['dark', '다크']];

export default function Settings() {
  const d = useApp();
  const cfg = d.cfg;
  const groups = [...new Set(MODULES.map((m) => m.group))];

  /** 숫자 설정 하나 — 입력을 끝내면 저장. sec 'corr'는 model.correction 안의 값 */
  const numField = (sec: ConfigSection | 'corr', key: string, label: string, val: number, step: number, hint = '') => (
    <div className="field" key={`${sec}-${key}`}>
      <label htmlFor={`s-${sec}-${key}`}>{label}</label>
      <CommitInput
        type="number" id={`s-${sec}-${key}`} step={step} value={val}
        onCommit={(raw) => {
          const v = +raw;
          if (isNaN(v)) return;
          if (sec === 'corr') actions.setCfg('model', { correction: { ...cfg.model.correction, [key]: v } });
          else actions.setCfg(sec, { [key]: v });
        }}
      />
      {hint && <span className="small muted">{hint}</span>}
    </div>
  );

  const reset = () => {
    if (!confirm('판정 기준과 모듈 설정을 기본값으로 되돌릴까요? (고객·메모·관심물건은 유지)')) return;
    actions.resetConfigAndModules();
  };

  return (
    <div className="stack">
      <div className="notice">여기서 바꾼 값은 이 브라우저에 저장되고 모든 화면의 판정에 바로 반영됩니다. 기본값은 <code>src/lib/config.ts</code>에 있습니다.</div>
      <h2 style={{ fontSize: 'var(--fs-h2)', margin: '8px 0 0' }}>화면 모듈 켜기·끄기</h2>
      <div className="grid grid-3">{groups.map((g) => (
        <div key={g} className="card"><h2>{g}</h2>
          <div className="toggle-list">{MODULES.filter((m) => m.group === g).map((m) => (
            <label key={m.id} className="check">
              <input type="checkbox" checked={isOn(d.modules, m.id)} onChange={(e) => actions.setModule(m.id, e.target.checked)} /> {m.label}
            </label>
          ))}</div>
        </div>
      ))}</div>

      <div className="grid grid-2">
        <div className="card"><h2>게이트 1 · 권리 분류 <span className="sub">즉시 배제 / 주의 / 무시</span></h2>
          <div className="table-wrap"><table className="data"><tbody>
            {Object.keys(cfg.rights).map((r) => (
              <tr key={r}>
                <td>{r}</td>
                <td>
                  <Select
                    ariaLabel={`${r} 분류`} value={cfg.rights[r]} onChange={(v) => actions.setCfg('rights', { [r]: v })}
                    options={RIGHT_OPTIONS.map(([v, l]) => ({ value: v, label: l }))}
                  />
                </td>
              </tr>
            ))}
          </tbody></table></div>
        </div>
        <div className="stack">
          <div className="card"><h2>게이트 2 · 가격 기준</h2><div className="filters">
            {numField('price', 'maxAppraisalToMarket', '감정가÷시세 배제선', cfg.price.maxAppraisalToMarket, 0.01, '1.10 = 110% 초과 시 배제')}
            {numField('price', 'minMarginRatio', '수익 배제선 (시세 대비)', cfg.price.minMarginRatio, 0.01, '0.95 = 총비용 ≥ 시세 95%면 배제')}
          </div></div>
          <div className="card"><h2>부대비용</h2><div className="filters">
            {numField('costs', 'consultingFeeRate', '컨설팅 수수료율', cfg.costs.consultingFeeRate, 0.001)}
            {numField('costs', 'legalFeeRate', '법무비 등', cfg.costs.legalFeeRate, 0.001)}
            {numField('costs', 'evictionCost', '명도비 (원)', cfg.costs.evictionCost, 100000)}
            {numField('costs', 'acqTaxNonHousing', '비주택 취득세율', cfg.costs.acqTaxNonHousing, 0.001)}
          </div></div>
          <div className="card"><h2>예상 낙찰가 모델</h2>
            <div className="filters">
              {numField('model', 'K', '축소추정 K', cfg.model.K, 1)}
              {numField('model', 'minAnchor', '최소 앵커 표본', cfg.model.minAnchor, 1)}
              {numField('model', 'sigma', '잔차 표준편차 σ', cfg.model.sigma, 0.001)}
            </div>
            <label className="check" style={{ marginTop: 12 }}>
              <input
                type="checkbox" checked={cfg.model.correction.enabled}
                onChange={(e) => actions.setCfg('model', { correction: { ...cfg.model.correction, enabled: e.target.checked } })}
              /> 감정가÷시세 보정 사용
            </label>
            <div className="filters" style={{ marginTop: 8 }}>
              {numField('corr', 'a', '보정 a', cfg.model.correction.a, 0.001)}
              {numField('corr', 'b', '보정 b', cfg.model.correction.b, 0.001)}
            </div>
            <p className="small muted">기본 a·b는 동탄 61건 적합값입니다. 수도권 사례 30건 이상으로 재적합한 뒤 켜는 것을 권장합니다.</p>
          </div>
        </div>
      </div>

      <div className="card"><h2>대출 기준 <span className="sub">기준일 {cfg.loan.basisDate} · 최신 기준 확인 필요</span></h2>
        <div className="filters">
          {numField('loan', 'dsrRatio', 'DSR 비율', cfg.loan.dsrRatio, 0.01)}
          {numField('loan', 'rate', '대출 금리', cfg.loan.rate, 0.001)}
          {numField('loan', 'stressRate', '스트레스 가산금리', cfg.loan.stressRate, 0.001)}
          {numField('loan', 'years', '상환 기간(년)', cfg.loan.years, 1)}
          {numField('loan', 'bidCapRatio', '낙찰가 대비 한도', cfg.loan.bidCapRatio, 0.01)}
        </div>
        <p className="small muted">LTV 표·방공제·시가구간 캡·토지거래허가구역 목록은 <code>src/lib/config.ts</code>의 <code>loan</code> 항목에서 수정합니다.</p>
      </div>

      <div className="card"><h2>화면</h2>
        <div className="row">
          <label htmlFor="s-theme">테마</label>
          <Select
            id="s-theme" style={{ maxWidth: 200 }} value={d.theme} onChange={(v) => actions.setTheme(v as Theme)}
            options={THEMES.map(([v, l]) => ({ value: v, label: l }))}
          />
          <span style={{ flex: 1 }} />
          <button className="btn btn-outline btn-sm" onClick={reset}>판정 기준·모듈 초기화</button>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>화면에 쓰는 색·글자·부품은 <Link href="/design">디자인 시스템</Link>에서 볼 수 있습니다.</p>
      </div>
    </div>
  );
}
