'use client';
/* =========================================================
   Clients — 고객 관리 · 예산 매칭
   고객은 DB에 저장한다. 연락처는 서버에서 암호화한다. 판정(매칭)은 서버가 계산해 보낸 결과를 쓴다.
   ========================================================= */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { CATEGORIES, HOUSE_STATUS } from '@/lib/config';
import { VERDICT } from '@/lib/engine/screen';
import { won } from '@/lib/format';
import { actions, useActiveClient, useApp, useClientAnalyses } from '@/lib/state/AppStateProvider';
import type { Cat, Client, HouseStatus } from '@/lib/types';
import { Chip, CommitInput, Select, VerdictBadge } from '../ui';

const href = (id: string) => `/clients?id=${encodeURIComponent(id)}`;

export default function Clients() {
  const router = useRouter();
  const params = useSearchParams();
  const d = useApp();
  const active = useActiveClient();
  const list = d.clients;
  const selId = params.get('id') || (active || list[0] || { id: undefined }).id;
  const c = list.find((x) => x.id === selId) || null;

  // 다른 고객으로 옮기면 맨 위로
  useEffect(() => { window.scrollTo(0, 0); }, [selId]);

  const [adding, setAdding] = useState(false);
  const addClient = async () => {
    setAdding(true);
    const id = await actions.createClient();
    setAdding(false);
    if (id) router.push(href(id));
  };

  return (
    <div className="grid grid-side">
      <div className="card"><h2>고객 <span className="sub">{list.length}명</span></h2>
        <ul className="list-plain">{list.map((x) => (
          <li key={x.id}>
            <Link className="grow" href={href(x.id)} style={x.id === selId ? { fontWeight: 700 } : undefined}>{x.name}</Link>
            <span className="small muted">{HOUSE_STATUS[x.houseStatus]}</span>
          </li>
        ))}</ul>
        <button className="btn btn-outline btn-sm" style={{ marginTop: 12 }} onClick={addClient} disabled={adding}>+ 고객 추가</button>
      </div>
      {c ? <ClientDetail key={c.id} c={c} /> : <div className="card empty">고객을 선택하세요</div>}
    </div>
  );
}

