'use client';
/* =========================================================
   PropertyDetail — 물건 상세 분석
   요약 헤더 · 3단 게이트 · 예상 낙찰가 3안 · 자금 · 부대비용 · 시세 · 낙찰사례 · 메모
   ========================================================= */
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { HOUSE_STATUS } from '@/lib/config';
import { daysBefore } from '@/lib/engine/estimate';
import { dateLabel, pct, pyeong, won, wonFull } from '@/lib/format';
import { actions, useActiveClient, useAnalyses, useApp, useModule } from '@/lib/state/AppStateProvider';
import { quoteBidAction } from '@/server/actions/workspace';
import type { Analysis, BidQuote, Client, EstimateOk, Gate, Trade } from '@/lib/types';
import BidRangeChart from '../charts/BidRangeChart';
import CompsChart from '../charts/CompsChart';
import TradeChart from '../charts/TradeChart';
import LocationCard from '../map/LocationCard';
import SyncTrades from '../market/SyncTrades';
import { CommitInput, DDay, RightTags, StarButton, StatusMark, VerdictBadge, VerdictIcon, tidy } from '../ui';
import ScoreMeter from '../charts/ScoreMeter';

/** trades: 이 물건의 실거래 목록 (화면 공통 자료에는 빠져 있어 상세 화면이 따로 받아 넘긴다) */
export default function PropertyDetail({ id, trades }: { id: string; trades: Trade[] }) {
  const all = useAnalyses();
  const a = all.find((x) => x.p.id === id) || null;

  if (!a) return <div className="empty">물건을 찾을 수 없습니다. <Link href="/list">목록으로</Link></div>;
  return <DetailBody a={a} trades={trades} />;
}

