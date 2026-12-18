'use client';
/* =========================================================
   Imports — CSV 파일로 물건·실거래·낙찰사례 올리기
   파일을 고르면 먼저 검사만 하고, 오류가 없을 때만 저장할 수 있다.
   노션 「경매 물건 모니터링」 DB에서도 매각 예정 물건을 가져올 수 있다.
   노션 「고객」 DB에서 계약 고객도 가져올 수 있다.
   ========================================================= */
import { useRef, useState } from 'react';
import { importCsvAction, importNotionAction, importNotionClientsAction } from '@/server/actions/workspace';
import type { ImportReport } from '@/server/services/imports';
import type { NotionReport } from '@/server/services/notion';
import type { NotionClientReport } from '@/server/services/notionClients';
import { CATEGORIES, HOUSE_STATUS } from '@/lib/config';
import { dateLabel, won } from '@/lib/format';
import SyncTrades from '../market/SyncTrades';
import { Select } from '../ui';

const KINDS = [
  { value: 'properties', label: '경매 물건', file: '물건.csv', key: '법원 + 사건번호 + 물건번호', note: '이미 있는 물건은 감정가·최저가·매각기일 같은 수집값만 고칩니다. 직접 입력한 시세·명세서 확인·임차인·메모는 그대로 둡니다.' },
  { value: 'trades', label: '실거래가', file: '실거래.csv', key: '거래 내용 전체', note: '물건과 같은 법정동, 같은 지번(없으면 같은 단지명), 전용면적 1㎡ 이내인 거래가 그 물건의 시세가 됩니다. 금액은 "거래금액"(원)이나 "거래금액(만원)" 중 하나로 적습니다.' },
  { value: 'sales', label: '낙찰사례', file: '낙찰사례.csv', key: '법원 + 사건번호 + 물건번호 + 매각일', note: '같은 구, 같은 유찰 횟수의 사례가 3건 이상 있어야 예상 낙찰가가 나옵니다. "감정가÷시세"는 모르면 비워 둡니다.' },
];

/** 엑셀이 저장한 파일은 UTF-8이 아닐 수 있다 (한글 윈도우 기본값). 깨지면 EUC-KR로 다시 읽는다. */
async function readText(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('euc-kr').decode(buf);
  }
}