function ClientDetail({ c }: { c: Client }) {
  const router = useRouter();
  const save = (patch: Partial<Client>) => actions.updateClient(c.id, patch);

  const got = useClientAnalyses(c);
  const res = got ?? [];
  const matched = res.filter((a) => a.verdict === 'pass' || a.verdict === 'caution')
    .sort((x, y) => (y.score ? y.score.total : 0) - (x.score ? x.score.total : 0));
  const fundOnly = res.filter((a) => a.gates[2].verdict !== 'exclude' && a.verdict !== 'pass' && a.verdict !== 'caution');

  const toggleArr = <K extends 'prefSido' | 'prefCats'>(key: K, val: string) => {
    const arr = [...c[key]] as string[];
    const i = arr.indexOf(val);
    if (i >= 0) arr.splice(i, 1); else arr.push(val);
    save({ [key]: arr } as Partial<Client>);
  };

  const remove = () => {
    if (!confirm(`${c.name} 고객을 삭제할까요? 연락처를 포함한 고객 정보가 지워지며 되돌릴 수 없습니다.`)) return;
    void actions.deleteClient(c.id);
    router.push('/clients');
  };

  return (
    <div className="stack">
      <div className="card"><h2>고객 정보 <span className="sub">입력 즉시 저장 · 판정에 반영</span></h2>
        <div className="filters">
          <div className="field">
            <label htmlFor="c-name">이름</label>
            <CommitInput type="text" id="c-name" value={c.name} onCommit={(v) => save({ name: v })} />
          </div>
          <div className="field">
            <label htmlFor="c-houseStatus">주택 보유 구분</label>
            <Select
              id="c-houseStatus" value={c.houseStatus} onChange={(v) => save({ houseStatus: v as HouseStatus })}
              options={Object.entries(HOUSE_STATUS).map(([k, v]) => ({ value: k, label: v }))}
            />
          </div>
          <div className="field">
            <label htmlFor="c-phone">전화번호</label>
            <CommitInput type="text" id="c-phone" inputMode="tel" autoComplete="off" value={c.phone || ''} onCommit={(v) => save({ phone: v })} />
          </div>
          <div className="field">
            <label htmlFor="c-email">이메일</label>
            <CommitInput type="text" id="c-email" inputMode="email" autoComplete="off" value={c.email || ''} onCommit={(v) => save({ email: v })} />
          </div>
          <NumField c={c} k="income" label="본인 연소득" />
          <NumField c={c} k="coupleIncome" label="부부합산 연소득" />
          <NumField c={c} k="cash" label="가용 현금" step={10000000} />
          <NumField c={c} k="annualDebtPay" label="기존 대출 연 상환액" />
          <NumField c={c} k="nonHousingLoan" label="비주택 대출 예상액(수동)" step={10000000} />
        </div>
        <div className="row" style={{ gap: 24, marginTop: 12, alignItems: 'flex-start' }}>
          <div className="field"><span className="label">선호 지역</span>
            <div className="chips">{['서울', '경기', '인천'].map((s) => (
              <Chip key={s} on={c.prefSido.includes(s)} onClick={() => toggleArr('prefSido', s)}>{s}</Chip>
            ))}</div>
          </div>
          <div className="field"><span className="label">선호 용도</span>
            <div className="chips">{CATEGORIES.map((t) => (
              <Chip key={t.id} on={c.prefCats.includes(t.id as Cat)} onClick={() => toggleArr('prefCats', t.id)}>{t.label}</Chip>
            ))}</div>
          </div>
          <label className="check" style={{ marginTop: 18 }}>
            <input type="checkbox" checked={c.residence} onChange={(e) => save({ residence: e.target.checked })} /> 실거주 (6개월 내 전입 가능)
          </label>
        </div>
        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="c-note">메모</label>
          <CommitInput type="text" id="c-note" value={c.note || ''} onCommit={(v) => save({ note: v })} />
        </div>
        <label className="check" style={{ marginTop: 12 }}>
          <input type="checkbox" checked={!!c.consentAt} onChange={(e) => actions.updateClient(c.id, { consent: e.target.checked }, { consentAt: e.target.checked ? new Date().toISOString() : null })} />
          개인정보 수집·이용 동의를 받음{c.consentAt ? ` (${c.consentAt.slice(0, 10)} 기록)` : ''}
        </label>
        <p className="small muted" style={{ margin: '6px 0 0' }}>연락처는 암호화해 저장합니다. 주민등록번호, 신분증, 계좌번호는 적지 마세요.</p>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn btn-sm" onClick={() => { actions.setActiveClient(c.id); router.push('/list'); }}>이 고객으로 판정하기</button>
          <button className="btn btn-sm btn-ghost" onClick={remove}>삭제</button>
        </div>
        {!c.residence && (
          <div className="notice warn" style={{ marginTop: 10 }}>
            실거주 불가: 경락잔금대출은 6개월 내 전입 조건이라 사용할 수 없습니다. 대출 한도를 0으로 보고 판단하세요.
          </div>
        )}
      </div>

      <div className="card"><h2>매칭 물건 <span className="sub">3단 게이트 모두 통과(주의 포함) {got ? `${matched.length}건` : ''}</span></h2>
        {!got ? <div className="empty">판정 결과를 불러오는 중입니다…</div> : matched.length ? (
          <div className="table-wrap"><table className="data">
            <thead><tr><th>판정</th><th>물건</th><th className="r">안정안</th><th className="r">최대 입찰가</th><th className="r">점수</th></tr></thead>
            <tbody>{matched.map((a) => (
              <tr key={a.p.id} className="clickable" onClick={() => router.push(`/detail/${encodeURIComponent(a.p.id)}`)}>
                <td><VerdictBadge v={a.verdict} /></td>
                <td><b className="ink">{a.p.complex}</b> <span className="small muted">{a.p.gu} · {a.p.status}</span></td>
                <td className="r">{won(a.est.ok ? a.est.plans[0].bid : null)}</td>
                <td className="r strong">{won(a.maxBid)}</td>
                <td className="r">{a.score ? a.score.total : <span className="muted">없음</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <div className="empty">조건에 맞는 물건이 없습니다</div>}
        {fundOnly.length > 0 && (
          <>
            <h3>자금은 되지만 다른 게이트에서 걸린 물건 {fundOnly.length}건</h3>
            <div className="chips">{fundOnly.map((a) => (
              <Link key={a.p.id} className="chip" href={`/detail/${encodeURIComponent(a.p.id)}`}>{a.p.complex} · {VERDICT[a.verdict].label}</Link>
            ))}</div>
          </>
        )}
      </div>
    </div>
  );
}

type NumKey = 'income' | 'coupleIncome' | 'cash' | 'annualDebtPay' | 'nonHousingLoan';

/** 숫자 입력 + 억·만 단위 미리보기 (입력 중 실시간, 입력을 끝내면 저장) */
function NumField({ c, k, label, step = 1000000 }: { c: Client; k: NumKey; label: string; step?: number }) {
  const [preview, setPreview] = useState<number | null>(null);
  const [prevVal, setPrevVal] = useState(c[k]);
  if (prevVal !== c[k]) { setPrevVal(c[k]); setPreview(null); }
  return (
    <div className="field">
      <label htmlFor={`c-${k}`}>{label} <span className="muted">{won(preview ?? c[k])}</span></label>
      <CommitInput
        type="number" id={`c-${k}`} step={step}
        value={c[k]}
        onDraft={(raw) => setPreview(+raw || 0)}
        onCommit={(raw) => { setPreview(null); actions.updateClient(c.id, { [k]: +raw || 0 }); }}
      />
    </div>
  );
}
