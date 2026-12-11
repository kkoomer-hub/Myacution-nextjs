'use client';
/* =========================================================
   PropertyDetail — 물건 상세 분석
   요약 헤더 · 3단 게이트 · 예상 낙찰가 3안 · 자금 · 부대비용 · 시세 · 낙찰사례 · 메모
   ========================================================= */
import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { HOUSE_STATUS } from '@/lib/config';
import { costs, daysBefore, prob } from '@/lib/engine/estimate';
import { limit } from '@/lib/engine/loan';
import { analyze } from '@/lib/engine/screen';
import { dateLabel, dday, pct, pyeong, won, wonFull } from '@/lib/format';
import { actions, useActiveClient, useApp, useModule } from '@/lib/state/AppStateProvider';
import type { Analysis, Config, EstimateOk, Gate } from '@/lib/types';
import BidRangeChart from '../charts/BidRangeChart';
import CompsChart from '../charts/CompsChart';
import TradeChart from '../charts/TradeChart';
import LocationCard from '../map/LocationCard';
import { CommitInput, RightTags, StarButton, VerdictBadge } from '../ui';

export default function PropertyDetail({ id }: { id: string }) {
  const d = useApp();
  const client = useActiveClient();
  const p = d.sample.properties.find((x) => x.id === id);
  const a = useMemo(() => (p ? analyze(p, client, d.cfg, d.sample.comps) : null), [p, client, d.cfg, d.sample.comps]);

  if (!a) return <div className="empty">물건을 찾을 수 없습니다. <Link href="/list">목록으로</Link></div>;
  return <DetailBody a={a} />;
}