function DetailBody({ a, trades }: { a: Analysis; trades: Trade[] }) {
  const d = useApp();
  const isOn = useModule();
  const client = useActiveClient();
  const cfg = d.cfg;
  const p = a.p;

  // 내 입찰가 — 같은 물건에 다시 들어오면 직전 값 유지
  const bid = d.bid.id === p.id && d.bid.value ? d.bid.value : (a.est.ok ? a.est.plans[0].bid : p.minPrice);
  // 입찰가를 바꾸면 서버가 그 금액으로 다시 계산한다. 기본 금액은 판정 결과에 이미 들어 있다.
  const q = useBidQuote(a, client, bid);

  const sec: ReactNode[] = [];

  /* 요약 헤더 */
  sec.push(
    <div key="head" className="card">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="meta-line">
            <VerdictBadge v={a.verdict} />
            <span className="num">{p.court} {p.caseNo}</span>
            <span>{p.kind}</span>
            <span>{p.status}</span>
            {p.rights.length > 0 && <span>특수권리 <RightTags p={p} cfg={cfg} /></span>}
          </div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 6 }}>{p.complex}</div>
          <div className="muted">{p.address} · 전용 {p.areaM2}㎡ ({pyeong(p.areaM2)}평)</div>
          {p.missing && p.missing.length > 0 && (
            <div className="notice" style={{ marginTop: 4 }}>미입력: {p.missing.join(', ')}. 입력하기 전에는 점수에 기본값을 씁니다.</div>
          )}
        </div>
        <div className="row">
          <StarButton id={p.id} style={{ fontSize: 22 }} />
          {p.sourceUrl && <a className="btn btn-outline btn-sm" href={p.sourceUrl} target="_blank" rel="noopener noreferrer">마이옥션에서 보기</a>}
          <Link className="btn btn-outline btn-sm" href={`/properties/${encodeURIComponent(p.id)}/edit`}>수정</Link>
          <Link className="btn btn-outline btn-sm" href="/list">목록</Link>
        </div>
      </div>
      <hr className="hr" />
      <div className="grid grid-kpi">
        <div><div className="small muted">감정가</div><div className="strong num">{won(p.appraisal)}</div></div>
        <div><div className="small muted">최저가 ({Math.round(p.minPrice / p.appraisal * 100)}%)</div><div className="strong num">{won(p.minPrice)}</div></div>
        <div><div className="small muted">시세 ({a.mkt.source})</div><div className="strong num">{won(a.mkt.value)}</div></div>
        <div><div className="small muted">감정가÷시세</div><div className="strong num">{pct(a.am)}</div></div>
        <div><div className="small muted">매각기일</div><div className="strong num">{dateLabel(p.saleDate)} <DDay date={p.saleDate} today={d.today} /></div></div>
        <div><div className="small muted">점수</div><div className="strong num">{a.score ? `${a.score.total} / 100` : <span className="muted">없음</span>}</div></div>
      </div>
    </div>,
  );

  /* 3단 게이트 */
  if (isOn('det.gates')) {
    sec.push(<VerdictPanel key="gates" a={a} />);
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
          <div className="notice warn">산정 불가: {tidy(a.est.reason)}</div>
          <p className="small muted">표본이 부족할 때는 숫자를 억지로 내지 않습니다. 인근 사례를 직접 수집해 판단하세요.</p>
        </div>,
      );
    } else {
      two.push(<EstimateCard key="est" a={a} e={a.est} bid={bid} q={q} />);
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
      const ln = q.loan;
      const cost = q.cost.total;
      const need = q.need ?? 0;
      const ok = need <= client.cash && client.cash >= p.minPrice * 0.1;
      if (!ln) two.push(<div key="funds" className="card"><h2>자금·대출 한도</h2><div className="empty">계산 중</div></div>);
      else two.push(
        <div key="funds" className="card" aria-busy={q.pending}><h2>자금·대출 한도 <span className="sub">{client.name} · 입찰가 {won(q.bid)} 기준{q.pending ? ' · 계산 중' : ''}</span></h2>
          {ln.manual ? (
            <div className="notice warn">{tidy(ln.binding)}: {won(ln.value)}</div>
          ) : (
            <>
              <div className="small muted" style={{ marginBottom: 6 }}>
                {ln.regulated ? '토지거래허가구역' : '비규제지역'} · {HOUSE_STATUS[ln.status]}{ln.statusNote ? ` (${tidy(ln.statusNote)})` : ''}
              </div>
              <table className="data data-kv"><tbody>
                {ln.rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td className={`r ${r.key === ln.bindingKey ? 'strong down' : ''}`}>{won(r.value)}{r.key === ln.bindingKey ? ' (적용 한도)' : ''}</td>
                  </tr>
                ))}
              </tbody></table>
            </>
          )}
          <dl className="kv" style={{ marginTop: 12 }}>
            <dt>대출 한도</dt><dd className="strong">{won(ln.value)}</dd>
            <dt>입찰가 + 부대비용</dt><dd>{won(q.bid + cost)}</dd>
            <dt>필요 현금</dt><dd className={`strong ${need > client.cash ? 'up' : ''}`}>{won(need)}</dd>
            <dt>가용 현금</dt><dd>{won(client.cash)}</dd>
            <dt>입찰보증금 (최저가 10%)</dt><dd>{won(p.minPrice * 0.1)}</dd>
            <dt>고객 최대 입찰가</dt><dd className="strong">{a.maxBid ? wonFull(a.maxBid) : <span className="up">자금 부족</span>}</dd>
          </dl>
          <div className="row" style={{ marginTop: 10 }}>
            {ok ? <StatusMark kind="pass">자금 충분</StatusMark> : <StatusMark kind="exclude">자금 부족</StatusMark>}
            <span className="small muted">대출기준 {cfg.loan.basisDate} · 최신 기준 확인 필요 · 6개월 내 전입 필수</span>
          </div>
        </div>,
      );
    }
  }

  /* 부대비용 */
  if (isOn('det.costs')) {
    const c = q.cost;
    two.push(
      <div key="costs" className="card" aria-busy={q.pending}><h2>부대비용 <span className="sub">입찰가 {won(q.bid)} 기준{q.pending ? ' · 계산 중' : ''}</span></h2>
        <table className="data data-kv"><tbody>
          {c.items.map((x) => <tr key={x.label}><td>{x.label}</td><td className="r">{won(x.value)}</td></tr>)}
          <tr><td className="strong">합계</td><td className="r strong">{won(c.total)} <span className="muted small">({pct(c.total / q.bid)})</span></td></tr>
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
          ? <div className="notice warn">실거래 데이터가 없어 수동 입력 시세를 사용 중입니다</div>
          : <div className="notice warn">12개월 실거래 0건: 시세 검증 불가</div>}
        {trades.length === 0 && <SyncTrades />}
        <TradeChart trades={trades} mkt={m} saleDate={p.saleDate} appraisal={p.appraisal} stableBid={a.est.ok ? a.est.plans[0].bid : null} />
        {trades.length > 0 && (
          <details className="table-toggle">
            <summary>표로 보기 ({trades.length}건)</summary>
            <div className="table-wrap"><table className="data">
              <thead><tr><th>계약일</th><th className="r">층</th><th className="r">거래가</th></tr></thead>
              <tbody>{trades.map((t, i) => <tr key={i}><td className="num">{t.date}</td><td className="r">{t.floor}층</td><td className="r">{won(t.price)}</td></tr>)}</tbody>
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

/** 판정 패널 · 권리·가격·자금을 한 줄씩. 사유가 있을 때만 줄이 길어진다. 전체 판정은 셋 중 가장 낮은 결과 */
function VerdictPanel({ a }: { a: Analysis }) {
  const sc = a.score;
  return (
    <section className="card verdict-panel" aria-labelledby="vp-title">
      <div className="vp-head">
        <h2 id="vp-title">판정</h2>
        <VerdictIcon v={a.verdict} big />
        <span className="vp-note">세 단계 중 가장 낮은 결과</span>
      </div>
      <ol className="vp-rows">
        {a.gates.map((g, i) => <GateRow key={g.name} g={g} i={i} malso={a.p.malso} safeBid={i === 0 ? a.tenant?.minSafeBid ?? null : null} />)}
      </ol>
      {sc ? (
        <div className="vp-score">
          <div className="total"><span className="label">점수</span><b className="num">{sc.total}</b><span className="of">/100</span></div>
          <div className="parts"><ScoreMeter s={sc} full /></div>
          <div className="margin"><span className="label">시세 대비 여유</span><b className="num">{pct(sc.merit)}</b></div>
        </div>
      ) : (
        <div className="vp-score none">점수 없음 <span>통과·주의 물건만 점수를 매깁니다</span></div>
      )}
    </section>
  );
}

function GateRow({ g, i, malso, safeBid }: { g: Gate; i: number; malso: string; safeBid: number | null }) {
  const items = [
    ...g.reasons.map((r) => <li key={'r' + r} className="up">{tidy(r)}</li>),
    ...g.checks.map((r) => <li key={'c' + r}>확인: {tidy(r)}</li>),
    ...g.cautions.map((r) => <li key={'w' + r} className="warn-text">주의: {tidy(r)}</li>),
    ...(g.notes || []).map((r) => <li key={'n' + r}>{tidy(r)}</li>),
  ];
  return (
    <li className={`vp-row r-${g.skipped ? 'skip' : g.verdict}`}>
      <span className="step"><span className="n">{i + 1}</span>{g.name}</span>
      <VerdictIcon v={g.verdict} skipped={g.skipped} />
      <div className="detail">
        {g.skipped
          ? <span className="muted">고객을 고르면 판정합니다</span>
          : items.length ? <ul>{items}</ul> : <span className="muted">해당 없음</span>}
        {i === 0 && <span className="malso">말소기준권리 {malso}</span>}
        {safeBid != null && <span className="malso">임차인 보증금 전액 배당: 낙찰가 {won(safeBid)} 이상</span>}
      </div>
    </li>
  );
}

function EstimateCard({ a, e, bid, q }: { a: Analysis; e: EstimateOk; bid: number; q: Quote }) {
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
      <div className="table-wrap">
        <table className="data plans-table">
          <thead><tr><th>안</th><th className="r">입찰가</th><th className="r">감정가 대비</th><th className="r">낙찰확률</th><th>근거</th><th><span className="sr-only">적용</span></th></tr></thead>
          <tbody>{e.plans.map((pl) => {
            const cur = pl.bid === bid;
            return (
              <tr key={pl.key} className={cur ? 'current' : ''}>
                <td className="strong">{pl.label}</td>
                <td className="r strong">{won(pl.bid)}</td>
                <td className="r">{pct(pl.bid / p.appraisal)}</td>
                <td className="r">{pct(pl.prob, 0)}</td>
                <td className="basis">{tidy(pl.note)}{pl.clamped ? ' · 최저가로 상향' : ''}</td>
                <td className="r">
                  {cur
                    ? <span className="applied">적용 중</span>
                    : <button className="btn btn-sm btn-outline" onClick={() => actions.setBid(p.id, pl.bid)} aria-label={`${pl.label} ${won(pl.bid)} 적용`}>적용</button>}
                </td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <BidRangeChart e={e} minPrice={p.minPrice} market={a.mkt.value} breakEven={a.breakEven} bid={q.bid} bidProb={q.prob ?? 0} />
      <dl className="kv small" style={{ marginTop: 14 }}>
        <dt>68% 예측구간</dt><dd>{won(e.interval[0])} ~ {won(e.interval[1])}</dd>
        <dt>수익성 한계선</dt><dd>{won(a.breakEven)} <span className="muted">(입찰가+부대비용 = 시세)</span></dd>
        <dt>적용 낙찰가율</dt><dd>{pct(e.r, 2)} <span className="muted">(앵커 {pct(e.anchorRate, 2)}에서 축소추정)</span></dd>
        <dt>표본 경로</dt><dd>{e.path.join(', ')}</dd>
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
        <span className="num">낙찰확률 <b>{draft != null || q.pending ? '계산 중' : pct(q.prob, 0)}</b></span>
        <span className="small muted">{won(shown)}</span>
      </div>
      {q.tenant && !q.pending && q.tenant.status === 'exclude' && (
        <div className="notice warn" role="alert" style={{ marginTop: 8 }}>
          이 금액으로 낙찰받으면 대항력 임차인의 보증금 {won(q.tenant.assumed)}을 떠안습니다.
          {q.tenant.minSafeBid != null ? ` 전액 배당이 되려면 ${won(q.tenant.minSafeBid)} 이상이어야 합니다.` : ''}
        </div>
      )}
      <p className="small muted" style={{ marginBottom: 0 }}>과거 사례 기반 추정이며 최종 입찰가는 고객이 결정합니다. 응찰자수 등 사후 변수는 쓰지 않습니다.</p>
    </div>
  );
}

type Quote = BidQuote & { pending: boolean };

/** 입찰가에 따라 달라지는 값. 기본 입찰가는 서버가 보낸 판정 결과를 그대로 쓰고, 바꾼 금액은 서버에 다시 묻는다. */
function useBidQuote(a: Analysis, client: Client | null, bid: number): Quote {
  const base = useMemo<BidQuote>(() => {
    const plan = a.est.ok ? a.est.plans.find((pl) => pl.bid === a.bid) : undefined;
    return {
      bid: a.bid, cost: a.cost, prob: plan ? plan.prob : null,
      loan: a.gates[2].loan ?? null, need: a.gates[2].need ?? null, tenant: a.tenant ?? null,
    };
  }, [a]);
  const key = `${a.p.id}|${client ? client.id : ''}|${bid}`;
  const [got, setGot] = useState<{ key: string; base: BidQuote; quote: BidQuote } | null>(null);
  const isBase = bid === a.bid;

  useEffect(() => {
    if (isBase) return;
    let stale = false;
    quoteBidAction(a.p.id, client ? client.id : null, bid).then((r) => {
      if (!stale && r.ok) setGot({ key, base, quote: r.quote });
    }).catch(() => { /* 연결 오류: 이전 값을 그대로 둔다 */ });
    return () => { stale = true; };
    // base가 바뀌면(고객 정보·판정 기준 수정) 같은 금액도 다시 계산한다
  }, [isBase, key, base, a.p.id, client, bid]);

  if (isBase) return { ...base, pending: false };
  if (got && got.key === key && got.base === base) return { ...got.quote, pending: false };
  // 응답 전: 직전 값을 흐리게 보여 준다
  return { ...(got ? got.quote : base), pending: true };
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
