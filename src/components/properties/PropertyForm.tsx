'use client';
/* =========================================================
   PropertyForm — 물건 직접 등록·수정
   검증과 저장은 서버가 한다. 여기서는 입력값을 모아 보내기만 한다.
   모르는 값은 비워 둔다 (비워 두면 '확인필요'로 판정한다. 추측으로 채우면 판정이 틀린다).
   ========================================================= */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { CATEGORIES } from '@/lib/config';
import { won } from '@/lib/format';
import { useApp } from '@/lib/state/AppStateProvider';
import { createPropertyAction, deletePropertyAction, updatePropertyAction } from '@/server/actions/workspace';
import type { PropertyInput } from '@/server/services/properties';
import { useKakao } from '../map/useKakao';
import { Chip, Select } from '../ui';

type Tenant = PropertyInput['tenants'][number];

/** 입력 중에는 숫자 칸도 글자로 들고 있다가, 저장할 때 숫자로 바꾼다 */
type NumKey = 'itemNo' | 'areaM2' | 'floor' | 'lat' | 'lng' | 'appraisal' | 'minPrice' | 'stage' | 'dropRate'
  | 'marketManual' | 'households' | 'unpaidFee' | 'seniorClaims';
type Form = Omit<PropertyInput, NumKey | 'tenants' | 'claimDeadline' | 'eviction'> & Record<NumKey, string> & {
  tenants: (Omit<Tenant, 'deposit' | 'moveIn' | 'fixedDate'> & { deposit: string; moveIn: string; fixedDate: string })[];
  claimDeadline: string;
  eviction: string;
};

const s = (v: number | null | undefined): string => (v == null ? '' : String(v));
const n = (v: string): number | null => (v.trim() === '' ? null : Number(v));
const d = (v: string): string | null => (v ? v : null);

const EMPTY: Form = {
  court: '', caseNo: '', itemNo: '1', cat: 'apt', kind: '아파트', sido: '서울', gu: '', dong: '', jibun: '', complex: '', address: '',
  areaM2: '', floor: '', lat: '', lng: '', appraisal: '', minPrice: '', stage: '0', dropRate: '0.8', saleDate: '', status: 'active',
  rights: [], malso: '', resale: false, marketManual: '', households: '', unpaidFee: '', eviction: '',
  specStatus: 'unchecked', specComment: '', tenants: [], claimDeadline: '', seniorClaims: '',
};

function toForm(v: PropertyInput): Form {
  return {
    ...v,
    itemNo: s(v.itemNo), areaM2: s(v.areaM2), floor: s(v.floor), lat: s(v.lat), lng: s(v.lng),
    appraisal: s(v.appraisal), minPrice: s(v.minPrice), stage: s(v.stage), dropRate: s(v.dropRate),
    marketManual: s(v.marketManual), households: s(v.households), unpaidFee: s(v.unpaidFee), seniorClaims: s(v.seniorClaims),
    eviction: v.eviction || '', claimDeadline: v.claimDeadline || '',
    tenants: v.tenants.map((t) => ({ ...t, deposit: s(t.deposit), moveIn: t.moveIn || '', fixedDate: t.fixedDate || '' })),
  };
}

function toInput(f: Form): Record<string, unknown> {
  return {
    ...f,
    itemNo: n(f.itemNo) ?? 1, areaM2: n(f.areaM2), floor: n(f.floor), lat: n(f.lat), lng: n(f.lng),
    appraisal: n(f.appraisal) ?? 0, minPrice: n(f.minPrice) ?? 0, stage: n(f.stage) ?? 0, dropRate: n(f.dropRate) ?? 0.8,
    marketManual: n(f.marketManual), households: n(f.households), unpaidFee: n(f.unpaidFee), seniorClaims: n(f.seniorClaims),
    eviction: f.eviction || null, claimDeadline: d(f.claimDeadline),
    tenants: f.tenants.map((t) => ({ ...t, deposit: n(t.deposit), moveIn: d(t.moveIn), fixedDate: t.noFixedDate ? null : d(t.fixedDate) })),
  };
}

const TENANT_RIGHT = '대항력임차인';