function DetailBody({ a }: { a: Analysis }) {
  const d = useApp();
  const isOn = useModule();
  const client = useActiveClient();
  const cfg = d.cfg;
  const p = a.p;

  // 내 입찰가 — 같은 물건에 다시 들어오면 직전 값 유지
  const bid = d.bid.id === p.id && d.bid.value ? d.bid.value : (a.est.ok ? a.est.plans[0].bid : p.minPrice);

  const sec: ReactNode[] = [];

  /* 요약 헤더 */
  sec.push(
    <div key="head" className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="row">
            <VerdictBadge v={a.verdict} />
            <span className="num muted">{p.court} {p.caseNo}</span>
            <span className="tag">{p.kind}</span>
            <span className="tag tag-warn">{p.status}</span>
            <RightTags p={p} cfg={cfg} />
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>{p.complex}</div>
          <div className="muted">{p.address} · 전용 {p.areaM2}㎡ ({pyeong(p.areaM2)}평)</div>
        </div>
        <div className="row">
          <StarButton id={p.id} style={{ fontSize: 22 }} />
          <Link className="btn btn-outline btn-sm" href="/list">목록</Link>
        </div>
      </div>
      <hr className="hr" />
      <div className="grid grid-kpi">
        <div><div className="small muted">감정가</div><div className="strong num">{won(p.appraisal)}</div></div>
        <div><div className="small muted">최저가 ({Math.round(p.minPrice / p.appraisal * 100)}%)</div><div className="strong num">{won(p.minPrice)}</div></div>
        <div><div className="small muted">시세 ({a.mkt.source})</div><div className="strong num">{won(a.mkt.value)}</div></div>
        <div><div className="small muted">감정가÷시세</div><div className="strong num">{pct(a.am)}</div></div>
        <div><div className="small muted">매각기일</div><div className="strong num">{dateLabel(p.saleDate)} <span className="tag tag-blue">{dday(p.saleDate, d.today)}</span></div></div>
        <div><div className="small muted">점수</div><div className="strong num">{a.score ? `${a.score.total} / 100` : '—'}</div></div>
      </div>
    </div>,
  );

  /* 3단 게이트 */
  if (isOn('det.gates')) {
    sec.push(<div key="gates" className="grid grid-3">{a.gates.map((g, i) => <GateCard key={g.name} g={g} i={i} malso={p.malso} />)}</div>);
    if (a.score) {
      sec.push(
        <div key="score" className="notice">
          점수 {a.score.total} = 가격 메리트 {a.score.meritPts}/40 (시세 대비 {pct(a.score.merit)} 여유) + 환금성 {a.score.liqPts}/40 + 리스크 {a.score.riskPts}/20
        </div>,
      );
    }
  }

  /* 위치·로드뷰 (카카오맵) */
  if (isOn('map.detail')) {
    sec.push(<LocationCard key={`loc-${p.id}`} p={p} verdict={a.verdict} />);
  }

  const two: ReactNode[] = [];

  /* 예상 낙찰가 */
  if (isOn('det.estimate')) {
    if (!a.est.ok) {
      two.push(
        <div key="est" className="card"><h2>예상 낙찰가</h2>
          <div className="notice warn">산정 불가 — {a.est.reason}</div>
          <p className="small muted">표본이 부족할 때는 숫자를 억지로 내지 않습니다. 인근 사례를 직접 수집해 판단하세요.</p>
        </div>,
      );
    } else {
      two.push(<EstimateCard key="est" a={a} e={a.est} cfg={cfg} bid={bid} />);
    }
  }

  /* 자금 */
  if (isOn('det.funds')) {
    if (!client) {
      two.push(
        <div key="funds" className="card"><h2>자금·대출 한도</h2>
          <div className="empty">상단에서 고객을 선택하면 대출 한도와 필요 현금을 계산합니다</div>
        </div>,
      );
    } else {
      const ln = limit(p, client, bid, a.mkt.value, cfg);
      const cost = costs(p, bid, cfg).total;
      const need = bid + cost - ln.value;
      const ok = need <= client.cash && client.cash >= p.minPrice * 0.1;
      two.push(
        <div key="funds" className="card"><h2>자금·대출 한도 <span className="sub">{client.name} · 입찰가 {won(bid)} 기준</span></h2>
          {ln.manual ? (
            <div className="notice warn">{ln.binding}: {won(ln.value)}</div>
          ) : (
            <>
              <div className="small muted" style={{ marginBottom: 6 }}>
                {ln.regulated ? '토지거래허가구역' : '비규제지역'} · {HOUSE_STATUS[ln.status]}{ln.statusNote ? ` (${ln.statusNote})` : ''}
              </div>
              <table className="data"><tbody>
                {ln.rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td className={`r ${r.key === ln.bindingKey ? 'strong down' : ''}`}>{won(r.value)}{r.key === ln.bindingKey ? ' ◀ 적용' : ''}</td>
                  </tr>
                ))}
              </tbody></table>
            </>
          )}
          <dl className="kv" style={{ marginTop: 12 }}>
            <dt>대출 한도</dt><dd className="strong">{won(ln.value)}</dd>
            <dt>입찰가 + 부대비용</dt><dd>{won(bid + cost)}</dd>
            <dt>필요 현금</dt><dd className={`strong ${need > client.cash ? 'up' : ''}`}>{won(need)}</dd>
            <dt>가용 현금</dt><dd>{won(client.cash)}</dd>
            <dt>입찰보증금 (최저가 10%)</dt><dd>{won(p.minPrice * 0.1)}</dd>
            <dt>고객 최대 입찰가</dt><dd className="strong">{a.maxBid ? wonFull(a.maxBid) : <span className="up">자금 부족</span>}</dd>
          </dl>
          <div className="row" style={{ marginTop: 10 }}>
            {ok
              ? <span className="badge badge-pass"><span className="dot" />자금 가능</span>
              : <span className="badge badge-exclude"><span className="dot" />자금 부족</span>}
            <span className="tag">대출기준 {cfg.loan.basisDate} · 최신 기준 확인 필요</span><span className="tag">6개월 내 전입 필수</span>
          </div>
        </div>,
      );
    }
  }

  /* 부대비용 */
  if (isOn('det.costs')) {
    const c = costs(p, bid, cfg);
    two.push(
      <div key="costs" className="card"><h2>부대비용 <span className="sub">입찰가 {won(bid)} 기준</span></h2>
        <table className="data"><tbody>
          {c.items.map((x) => <tr key={x.label}><td>{x.label}</td><td className="r">{won(x.value)}</td></tr>)}
          <tr><td className="strong">합계</td><td className="r strong">{won(c.total)} <span className="muted small">({pct(c.total / bid)})</span></td></tr>
        </tbody></table>
      </div>,
    );
  }

  /* 시세 */
  if (isOn('det.market')) {
    const m = a.mkt;
    two.push(
      <div key="market" className="card"><h2>시세·실거래 <span className="sub">동일단지·동일평형</span></h2>
        {m.source === '실거래' ? (
          <div className="small muted" style={{ marginBottom: 8 }}>
            최근 {Math.round(m.windowDays! / 30)}개월 {m.n}건 중앙값 = <b>{won(m.value)}</b>{m.widened ? ' (기간 확장)' : ''} · 12개월 {m.n12}건
            {p.households ? ` · 동일평형 세대수 ${p.households.toLocaleString()} · 연 회전율 ${pct(m.n12 / p.households)}` : ''}
          </div>
        ) : m.source === '수동입력'
          ? <div className="notice warn">실거래 데이터 없음 — 수동 입력 시세를 사용 중입니다</div>
          : <div className="notice warn">12개월 실거래 0건 — 시세 검증 불가</div>}
        <TradeChart trades={p.trades} mkt={m} saleDate={p.saleDate} appraisal={p.appraisal} stableBid={a.est.ok ? a.est.plans[0].bid : null} />
        {p.trades.length > 0 && (
          <details className="table-toggle">
            <summary>표로 보기 ({p.trades.length}건)</summary>
            <div className="table-wrap"><table className="data">
              <thead><tr><th>계약일</th><th className="r">층</th><th className="r">거래가</th></tr></thead>
              <tbody>{p.trades.map((t, i) => <tr key={i}><td className="num">{t.date}</td><td className="r">{t.floor}층</td><td className="r">{won(t.price)}</td></tr>)}</tbody>
            </table></div>
          </details>
        )}
      </div>,
    );
  }

  /* 낙찰사례 */
  if (isOn('det.comps')) {
    const comps = d.sample.comps
      .filter((c) => c.cat === p.cat && c.gu === p.gu && c.stage === p.stage && daysBefore(c.date, p.saleDate) > 0)
      .sort((x, y) => y.date.localeCompare(x.date));
    two.push(
      <div key="comps" className="card"><h2>낙찰사례 표본 <span className="sub">동일구·동일단계 {comps.length}건</span></h2>
        {comps.length ? (
          <>
            <CompsChart comps={comps} p={p} applied={a.est.ok ? a.est.r : null} anchor={a.est.ok ? a.est.anchorRate : null} />
            <details className="table-toggle">
              <summary>표로 보기 ({comps.length}건)</summary>
              <div className="table-wrap"><table className="data">
                <thead><tr><th>매각일</th><th>위치</th><th className="r">감정가÷시세</th><th className="r">낙찰가율</th></tr></thead>
                <tbody>{comps.map((c) => (
                  <tr key={c.caseNo}><td className="num">{c.date}</td><td>{c.dong} · {c.complex}</td><td className="r">{pct(c.am)}</td><td className="r strong">{pct(c.rate)}</td></tr>
                ))}</tbody>
              </table></div>
            </details>
          </>
        ) : <div className="empty">사례 없음</div>}
      </div>,
    );
  }

  /* 메모 */
  if (isOn('det.memo')) two.push(<MemoCard key={`memo-${p.id}`} id={p.id} checklist={cfg.checklist} />);

  if (two.length) sec.push(<div key="two" className="grid grid-2">{two}</div>);
  return <div className="stack">{sec}</div>;
}

