'use client';
/* =========================================================
   DesignSystem · 디자인 시스템 미리보기 (/design)
   DESIGN.md의 기준값과 부품을 실제 모습으로 보여 준다.
   새 부품을 만들면 여기에도 추가한다.
   ========================================================= */
import { Map as MapIcon, Maximize2, Table2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type CSSProperties, type ReactNode } from 'react';
import ScoreMeter, { ScoreLegend } from '../charts/ScoreMeter';
import { Chip, DDay, Select, StatusMark, VerdictBadge, VerdictIcon } from '../ui';
import type { Verdict } from '@/lib/types';

const COLORS: [string, string][] = [
  ['--primary', '주 버튼·링크·선택'], ['--text', '본문·숫자'], ['--muted', '보조 설명·라벨'], ['--border', '모든 선'],
  ['--canvas', '화면 바탕'], ['--surface', '카드·입력칸'], ['--surface-2', '표 머리·사이드바'], ['--tint', '선택·올려놓은 줄'],
  ['--ok', '통과'], ['--warn', '주의·특수권리'], ['--bad', '배제·기준 초과'], ['--check', '확인필요·생략'],
  ['--s1', '점수: 가격 메리트'], ['--s2', '점수: 환금성'], ['--s3', '점수: 리스크'],
];

const TYPE: [string, string, CSSProperties][] = [
  ['화면 제목', '--fs-h1 22px 굵게', { fontSize: 'var(--fs-h1)', fontWeight: 700 }],
  ['카드 제목', '--fs-h2 16px 굵게', { fontSize: 'var(--fs-h2)', fontWeight: 700 }],
  ['본문·표·입력칸', '--fs-body 14px', { fontSize: 'var(--fs-body)' }],
  ['라벨·보조 설명', '--fs-small 12px', { fontSize: 'var(--fs-small)', color: 'var(--muted)' }],
];

const VERDICTS: Verdict[] = ['pass', 'caution', 'check', 'exclude'];

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return <section className="card"><h2>{title}{sub && <span className="sub">{sub}</span>}</h2>{children}</section>;
}

/** 부품 하나: 왼쪽에 이름, 오른쪽에 실제 모습 */
function Spec({ name, children }: { name: string; children: ReactNode }) {
  return <div className="ds-spec"><code>{name}</code><div className="row">{children}</div></div>;
}