export default function PropertyForm({ id, initial, reviewVersion = 0 }: { id?: string; initial?: PropertyInput; reviewVersion?: number }) {
  const router = useRouter();
  const { cfg } = useApp();
  const { status: mapStatus, kakao } = useKakao();
  const [f, setF] = useState<Form>(() => (initial ? toForm(initial) : EMPTY));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [geoMsg, setGeoMsg] = useState('');
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const text = (k: keyof Form, label: string, opts: { wide?: boolean; placeholder?: string; required?: boolean } = {}) => (
    <div className={`field${opts.wide ? ' wide' : ''}`}>
      <label htmlFor={`pf-${k}`}>{label}{opts.required ? ' *' : ''}</label>
      <input id={`pf-${k}`} type="text" value={f[k] as string} placeholder={opts.placeholder} onChange={(e) => set(k, e.target.value as never)} />
    </div>
  );
  const num = (k: NumKey, label: string, opts: { money?: boolean; step?: string; required?: boolean; hint?: string } = {}) => (
    <div className="field">
      <label htmlFor={`pf-${k}`}>
        {label}{opts.required ? ' *' : ''}
        {opts.money && f[k] !== '' && <span className="muted"> {won(Number(f[k]))}</span>}
        {opts.hint && <span className="muted"> {opts.hint}</span>}
      </label>
      <input id={`pf-${k}`} type="number" inputMode="decimal" step={opts.step ?? (opts.money ? '1000000' : 'any')} value={f[k]} onChange={(e) => set(k, e.target.value)} />
    </div>
  );

  const toggleRight = (r: string) => set('rights', f.rights.includes(r) ? f.rights.filter((x) => x !== r) : [...f.rights, r]);
  const setTenant = (i: number, patch: Partial<Form['tenants'][number]>) =>
    set('tenants', f.tenants.map((t, j) => (j === i ? { ...t, ...patch } : t)));

  const findGeo = () => {
    if (mapStatus !== 'ready') { setGeoMsg('지도를 아직 쓸 수 없습니다. 위도·경도를 직접 적어도 됩니다.'); return; }
    if (!f.address.trim()) { setGeoMsg('주소를 먼저 적어 주세요.'); return; }
    setGeoMsg('찾는 중');
    new kakao.maps.services.Geocoder().addressSearch(f.address, (res: { x: string; y: string }[], st: string) => {
      if (st !== kakao.maps.services.Status.OK || !res.length) {
        setGeoMsg('주소로 위치를 찾지 못했습니다. 동·호수를 빼고 지번까지만 적어 다시 해 보세요.');
        return;
      }
      setF((p) => ({ ...p, lat: (+res[0].y).toFixed(6), lng: (+res[0].x).toFixed(6) }));
      setGeoMsg('위치를 찾았습니다.');
    });
  };

  const submit = async () => {
    setBusy(true); setError('');
    try {
      const input = toInput(f);
      let target = id;
      if (id) {
        const r = await updatePropertyAction(id, reviewVersion, input);
        if (!r.ok) { setError(r.error); setBusy(false); return; }
      } else {
        const r = await createPropertyAction(input);
        if (!r.ok) { setError(r.error); setBusy(false); return; }
        target = r.id;
      }
      router.push(`/detail/${encodeURIComponent(target!)}`);
    } catch {
      setError('서버에 연결하지 못했습니다. 다시 시도하세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !confirm('이 물건을 삭제할까요? 메모와 확인 기록도 함께 지워지며 되돌릴 수 없습니다.')) return;
    setBusy(true);
    const r = await deletePropertyAction(id);
    if (!r.ok) { setError(r.error); setBusy(false); return; }
    router.push('/list');
  };

  const card = (title: string, sub: string, body: ReactNode) => (
    <div className="card"><h2>{title} {sub && <span className="sub">{sub}</span>}</h2>{body}</div>
  );
  const hasTenant = f.rights.includes(TENANT_RIGHT);
  const rightsAll = [...new Set([...Object.keys(cfg.rights), ...f.rights])];

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {card('사건', '* 표시는 꼭 적는 칸', (
        <div className="filters">
          {text('court', '법원', { required: true, placeholder: '서울중앙지방법원' })}
          {text('caseNo', '사건번호', { required: true, placeholder: '2026타경12345' })}
          {num('itemNo', '물건번호', { step: '1' })}
          <div className="field">
            <label htmlFor="pf-cat">용도 *</label>
            <Select id="pf-cat" value={f.cat} onChange={(v) => set('cat', v as Form['cat'])} options={CATEGORIES.map((c) => ({ value: c.id, label: c.label }))} />
          </div>
          {text('kind', '종류', { required: true, placeholder: '아파트, 다세대, 근린상가' })}
          <div className="field">
            <label htmlFor="pf-status">진행 상태</label>
            <Select
              id="pf-status" value={f.status} onChange={(v) => set('status', v as Form['status'])}
              options={[{ value: 'active', label: '진행 중' }, { value: 'sold', label: '매각됨' }, { value: 'closed', label: '종결(취하·변경)' }, { value: 'unknown', label: '모름' }]}
            />
          </div>
        </div>
      ))}

      {card('위치', '진행 중이 아닌 물건은 목록에 나오지 않습니다', (
        <>
          <div className="filters">
            {text('sido', '시도', { required: true, placeholder: '서울' })}
            {text('gu', '시군구', { required: true, placeholder: '강남구' })}
            {text('dong', '법정동', { placeholder: '대치동' })}
            {text('jibun', '지번', { placeholder: '316' })}
            {text('complex', '단지명', { placeholder: '실거래와 이름이 같아야 연결됩니다' })}
            {num('areaM2', '전용면적(㎡)')}
            {num('floor', '층', { step: '1' })}
            {text('address', '주소', { wide: true, required: true })}
            {num('lat', '위도')}
            {num('lng', '경도')}
          </div>
          <div className="form-actions" style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-sm btn-outline" onClick={findGeo}>주소로 위치 찾기</button>
            <span className="small muted" role="status">{geoMsg || '위도·경도가 있어야 지도에 표시됩니다.'}</span>
          </div>
        </>
      ))}

      {card('금액·일정', '금액은 원 단위', (
        <div className="filters">
          {num('appraisal', '감정가', { money: true, required: true })}
          {num('minPrice', '최저가', { money: true, required: true })}
          {num('stage', '유찰 횟수', { step: '1', hint: '신건은 0' })}
          {num('dropRate', '회차별 저감 후 비율', { step: '0.01', hint: '20% 저감이면 0.8' })}
          <div className="field">
            <label htmlFor="pf-saleDate">매각기일 *</label>
            <input id="pf-saleDate" type="date" value={f.saleDate} onChange={(e) => set('saleDate', e.target.value)} />
          </div>
        </div>
      ))}

      {card('권리', '매각물건명세서 기준', (
        <>
          <div className="field"><span className="label">특수권리 (해당하는 것을 모두 고름)</span>
            <div className="chips">{rightsAll.map((r) => <Chip key={r} on={f.rights.includes(r)} onClick={() => toggleRight(r)} onClass={cfg.rights[r] === 'exclude' ? 'on-bad' : 'on'}>{r}</Chip>)}</div>
          </div>
          <div className="filters" style={{ marginTop: 12 }}>
            {text('malso', '말소기준권리', { placeholder: '근저당 2020.03.02' })}
            <div className="field">
              <label htmlFor="pf-spec">매각물건명세서</label>
              <Select
                id="pf-spec" value={f.specStatus} onChange={(v) => set('specStatus', v as Form['specStatus'])}
                options={[{ value: 'unchecked', label: '아직 안 봄' }, { value: 'not_open', label: '공개 전' }, { value: 'clean', label: '확인함: 문제 없음' }, { value: 'issue', label: '확인함: 확인할 사항 있음' }]}
              />
            </div>
            {text('specComment', '명세서 확인 내용', { wide: true })}
          </div>
          <label className="check" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={f.resale} onChange={(e) => set('resale', e.target.checked)} /> 재매각 (이전 낙찰자가 잔금을 내지 않음)
          </label>
          <p className="small muted" style={{ margin: '8px 0 0' }}>명세서를 &quot;확인함&quot;으로 바꾸기 전에는 이 물건이 통과로 나오지 않습니다.</p>
        </>
      ))}

      {hasTenant && card('대항력 있는 임차인', '보증금을 전액 배당받으면 통과, 떠안는 금액이 있으면 배제', (
        <>
          <div className="filters">
            <div className="field">
              <label htmlFor="pf-claimDeadline">배당요구종기</label>
              <input id="pf-claimDeadline" type="date" value={f.claimDeadline} onChange={(e) => set('claimDeadline', e.target.value)} />
            </div>
            {num('seniorClaims', '임차인보다 먼저 배당되는 금액', { money: true })}
          </div>
          <p className="small muted" style={{ margin: '8px 0 12px' }}>
            먼저 배당되는 금액: 경매 집행비용, 앞선 근저당, 다른 임차인의 최우선변제금, 밀린 세금·임금을 더한 값입니다. 없으면 0, 모르면 비워 둡니다.
            하나라도 비어 있으면 통과시키지 않고 확인필요로 둡니다.
          </p>
          {f.tenants.map((t, i) => (
            <div key={i} className="filters" style={{ marginBottom: 12 }}>
              <div className="field"><label htmlFor={`pf-t-name-${i}`}>임차인 {i + 1}</label>
                <input id={`pf-t-name-${i}`} type="text" value={t.name} placeholder="이름은 적지 않아도 됩니다" onChange={(e) => setTenant(i, { name: e.target.value })} /></div>
              <div className="field"><label htmlFor={`pf-t-in-${i}`}>전입일</label>
                <input id={`pf-t-in-${i}`} type="date" value={t.moveIn} onChange={(e) => setTenant(i, { moveIn: e.target.value })} /></div>
              <div className="field"><label htmlFor={`pf-t-fix-${i}`}>확정일자</label>
                <input id={`pf-t-fix-${i}`} type="date" value={t.fixedDate} disabled={t.noFixedDate} onChange={(e) => setTenant(i, { fixedDate: e.target.value })} /></div>
              <div className="field"><label htmlFor={`pf-t-dep-${i}`}>보증금{t.deposit !== '' && <span className="muted"> {won(Number(t.deposit))}</span>}</label>
                <input id={`pf-t-dep-${i}`} type="number" step="1000000" value={t.deposit} onChange={(e) => setTenant(i, { deposit: e.target.value })} /></div>
              <div className="field"><label htmlFor={`pf-t-claim-${i}`}>배당요구</label>
                <Select
                  id={`pf-t-claim-${i}`} value={t.claimed == null ? '' : t.claimed ? 'y' : 'n'}
                  onChange={(v) => setTenant(i, { claimed: v === '' ? null : v === 'y' })}
                  options={[{ value: '', label: '모름' }, { value: 'y', label: '종기 안에 했음' }, { value: 'n', label: '안 했음 (또는 철회)' }]}
                /></div>
              <div className="form-actions">
                <label className="check"><input type="checkbox" checked={t.noFixedDate} onChange={(e) => setTenant(i, { noFixedDate: e.target.checked })} /> 확정일자 없음</label>
                <button type="button" className="btn btn-sm btn-ghost" onClick={() => set('tenants', f.tenants.filter((_x, j) => j !== i))}>삭제</button>
              </div>
            </div>
          ))}
          <button
            type="button" className="btn btn-sm btn-outline"
            onClick={() => set('tenants', [...f.tenants, { name: '', moveIn: '', fixedDate: '', noFixedDate: false, deposit: '', claimed: null }])}
          >임차인 추가</button>
        </>
      ))}

      {card('직접 확인한 값', '모르면 비워 둡니다', (
        <div className="filters">
          {num('marketManual', '시세 (직접 입력)', { money: true })}
          {num('households', '동일평형 세대수', { step: '1' })}
          {num('unpaidFee', '미납 관리비', { money: true, step: '100000' })}
          <div className="field">
            <label htmlFor="pf-eviction">명도 난이도</label>
            <Select
              id="pf-eviction" value={f.eviction} onChange={(v) => set('eviction', v)}
              options={[{ value: '', label: '미입력' }, { value: '쉬움', label: '쉬움' }, { value: '보통', label: '보통' }, { value: '어려움', label: '어려움' }]}
            />
          </div>
        </div>
      ))}

      <div className="card">
        {error && <div className="notice warn" role="alert" style={{ marginBottom: 10 }}>{error}</div>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>{busy ? '저장 중' : '저장'}</button>
          <Link className="btn btn-outline" href={id ? `/detail/${encodeURIComponent(id)}` : '/list'}>취소</Link>
          <span style={{ flex: 1 }} />
          {id && <button type="button" className="btn btn-ghost" disabled={busy} onClick={remove}>삭제</button>}
        </div>
        <p className="small muted" style={{ margin: '10px 0 0' }}>시세는 실거래 자료가 연결되면 그 값을 먼저 쓰고, 없을 때만 직접 입력한 시세를 씁니다.</p>
      </div>
    </form>
  );
}