export default function Imports() {
  const [kind, setKind] = useState('properties');
  const [text, setText] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const k = KINDS.find((x) => x.value === kind)!;

  const reset = () => {
    setText(null); setFileName(''); setReport(null); setError('');
    if (input.current) input.current.value = '';
  };

  const call = async (body: string, save: boolean) => {
    setBusy(true); setError('');
    try {
      const r = await importCsvAction(kind, body, save);
      if (r.ok) setReport(r.report); else { setReport(null); setError(r.error); }
    } catch {
      setError('서버에 연결하지 못했습니다. 파일이 4MB를 넘으면 나눠서 올려 주세요.');
    }
    setBusy(false);
  };

  const pick = async (file: File | undefined) => {
    setReport(null); setError('');
    if (!file) { setText(null); setFileName(''); return; }
    const body = await readText(file);
    setText(body); setFileName(file.name);
    await call(body, false);
  };

  const canSave = !!text && !!report && !report.saved && report.errors.length === 0 && report.total > 0;

  return (
    <div className="stack">
      <NotionImport />
      <NotionClientImport />
      <div className="card"><h2>국토부 실거래 <span className="sub">아파트 매매 · 최근 12개월</span></h2>
        <p className="small muted" style={{ margin: '0 0 10px' }}>
          진행 중인 아파트 물건이 있는 지역의 실거래를 받아 시세로 연결합니다. 노션·파일로 물건을 저장하면 자동으로 받고, 여기서 직접 다시 받을 수도 있습니다.
          이미 받은 달은 건너뛰고 최근 3개월만 다시 받습니다.
        </p>
        <SyncTrades />
      </div>
      <div className="card"><h2>파일 올리기 <span className="sub">CSV</span></h2>
        <div className="filters">
          <div className="field">
            <label htmlFor="imp-kind">자료 종류</label>
            <Select id="imp-kind" value={kind} onChange={(v) => { setKind(v); reset(); }} options={KINDS.map((x) => ({ value: x.value, label: x.label }))} />
          </div>
          <div className="field wide">
            <label htmlFor="imp-file">파일</label>
            <input ref={input} id="imp-file" type="file" accept=".csv,text/csv" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
          </div>
        </div>
        <p className="small muted" style={{ margin: '12px 0 0' }}>
          {k.note} 같은 줄인지는 <b>{k.key}</b>로 가립니다. 같은 파일을 다시 올려도 중복되지 않습니다.
        </p>
        <p className="small" style={{ margin: '6px 0 0' }}>
          <a href={`/templates/${encodeURIComponent(k.file)}`} download>{k.label} 양식 내려받기</a>
          <span className="muted"> · 첫 줄(열 이름)은 그대로 두고 둘째 줄의 예시를 지운 뒤 채웁니다. 모르는 칸은 비워 둡니다.</span>
        </p>
      </div>

      {error && <div className="card"><div className="notice warn" role="alert">{error}</div></div>}

      {report && (
        <div className="card" aria-live="polite">
          <h2>{report.saved ? '저장 완료' : '검사 결과'} <span className="sub">{fileName}</span></h2>
          <dl className="kv">
            <dt>전체</dt><dd>{report.total.toLocaleString()}줄</dd>
            <dt>새로 추가</dt><dd>{report.created.toLocaleString()}건</dd>
            <dt>이미 있어 갱신</dt><dd>{report.updated.toLocaleString()}건</dd>
            {report.unchanged > 0 && <><dt>파일 안 중복</dt><dd>{report.unchanged.toLocaleString()}줄</dd></>}
            <dt>오류</dt><dd className={report.errors.length ? 'strong up' : ''}>{report.errors.length.toLocaleString()}줄</dd>
          </dl>
          {report.errors.length > 0 && (
            <>
              <div className="notice warn" style={{ marginTop: 10 }}>오류가 있어 아무것도 저장하지 않았습니다. 파일을 고친 뒤 다시 올려 주세요.</div>
              <div className="table-wrap" style={{ marginTop: 8 }}><table className="data">
                <thead><tr><th className="r">줄</th><th>내용</th></tr></thead>
                <tbody>{report.errors.slice(0, 100).map((e) => <tr key={e.line}><td className="r num">{e.line}</td><td>{e.message}</td></tr>)}</tbody>
              </table></div>
              {report.errors.length > 100 && <div className="small muted">처음 100줄만 보여 줍니다.</div>}
            </>
          )}
          {!report.saved && report.errors.length === 0 && report.total === 0 && <div className="notice warn" style={{ marginTop: 10 }}>자료가 한 줄도 없습니다.</div>}
          <div className="form-actions" style={{ marginTop: 12 }}>
            {canSave && <button className="btn" disabled={busy} onClick={() => call(text!, true)}>{busy ? '저장 중' : `${(report.created + report.updated).toLocaleString()}건 저장`}</button>}
            {(report.saved || report.errors.length > 0) && <button className="btn btn-outline" onClick={reset}>다른 파일 올리기</button>}
          </div>
        </div>
      )}
      {busy && !report && <div className="card"><div className="empty">파일을 검사하는 중</div></div>}
    </div>
  );
}

