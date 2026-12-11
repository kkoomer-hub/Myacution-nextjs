'use client';
/* =========================================================
   Dashboard — 홈 대시보드 (위젯 6개, 설정에서 켜고 끔)
   ========================================================= */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { HOUSE_STATUS } from '@/lib/config';
import { daysBefore } from '@/lib/engine/estimate';
import { analyze } from '@/lib/engine/screen';
import { dateLabel, pct, won } from '@/lib/format';
import { useActiveClient, useAnalyses, useApp, useModule } from '@/lib/state/AppStateProvider';
import type { Verdict } from '@/lib/types';
import { DDay, VerdictBadge } from '../ui';
import ScoreMeter, { ScoreLegend } from '../charts/ScoreMeter';

const open = (id: string) => `/detail/${encodeURIComponent(id)}`;

const DIST: { v: Verdict; label: string }[] = [
  { v: 'pass', label: '통과' }, { v: 'caution', label: '주의' }, { v: 'check', label: '확인필요' }, { v: 'exclude', label: '배제' },
];

export default function Dashboard() {
  const d = useApp();
  const isOn = useModule();
  const all = useAnalyses();
  const client = useActiveClient();
  const count = (v: Verdict) => all.filter((a) => a.verdict === v).length;
  const within = (saleDate: string, n: number) => { const x = daysBefore(d.sample.todayStr, saleDate); return x >= 0 && x <= n; };

  const parts: ReactNode[] = [];

  if (isOn('dash.kpi')) {
    const week = all.filter((a) => within(a.p.saleDate, 7)).length;
    const dist = DIST.map((x) => ({ ...x, n: count(x.v) }));
    parts.push(
      <div key="kpi" className="card summary">
        <div><div className="label">진행 물건</div><div className="value">{all.length}<small>건</small></div></div>
        <div><div className="label">7일 내 입찰</div><div className="value">{week}<small>건</small></div></div>
        <div className="dist">
          <div className="label">판정 분포 <span>· {client ? `${client.name} 기준` : '고객 미선택 (자금 단계 생략)'}</span></div>
          <div className="dist-bar" role="img" aria-label={dist.map((x) => `${x.label} ${x.n}건`).join(', ')}>
            {dist.filter((x) => x.n).map((x) => <span key={x.v} className={`b-${x.v}`} style={{ flexGrow: x.n }} />)}
          </div>
          <div className="dist-legend">
            {dist.map((x) => <span key={x.v} className={`st st-${x.v}`}>{x.label} <b className="num">{x.n}</b></span>)}
          </div>
        </div>
      </div>,
    );
  }

  const cards: ReactNode[] = [];

  if (isOn('dash.week')) {
    const rows = all.filter((a) => within(a.p.saleDate, 14)).sort((x, y) => x.p.saleDate.localeCompare(y.p.saleDate));
    cards.push(
      <div key="week" className="card"><h2>입찰 일정 <span className="sub">14일 이내</span></h2>
        {rows.length ? (
          <ul className="list-plain">{rows.map((a) => (
            <li key={a.p.id}>
              <span className="num strong" style={{ width: 92 }}>{dateLabel(a.p.saleDate)}</span>
              <span style={{ width: 40 }}><DDay date={a.p.saleDate} today={d.today} /></span>
              <Link className="grow ellipsis" href={open(a.p.id)}>{a.p.complex} <span className="muted small">{a.p.gu}</span></Link>
              <VerdictBadge v={a.verdict} />
            </li>
          ))}</ul>
        ) : <div className="empty">예정된 입찰이 없습니다</div>}
      </div>,
    );
  }

  if (isOn('dash.top')) {
    const top = all.filter((a) => a.score).sort((x, y) => y.score!.total - x.score!.total).slice(0, 5);
    cards.push(
      <div key="top" className="card"><h2>점수 TOP 5 <span className="sub">통과·주의 물건</span></h2>
        {top.length ? (
          <ul className="list-plain">{top.map((a, i) => (
            <li key={a.p.id} className="score-row">
              <span className="strong num" style={{ width: 18, alignSelf: 'flex-start' }}>{i + 1}</span>
              <div className="grow">
                <Link href={open(a.p.id)} className="ellipsis" style={{ display: 'block' }}>{a.p.complex}</Link>
                <span className="small muted">안정안 {won(a.est.ok ? a.est.plans[0].bid : null)} · 시세 대비 {pct(a.discount)} 할인</span>
                <ScoreMeter s={a.score!} />
              </div>
              <span className="num strong" style={{ width: 32, textAlign: 'right', fontSize: 18, alignSelf: 'flex-start' }}>{a.score!.total}</span>
            </li>
          ))}</ul>
        ) : <div className="empty">통과한 물건이 없습니다</div>}
        {top.length > 0 && <ScoreLegend />}
      </div>,
    );
  }

  if (isOn('dash.clients')) {
    const cl = d.clients.map((c) => {
      const res = d.sample.properties.map((p) => analyze(p, c, d.cfg, d.sample.comps));
      const ok = res.filter((a) => a.verdict === 'pass' || a.verdict === 'caution').length;
      return { c, ok };
    });
    cards.push(
      <div key="clients" className="card"><h2>고객별 매칭 <span className="sub">자금 게이트 통과 물건 수</span></h2>
        <ul className="list-plain">{cl.map(({ c, ok }) => (
          <li key={c.id}>
            <div className="grow">
              <Link href={`/clients?id=${encodeURIComponent(c.id)}`}>{c.name}</Link>
              <div className="small muted">{HOUSE_STATUS[c.houseStatus]} · 가용현금 {won(c.cash)}</div>
            </div>
            <span className="num strong">{ok}건</span>
          </li>
        ))}</ul>
      </div>,
    );
  }

  if (isOn('dash.fav')) {
    const favs = all.filter((a) => d.favs.includes(a.p.id));
    cards.push(
      <div key="fav" className="card"><h2>관심물건 <span className="sub">{favs.length}건</span></h2>
        {favs.length ? (
          <ul className="list-plain">{favs.map((a) => (
            <li key={a.p.id}>
              <VerdictBadge v={a.verdict} /><Link className="grow ellipsis" href={open(a.p.id)}>{a.p.complex}</Link>
              <span className="small"><DDay date={a.p.saleDate} today={d.today} /></span>
            </li>
          ))}</ul>
        ) : <div className="empty">목록에서 ★를 눌러 관심물건을 추가하세요</div>}
      </div>,
    );
  }

  if (isOn('dash.drop')) {
    const drops = all.filter((a) => a.p.stage >= 2 && a.verdict !== 'exclude').sort((x, y) => y.p.stage - x.p.stage);
    cards.push(
      <div key="drop" className="card"><h2>유찰로 가격 매력 <span className="sub">2회 이상 유찰 · 배제 제외</span></h2>
        {drops.length ? (
          <ul className="list-plain">{drops.map((a) => (
            <li key={a.p.id}>
              <span className="small warn-text" style={{ width: 48 }}>{a.p.status}</span>
              <Link className="grow ellipsis" href={open(a.p.id)}>{a.p.complex}</Link>
              <span className="small num">최저가 {won(a.p.minPrice)} <span className="muted">({Math.round(a.p.minPrice / a.p.appraisal * 100)}%)</span></span>
            </li>
          ))}</ul>
        ) : <div className="empty">해당 물건이 없습니다</div>}
      </div>,
    );
  }

  if (cards.length) parts.push(<div key="cards" className="grid grid-2">{cards}</div>);
  if (!parts.length) parts.push(<div key="none" className="empty">켜진 위젯이 없습니다. <Link href="/settings">설정</Link>에서 위젯을 켜세요.</div>);
  parts.push(<p key="foot" className="small muted">샘플 데이터입니다. 단지명·주소·사건번호는 모두 가상입니다.</p>);

  return <div className="stack">{parts}</div>;
}