function GateCard({ g, i, malso }: { g: Gate; i: number; malso: string }) {
  const items = [
    ...g.reasons.map((r) => <li key={'r' + r} className="up">{r}</li>),
    ...g.checks.map((r) => <li key={'c' + r}>확인: {r}</li>),
    ...g.cautions.map((r) => <li key={'w' + r} style={{ color: 'var(--warn)' }}>주의: {r}</li>),
  ];
  let body: ReactNode = items.length ? <ul>{items}</ul> : <div className="small muted">걸리는 항목 없음</div>;
  if (g.skipped) body = <div className="small muted">고객 미선택 — 상단에서 고객을 고르면 판정합니다</div>;
  return (
    <div className={`card gate v-${g.skipped ? 'check' : g.verdict}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <b>게이트 {i + 1} · {g.name}</b>
        {g.skipped ? <span className="badge badge-check">생략</span> : <VerdictBadge v={g.verdict} />}
      </div>
      {body}
      {i === 0 && <div className="small muted" style={{ marginTop: 6 }}>말소기준권리: {malso}</div>}
    </div>
  );
}

function EstimateCard({ a, e, cfg, bid }: { a: Analysis; e: EstimateOk; cfg: Config; bid: number }) {
  const p = a.p;
  // 입력하는 동안만 쓰는 값 — 낙찰확률·억 단위 금액만 실시간으로 바뀐다
  const [draft, setDraft] = useState<number | null>(null);
  const [draftFor, setDraftFor] = useState(bid);
  if (draftFor !== bid) { setDraftFor(bid); setDraft(null); }
  const shown = draft ?? bid;

  // 입력을 끝내면(change) 최저가 아래는 최저가로 올리고, 자금·부대비용 카드까지 다시 계산
  const commit = (raw: string) => {
    setDraft(null);
    actions.setBid(p.id, Math.max(p.minPrice, +raw || p.minPrice));
  };

  return (
    <div className="card"><h2>예상 낙찰가 3안 <span className="sub">모델 v3 · 표본 {e.sample}건</span></h2>
      <div className="plans">{e.plans.map((pl) => (
        <div key={pl.key} className={`plan ${pl.key}`}>
          <div className="name">{pl.label}</div>
          <div className="bid">{wonFull(pl.bid)}</div>
          <div className="meta">감정가 대비 {pct(pl.bid / p.appraisal)} · 낙찰확률 {pct(pl.prob, 0)}</div>
          <div className="meta">{pl.note}{pl.clamped ? ' · 최저가로 상향' : ''}</div>
          <button className="btn btn-sm btn-ghost" style={{ marginTop: 6, paddingLeft: 0 }} onClick={() => actions.setBid(p.id, pl.bid)}>이 금액으로 계산 →</button>
        </div>
      ))}</div>
      <BidRangeChart e={e} minPrice={p.minPrice} market={a.mkt.value} breakEven={a.breakEven} bid={shown} bidProb={prob(shown, e.pred, cfg)} />
      <dl className="kv small" style={{ marginTop: 14 }}>
        <dt>68% 예측구간</dt><dd>{won(e.interval[0])} ~ {won(e.interval[1])}</dd>
        <dt>수익성 한계선</dt><dd>{won(a.breakEven)} <span className="muted">(입찰가+부대비용 = 시세)</span></dd>
        <dt>적용 낙찰가율</dt><dd>{pct(e.r, 2)} <span className="muted">(앵커 {pct(e.anchorRate, 2)} → 축소추정)</span></dd>
        <dt>표본 경로</dt><dd>{e.path.join(' → ')}</dd>
        <dt>감정가÷시세 보정</dt><dd>{e.corr == null ? <span className="muted">꺼짐 (지역 재적합 전)</span> : `ê = ${e.corr.toFixed(3)}`}</dd>
      </dl>
      <hr className="hr" />
      <div className="row">
        <label htmlFor="d-bid" className="strong">내 입찰가</label>
        <CommitInput
          type="number" id="d-bid" step="10000" style={{ maxWidth: 200 }}
          value={bid}
          onDraft={(raw) => setDraft(+raw || 0)}
          onCommit={commit}
        />
        <span className="num">→ 낙찰확률 <b>{pct(prob(shown, e.pred, cfg), 0)}</b></span>
        <span className="small muted">{won(shown)}</span>
      </div>
      <p className="small muted" style={{ marginBottom: 0 }}>과거 사례 기반 추정이며 최종 입찰가는 고객이 결정합니다. 응찰자수 등 사후 변수는 쓰지 않습니다.</p>
    </div>
  );
}

function MemoCard({ id, checklist }: { id: string; checklist: string[] }) {
  const { memo: all } = useApp();
  const memo = all[id] || { text: '', checks: {} };
  const [saved, setSaved] = useState(false);

  const save = (text: string, checks: Record<string, boolean>) => {
    actions.saveMemo(id, { text, checks });
    setSaved(true);
  };
  const toggle = (label: string, on: boolean) => {
    // 기존과 같이 체크된 항목만 저장
    const checks: Record<string, boolean> = {};
    checklist.forEach((c) => { if (c === label ? on : memo.checks[c]) checks[c] = true; });
    save(memo.text, checks);
  };

  return (
    <div className="card"><h2>내 메모·체크리스트 <span className="sub">{saved ? '저장됨' : '자동 저장'}</span></h2>
      <div className="stack" style={{ gap: 8 }}>
        {checklist.map((c) => (
          <label key={c} className="check">
            <input type="checkbox" checked={!!memo.checks[c]} onChange={(e) => toggle(c, e.target.checked)} /> {c}
          </label>
        ))}
      </div>
      <textarea
        style={{ marginTop: 12 }}
        placeholder="임장 메모, 고객 의견, 입찰 전략…"
        aria-label="메모"
        value={memo.text}
        onChange={(e) => {
          const checks: Record<string, boolean> = {};
          checklist.forEach((c) => { if (memo.checks[c]) checks[c] = true; });
          save(e.target.value, checks);
        }}
      />
    </div>
  );
}