/** 노션에서 가져오기: 먼저 확인하고, 건수를 본 뒤 저장한다 */
function NotionImport() {
  const [report, setReport] = useState<NotionReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'save'>('');

  const call = async (save: boolean) => {
    setBusy(save ? 'save' : 'check'); setError('');
    try {
      const r = await importNotionAction(save);
      if (r.ok) setReport(r.report); else { setReport(null); setError(r.error); }
    } catch {
      setError('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy('');
  };
  const n = report ? report.created + report.updated : 0;

  return (
    <div className="card" aria-live="polite">
      <h2>노션에서 가져오기 <span className="sub">경매 물건 모니터링</span></h2>
      <p className="small muted" style={{ margin: 0 }}>
        매각기일이 내일 이후인 물건만 가져옵니다. 같은 물건은 마이옥션 물건 번호로 가려 수집값만 고치고, 직접 입력한 값은 그대로 둡니다.
        노션에는 법원이 없어 「법원 미확인」으로 들어가고, 노션의 시세는 실거래 검증 전 값이라 판정에 주의로 표시됩니다.
      </p>
      {error && <div className="notice warn" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      {report && (
        <>
          <dl className="kv" style={{ marginTop: 10 }}>
            <dt>노션 전체</dt><dd>{report.total.toLocaleString()}건</dd>
            <dt>매각 예정</dt><dd>{report.upcoming.toLocaleString()}건</dd>
            <dt>새로 추가</dt><dd>{report.created.toLocaleString()}건</dd>
            <dt>이미 있어 갱신</dt><dd>{report.updated.toLocaleString()}건</dd>
            <dt>건너뜀</dt><dd className={report.skipped.length ? 'strong up' : ''}>{report.skipped.length.toLocaleString()}건</dd>
          </dl>
          {report.saved && <div className="notice" style={{ marginTop: 10 }}>{n.toLocaleString()}건을 저장했습니다. 물건 검색에서 확인하세요.</div>}
          {!report.saved && report.sample.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 10 }}><table className="data">
              <caption className="small muted" style={{ textAlign: 'left', paddingBottom: 6 }}>저장될 물건 미리보기 · 매각기일이 가까운 {report.sample.length}건</caption>
              <thead><tr><th>사건번호</th><th>단지</th><th>시군구</th><th className="r">최저가</th><th className="r">매각기일</th></tr></thead>
              <tbody>{report.sample.map((x) => (
                <tr key={x.caseNo}><td className="num">{x.caseNo}</td><td>{x.complex || '—'}</td><td>{x.gu}</td><td className="r num">{won(x.minPrice)}</td><td className="r num">{dateLabel(x.saleDate)}</td></tr>
              ))}</tbody>
            </table></div>
          )}
          {report.skipped.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary className="small">건너뛴 {report.skipped.length.toLocaleString()}건 보기</summary>
              <div className="table-wrap" style={{ marginTop: 8 }}><table className="data">
                <thead><tr><th>사건번호</th><th>이유</th></tr></thead>
                <tbody>{report.skipped.slice(0, 100).map((e, i) => <tr key={i}><td className="num">{e.caseNo}</td><td>{e.message}</td></tr>)}</tbody>
              </table></div>
            </details>
          )}
        </>
      )}
      <div className="form-actions" style={{ marginTop: 12 }}>
        {!report?.saved && <button className={n > 0 ? 'btn btn-outline' : 'btn'} disabled={!!busy} onClick={() => call(false)}>{busy === 'check' ? '노션 읽는 중' : report ? '다시 확인' : '노션 확인'}</button>}
        {report && !report.saved && n > 0 && <button className="btn" disabled={!!busy} onClick={() => call(true)}>{busy === 'save' ? '저장 중' : `${n.toLocaleString()}건 저장`}</button>}
      </div>
    </div>
  );
}

