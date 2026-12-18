'use client';
/* =========================================================
   PropertyList — 물건 검색·목록 (용도 탭 · 필터 · 정렬 가능한 표)
   필터·정렬 상태는 앱 상태에 두어 다른 화면에 다녀와도 유지된다 (새로고침하면 초기화).
   ========================================================= */
import { ChevronDown, ChevronUp, Map as MapIcon, Star, Table2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { CATEGORIES } from '@/lib/config';
import { VERDICT } from '@/lib/engine/screen';
import { dateLabel, pct, pyeong, won } from '@/lib/format';
import { actions, useActiveClient, useAnalyses, useApp, useModule } from '@/lib/state/AppStateProvider';
import { LIST_FILTER_RESET, type ListState } from '@/lib/state/app-store';
import type { Analysis, Verdict } from '@/lib/types';
import ListMap from '../map/ListMap';
import { Chip, CommitInput, DDay, RightTags, Select, StarButton, VerdictBadge } from '../ui';

interface Col {
  id: string;
  label: ReactNode;
  r?: boolean;
  cls?: string;
  sort?: (a: Analysis) => string | number;
  cell: (a: Analysis) => ReactNode;
}

/** 표에 한 번에 그리는 행 수. 수백 행을 한꺼번에 그리면 화면이 몇 초씩 멈춘다 */
const PAGE_ROWS = 100;

export default function PropertyList() {
  const router = useRouter();
  const [rows, setRows] = useState(PAGE_ROWS);
  const d = useApp();
  const isOn = useModule();
  const client = useActiveClient();
  const all = useAnalyses();
  const S = d.list;
  const cfg = d.cfg;
  const set = (patch: Partial<ListState>) => actions.setList(patch);
  const showMap = S.view === 'map' && isOn('map.list');

  const rightsAll = [...new Set(d.sample.properties.flatMap((p) => p.rights))];
  const sidos = [...new Set(d.sample.properties.map((p) => p.sido))];

  // 필터 적용
  const filtered = all.filter((a) => {
    const p = a.p;
    if (S.cat !== 'all' && p.cat !== S.cat) return false;
    if (S.sido && p.sido !== S.sido) return false;
    if (S.minA && p.appraisal < Number(S.minA) * 1e8) return false;
    if (S.maxA && p.appraisal > Number(S.maxA) * 1e8) return false;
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
  const COLS = ([
    { id: 'col.fav', label: <Star className="icon" size="1em" aria-label="관심" />, cell: (a) => <StarButton id={a.p.id} /> },
    { id: 'col.verdict', label: '판정', sort: (a) => VERDICT[a.verdict].rank, cell: (a) => <VerdictBadge v={a.verdict} /> },
    { id: 'col.case', label: '사건번호', sort: (a) => a.p.id, cell: (a) => <><span className="num">{a.p.caseNo}</span><div className="small muted">{a.p.status}</div></> },
    { id: 'col.addr', label: '단지·주소', cls: 'addr', cell: (a) => <><b className="ink">{a.p.complex}</b><div className="sub">{a.p.kind} · {a.p.gu} {a.p.dong}</div></> },
    { id: 'col.area', label: '전용(평)', r: true, sort: (a) => a.p.areaM2, cell: (a) => <>{pyeong(a.p.areaM2)}<div className="small muted">{a.p.areaM2}㎡</div></> },
    { id: 'col.appraisal', label: '감정가', r: true, sort: (a) => a.p.appraisal, cell: (a) => won(a.p.appraisal) },
    { id: 'col.min', label: '최저가', r: true, sort: (a) => a.p.minPrice, cell: (a) => <>{won(a.p.minPrice)}<div className="small muted">{Math.round(a.p.minPrice / a.p.appraisal * 100)}%</div></> },
    { id: 'col.market', label: '시세', r: true, sort: (a) => a.mkt.value || 0, cell: (a) => a.mkt.value ? <>{won(a.mkt.value)}<div className="small muted">{a.mkt.source}</div></> : <span className="muted">검증불가</span> },
    { id: 'col.am', label: '감정가÷시세', r: true, sort: (a) => a.am || 9, cell: (a) => a.am ? <span className={a.am > cfg.price.maxAppraisalToMarket ? 'up strong' : ''}>{pct(a.am)}</span> : <span className="muted">없음</span> },
    { id: 'col.est', label: '예상낙찰(안정)', r: true, sort: (a) => (a.est.ok ? a.est.plans[0].bid : 0), cell: (a) => a.est.ok ? <b>{won(a.est.plans[0].bid)}</b> : <span className="muted">산정불가</span> },
    { id: 'col.discount', label: '시세대비', r: true, sort: (a) => a.discount == null ? -9 : a.discount, cell: (a) => a.discount == null ? <span className="muted">없음</span> : a.discount < 0 ? <span className="up">+{pct(-a.discount)}</span> : <span>−{pct(a.discount)}</span> },
    { id: 'col.maxbid', label: '고객 최대입찰', r: true, sort: (a) => a.maxBid || 0, cell: (a) => client ? (a.maxBid ? won(a.maxBid) : <span className="up">불가</span>) : <span className="muted small">고객 미선택</span> },
    { id: 'col.dday', label: '매각기일', sort: (a) => a.p.saleDate, cell: (a) => <>{dateLabel(a.p.saleDate)}<div className="small"><DDay date={a.p.saleDate} today={d.today} /></div></> },
    { id: 'col.score', label: '점수', r: true, sort: (a) => (a.score ? a.score.total : -1), cell: (a) => a.score ? <b>{a.score.total}</b> : <span className="muted">없음</span> },
    { id: 'col.rights', label: '특수권리', cell: (a) => a.p.rights.length ? <RightTags p={a.p} cfg={cfg} /> : <span className="muted small">없음</span> },
  ] as Col[]).filter((c) => isOn(c.id));

  const sortCol = COLS.find((c) => c.id === 'col.' + S.sort) || COLS.find((c) => c.sort);
  if (sortCol && sortCol.sort) {
    const f = sortCol.sort;
    filtered.sort((x, y) => { const a = f(x), b = f(y); return (a > b ? 1 : a < b ? -1 : 0) * S.dir; });
  }

  const catCount = (id: string) => all.filter((a) => id === 'all' || a.p.cat === id).length;
  const tabs = [...CATEGORIES, { id: 'all', label: '전체' }];
  const toggle = <K extends 'verdicts' | 'excludeRights'>(key: K, val: string) => {
    const arr = [...S[key]] as string[];
    const i = arr.indexOf(val);
    if (i >= 0) arr.splice(i, 1); else arr.push(val);
    set({ [key]: arr } as Partial<ListState>);
  };
  const onSort = (key: string) => {
    if (S.sort === key) set({ dir: S.dir === 1 ? -1 : 1 });
    else set({ sort: key, dir: 1 });
  };

  return (
    <>
      <div className="form-actions" style={{ marginBottom: 12 }}>
        <Link className="btn btn-sm" href="/properties/new">물건 등록</Link>
        <Link className="btn btn-sm btn-outline" href="/imports">파일로 올리기</Link>
        {all.length === 0 && <span className="small muted">등록된 물건이 없습니다. 직접 등록하거나 CSV 파일로 올리세요.</span>}
      </div>
      <div className="tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={S.cat === t.id} className={S.cat === t.id ? 'active' : ''} onClick={() => set({ cat: t.id })}>
            {t.label}<span className="count">{catCount(t.id)}</span>
          </button>
        ))}
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filters">
          <div className="field">
            <label htmlFor="f-sido">지역</label>
            <Select
              id="f-sido" value={S.sido} onChange={(v) => set({ sido: v })}
              options={[{ value: '', label: '전체' }, ...sidos.map((s) => ({ value: s, label: s }))]}
            />
          </div>
          <div className="field">
            <span className="label">감정가 (억)</span>
            <div className="range">
              <CommitInput type="number" id="f-minA" min="0" step="0.5" placeholder="최소" aria-label="감정가 최소" value={S.minA} onCommit={(v) => set({ minA: v })} />
              <span>~</span>
              <CommitInput type="number" id="f-maxA" min="0" step="0.5" placeholder="최대" aria-label="감정가 최대" value={S.maxA} onCommit={(v) => set({ maxA: v })} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="f-stage">유찰 횟수</label>
            <Select
              id="f-stage" value={S.minStage} onChange={(v) => set({ minStage: v })}
              options={[{ value: '', label: '전체' }, ...[0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 0 ? '신건 포함 전체' : n + '회 이상' }))]}
            />
          </div>
          <div className="field">
            <span className="label">매각기일</span>
            <div className="range">
              <CommitInput type="date" id="f-from" aria-label="시작일" value={S.from} onCommit={(v) => set({ from: v })} />
              <span>~</span>
              <CommitInput type="date" id="f-to" aria-label="종료일" value={S.to} onCommit={(v) => set({ to: v })} />
            </div>
          </div>
        </div>
        <hr className="hr" />
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
          <div className="field">
            <span className="label">판정</span>
            <div className="chips">
              {(['pass', 'caution', 'check', 'exclude'] as Verdict[]).map((v) => (
                <Chip key={v} on={S.verdicts.includes(v)} onClick={() => toggle('verdicts', v)}>{VERDICT[v].label}</Chip>
              ))}
            </div>
          </div>
          <div className="field">
            <span className="label">제외할 특수권리</span>
            <div className="chips">
              {rightsAll.map((r) => (
                <Chip key={r} on={S.excludeRights.includes(r)} onClass="on-bad" onClick={() => toggle('excludeRights', r)}>{r}</Chip>
              ))}
            </div>
          </div>
        </div>
        <hr className="hr" />
        <div className="row" style={{ gap: 18 }}>
          <label className="check">
            <input type="checkbox" checked={S.hideExcluded} onChange={(e) => set({ hideExcluded: e.target.checked })} /> 배제 물건 숨기기
          </label>
          <label className="check">
            <input type="checkbox" checked={S.budgetOnly} disabled={!client} onChange={(e) => set({ budgetOnly: e.target.checked })} /> 고객 예산 안의 물건만{' '}
            {client ? <span className="muted">({client.name})</span> : <span className="muted small">(상단에서 고객 선택)</span>}
          </label>
          <span className="spacer" style={{ flex: 1 }} />
          <button className="btn btn-outline btn-sm" onClick={() => set(LIST_FILTER_RESET)}>필터 초기화</button>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 8 }}>
        <span className="strong">{filtered.length}건</span>
        <span className="muted small">
          {showMap ? '· 지도에는 필터를 통과한 물건만 표시' : '· 행을 누르면 분석 화면으로 이동 · 컬럼은 설정에서 켜고 끌 수 있음'}
        </span>
        {isOn('map.list') && (
          <>
            <span className="spacer" style={{ flex: 1 }} />
            <div className="seg" role="group" aria-label="보기 방식">
              <button type="button" aria-pressed={!showMap} className={showMap ? '' : 'on'} onClick={() => set({ view: 'table' })}><Table2 className="icon" size="1em" aria-hidden="true" /> 표</button>
              <button type="button" aria-pressed={showMap} className={showMap ? 'on' : ''} onClick={() => set({ view: 'map' })}><MapIcon className="icon" size="1em" aria-hidden="true" /> 지도</button>
            </div>
          </>
        )}
      </div>
      {showMap ? <ListMap items={filtered} /> : (
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {COLS.map((c) => {
                const active = sortCol && c.id === sortCol.id;
                const key = c.id.slice(4);
                return (
                  <th
                    key={c.id}
                    className={`${c.r ? 'r' : ''} ${c.sort ? 'sortable' : ''}`}
                    aria-sort={active ? (S.dir > 0 ? 'ascending' : 'descending') : undefined}
                    onClick={c.sort ? () => onSort(key) : undefined}
                  >
                    {c.label}
                    {active && <span className="arrow">{S.dir > 0 ? <ChevronUp className="icon" size="1em" aria-hidden="true" /> : <ChevronDown className="icon" size="1em" aria-hidden="true" />}</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {filtered.length ? filtered.slice(0, rows).map((a) => (
              <tr
                key={a.p.id}
                className={`clickable ${a.verdict === 'exclude' ? 'excluded' : ''}`}
                onClick={() => router.push(`/detail/${encodeURIComponent(a.p.id)}`)}
              >
                {COLS.map((c) => <td key={c.id} className={`${c.r ? 'r' : ''} ${c.cls || ''}`}>{c.cell(a)}</td>)}
              </tr>
            )) : (
              <tr><td colSpan={COLS.length} className="empty">조건에 맞는 물건이 없습니다</td></tr>
            )}
          </tbody>
        </table>
        {filtered.length > rows && (
          <div className="list-more">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setRows(rows + PAGE_ROWS)}>
              {Math.min(PAGE_ROWS, filtered.length - rows)}건 더 보기 <span className="muted">({rows}/{filtered.length})</span>
            </button>
          </div>
        )}
      </div>
      )}
    </>
  );
}