export default function DesignSystem() {
  const [sel, setSel] = useState('seoul');
  const [chips, setChips] = useState<string[]>(['통과']);
  const [view, setView] = useState<'table' | 'map'>('table');
  const toggle = (c: string) => setChips((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
  // 미리보기용 날짜: 오늘에서 2일 뒤(빨강)와 10일 뒤(흐림)
  const today = new Date(2026, 0, 1);

  return (
    <div className="stack">
      <p className="notice">
        모든 화면이 따르는 기준값과 부품입니다. 규칙 전체는 프로젝트의 <code>DESIGN.md</code>에 있습니다.
        설정의 테마를 바꾸면 라이트·다크 모습을 모두 볼 수 있습니다. <Link href="/settings">설정으로</Link>
      </p>

      <Section title="색" sub="값은 globals.css의 :root · 다크 모드는 자동">
        <div className="ds-swatches">{COLORS.map(([v, use]) => (
          <div key={v} className="ds-swatch"><i style={{ background: `var(${v})` }} /><code>{v}</code><span>{use}</span></div>
        ))}</div>
      </Section>

      <div className="grid grid-2">
        <Section title="글자" sub="Noto Sans KR · 굵기 400 / 500 / 700">
          {TYPE.map(([sample, spec, style]) => (
            <div key={spec} className="ds-spec"><code>{spec}</code><span style={style}>{sample} 가나다 123</span></div>
          ))}
          <div className="ds-spec"><code>요약 숫자 22~28px</code><span className="num" style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.1 }}>61<span className="muted" style={{ fontSize: 14, fontWeight: 400 }}>/100</span></span></div>
          <div className="ds-spec"><code>.up (기준 초과만)</code><span className="num"><span>92.6%</span>　<span className="up strong">112.8%</span></span></div>
        </Section>

        <Section title="상태 표시" sub="색 + 모양 + 글자를 함께">
          <Spec name="<VerdictBadge>">{VERDICTS.map((v) => <VerdictBadge key={v} v={v} />)}</Spec>
          <Spec name="<VerdictIcon>">{VERDICTS.map((v) => <VerdictIcon key={v} v={v} />)}<VerdictIcon v="pass" skipped /></Spec>
          <Spec name="<VerdictIcon big>"><VerdictIcon v="pass" big /><VerdictIcon v="exclude" big /></Spec>
          <Spec name="<StatusMark>"><StatusMark kind="pass">자금 충분</StatusMark><StatusMark kind="exclude">자금 부족</StatusMark><StatusMark kind="skip">생략</StatusMark></Spec>
          <Spec name="<DDay>"><DDay date="2026-01-03" today={today} /><DDay date="2026-01-11" today={today} /></Spec>
          <Spec name="특수권리"><span><span className="warn-text">대항력임차인</span>, <span className="up">유치권</span></span></Spec>
        </Section>

        <Section title="버튼">
          <Spec name=".btn"><button className="btn" type="button">이 고객으로 판정하기</button></Spec>
          <Spec name=".btn-outline"><button className="btn btn-outline" type="button">필터 초기화</button></Spec>
          <Spec name=".btn-sm"><button className="btn btn-sm" type="button">분석 보기</button><button className="btn btn-sm btn-outline" type="button">적용</button><button className="btn btn-sm btn-ghost" type="button">삭제</button></Spec>
          <Spec name=".icon-btn"><button className="icon-btn" type="button" aria-label="전체 화면"><Maximize2 size={16} aria-hidden="true" /></button></Spec>
          <Spec name=".seg">
            <div className="seg" role="group" aria-label="보기 방식">
              <button type="button" aria-pressed={view === 'table'} className={view === 'table' ? 'on' : ''} onClick={() => setView('table')}><Table2 size="1em" aria-hidden="true" /> 표</button>
              <button type="button" aria-pressed={view === 'map'} className={view === 'map' ? 'on' : ''} onClick={() => setView('map')}><MapIcon size="1em" aria-hidden="true" /> 지도</button>
            </div>
          </Spec>
        </Section>

        <Section title="입력">
          <div className="filters">
            <div className="field"><label htmlFor="ds-text">글자 입력</label><input id="ds-text" type="text" placeholder="단지명" /></div>
            <div className="field"><label htmlFor="ds-num">숫자 입력</label><input id="ds-num" type="number" defaultValue={2128207777} /></div>
            <div className="field"><label htmlFor="ds-sel">드롭다운 &lt;Select&gt;</label>
              <Select id="ds-sel" value={sel} onChange={setSel} options={[{ value: 'all', label: '전체' }, { value: 'seoul', label: '서울' }, { value: 'gg', label: '경기' }, { value: 'ic', label: '인천' }]} />
            </div>
            <div className="field"><label htmlFor="ds-dis">사용할 수 없을 때</label>
              <Select id="ds-dis" value="x" onChange={() => {}} disabled options={[{ value: 'x', label: '고객 미선택' }]} />
            </div>
          </div>
          <div className="field" style={{ marginTop: 12 }}><span className="label">여러 개 고르기 &lt;Chip&gt;</span>
            <div className="chips">
              {['통과', '주의', '확인필요'].map((c) => <Chip key={c} on={chips.includes(c)} onClick={() => toggle(c)}>{c}</Chip>)}
              <Chip on={chips.includes('유치권')} onClass="on-bad" onClick={() => toggle('유치권')}>유치권 (제외)</Chip>
            </div>
          </div>
          <label className="check" style={{ marginTop: 12 }}><input type="checkbox" defaultChecked /> 배제 물건 숨기기</label>
        </Section>
      </div>

      <Section title="입력 폼" sub=".filters > .field (.wide) · .form-actions · 저장 오류">
        <div className="filters">
          <div className="field"><label htmlFor="ds-f1">사건번호 *</label><input id="ds-f1" type="text" placeholder="2026타경12345" /></div>
          <div className="field"><label htmlFor="ds-f2">감정가 * <span className="muted">20억</span></label><input id="ds-f2" type="number" defaultValue={2000000000} /></div>
          <div className="field"><label htmlFor="ds-f3">파일</label><input id="ds-f3" type="file" /></div>
          <div className="field wide"><label htmlFor="ds-f4">주소 *</label><input id="ds-f4" type="text" /></div>
        </div>
        <div className="notice warn" style={{ margin: '12px 0 10px' }}>법원을 입력하세요.</div>
        <div className="form-actions">
          <button className="btn">저장</button>
          <button className="btn btn-outline">취소</button>
          <span style={{ flex: 1 }} />
          <button className="btn btn-ghost">삭제</button>
        </div>
      </Section>

      <Section title="표" sub=".table-wrap > table.data · 숫자 칸은 .r">
        <div className="table-wrap"><table className="data">
          <thead><tr><th>판정</th><th>단지·주소</th><th className="r">감정가</th><th className="r">감정가÷시세</th><th>매각기일</th></tr></thead>
          <tbody>
            <tr><td><VerdictBadge v="pass" /></td><td className="addr"><b className="ink">대치한빛</b><div className="sub">아파트 · 강남구 대치동</div></td><td className="r">23억 5,000만</td><td className="r">92.6%</td><td>12.14 (월) <DDay date="2026-01-03" today={today} /></td></tr>
            <tr className="excluded"><td><VerdictBadge v="exclude" /></td><td className="addr"><b className="ink">정자느티</b><div className="sub">아파트 · 성남시 분당구 정자동</div></td><td className="r">14억 5,000만</td><td className="r"><span className="up strong">112.8%</span></td><td>12.20 (일) <DDay date="2026-01-11" today={today} /></td></tr>
          </tbody>
        </table></div>
      </Section>

      <div className="grid grid-2">
        <Section title="카드 안의 조각" sub=".kv · .meta-line · .notice · .empty">
          <div className="meta-line"><VerdictBadge v="caution" /><span className="num">서울중앙지방법원 2025타경10231</span><span>아파트</span><span>유찰 1회</span></div>
          <hr className="hr" />
          <dl className="kv">
            <dt>대출 한도</dt><dd className="strong">12억 6,000만</dd>
            <dt>필요 현금</dt><dd className="strong up">11억 6,292만</dd>
            <dt>가용 현금</dt><dd>4억 5,000만</dd>
          </dl>
          <hr className="hr" />
          <div className="notice">안내문은 바탕 없이 작은 글자로 씁니다.</div>
          <div className="notice warn" style={{ marginTop: 4 }}>경고 안내문은 주의색 글자만 씁니다.</div>
          <div className="empty">내용이 없을 때의 안내입니다</div>
        </Section>

        <Section title="점수 막대" sub="<ScoreMeter> · 빈 칸이 깎인 점수">
          <ScoreMeter s={{ total: 61, merit: 0.121, meritPts: 24, liqPts: 17, riskPts: 20 }} full />
          <ScoreLegend />
          <p className="small muted" style={{ marginBottom: 0 }}>판정 패널, 3안 비교표, 요약 줄, 차트는 물건 상세와 대시보드 화면에서 실제 모습으로 확인합니다.</p>
        </Section>
      </div>
    </div>
  );
}