/** 노션 「고객」 DB에서 계약 고객(과 상담 고객) 가져오기: 먼저 확인하고, 인원을 본 뒤 저장한다 */
function NotionClientImport() {
  const [report, setReport] = useState<NotionClientReport | null>(null);
  const [prospects, setProspects] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'check' | 'save'>('');

  const call = async (save: boolean) => {
    setBusy(save ? 'save' : 'check'); setError('');
    try {
      const r = await importNotionClientsAction(save, prospects);
      if (r.ok) setReport(r.report); else { setReport(null); setError(r.error); }
    } catch {
      setError('서버에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.');
    }
    setBusy('');
  };
  const n = report ? report.created + report.updated : 0;
  const catLabel = (c: string) => CATEGORIES.find((x) => x.id === c)?.label ?? c;

  return (
    <div className="card" aria-live="polite">
      <h2>노션에서 고객 가져오기 <span className="sub">고객 현황</span></h2>
      <p className="small muted" style={{ margin: 0 }}>
        계약 고객을 가져옵니다. 낙찰·환불로 끝난 고객은 빼고, 연결된 통화 기록에서 전화번호와 예산을 보탭니다.
        노션에는 소득·부채가 없어 0으로 들어가므로, 고객 관리 화면에서 채워야 대출 한도가 맞게 나옵니다.
        다시 가져와도 앱에서 입력한 소득·부채·동의 여부와 메모 앞부분은 그대로 둡니다.
      </p>
      <label className="check" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={prospects} disabled={!!busy} onChange={(e) => { setProspects(e.target.checked); setReport(null); }} />
        상담 고객도 가져오기 (고객 요구사항 DB에서 계약 고객과 연결되지 않은 통화 기록. 시험용 줄과 같은 전화번호는 뺍니다)
      </label>
      {error && <div className="notice warn" role="alert" style={{ marginTop: 10 }}>{error}</div>}
      {report && (
        <>
          <dl className="kv" style={{ marginTop: 10 }}>
            <dt>계약 고객</dt><dd>{report.contractCount.toLocaleString()}명</dd>
            {report.prospects && <><dt>상담 고객</dt><dd>{report.prospectCount.toLocaleString()}명</dd></>}
            <dt>새로 추가</dt><dd>{report.created.toLocaleString()}명</dd>
            <dt>이미 있어 갱신</dt><dd>{report.updated.toLocaleString()}명</dd>
            <dt>건너뜀</dt><dd>{report.skipped.length.toLocaleString()}명</dd>
          </dl>
          {report.callsWarning && <div className="notice warn" style={{ marginTop: 10 }}>{report.callsWarning}</div>}
          {report.saved && <div className="notice" style={{ marginTop: 10 }}>{n.toLocaleString()}명을 저장했습니다. 고객 관리에서 소득·부채와 개인정보 동의를 확인하세요.</div>}
          {!report.saved && report.sample.length > 0 && (
            <div className="table-wrap" style={{ marginTop: 10 }}><table className="data">
              <caption className="small muted" style={{ textAlign: 'left', paddingBottom: 6 }}>저장될 고객 미리보기</caption>
              <thead><tr><th>구분</th><th>이름</th><th>주택</th><th className="r">현금</th><th>지역</th><th>종류</th><th>연락처</th><th>확인 필요</th></tr></thead>
              <tbody>{report.sample.map((x, i) => (
                <tr key={i}>
                  <td>{x.kind}</td>
                  <td>{x.name}</td>
                  <td>{HOUSE_STATUS[x.houseStatus]}</td>
                  <td className="r num">{x.cash ? won(x.cash) : '없음'}</td>
                  <td>{x.prefSido.join(', ') || '없음'}</td>
                  <td>{x.prefCats.map(catLabel).join(', ') || '없음'}</td>
                  <td>{x.phone ? '있음' : '없음'}</td>
                  <td className="small">{x.needs.join(', ')}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
          {report.skipped.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary className="small">건너뛴 {report.skipped.length.toLocaleString()}명 보기</summary>
              <div className="table-wrap" style={{ marginTop: 8 }}><table className="data">
                <thead><tr><th>이름</th><th>이유</th></tr></thead>
                <tbody>{report.skipped.map((e, i) => <tr key={i}><td>{e.name}</td><td>{e.message}</td></tr>)}</tbody>
              </table></div>
            </details>
          )}
        </>
      )}
      <div className="form-actions" style={{ marginTop: 12 }}>
        {!report?.saved && <button className={n > 0 ? 'btn btn-outline' : 'btn'} disabled={!!busy} onClick={() => call(false)}>{busy === 'check' ? '노션 읽는 중' : report ? '다시 확인' : '노션 확인'}</button>}
        {report && !report.saved && n > 0 && <button className="btn" disabled={!!busy} onClick={() => call(true)}>{busy === 'save' ? '저장 중' : `${n.toLocaleString()}명 저장`}</button>}
      </div>
    </div>
  );
}
