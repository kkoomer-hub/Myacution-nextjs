/* =========================================================
   modules.ts — 위젯·컬럼·섹션 등록부 (기존 js/core/modules.js)
   여기 등록된 항목은 설정 화면에서 켜고 끌 수 있다.
   새 위젯을 만들면 이 목록에 한 줄 추가하고, 해당 화면 컴포넌트에서 isOn()으로 확인한다.
   ========================================================= */

export interface ModuleDef { id: string; group: string; label: string }

export const MODULES: ModuleDef[] = [
  // 대시보드 위젯
  { id: 'dash.kpi', group: '대시보드', label: 'KPI 요약' },
  { id: 'dash.week', group: '대시보드', label: '이번 주 입찰 일정' },
  { id: 'dash.top', group: '대시보드', label: '통과 물건 점수 TOP 5' },
  { id: 'dash.clients', group: '대시보드', label: '고객별 매칭 현황' },
  { id: 'dash.fav', group: '대시보드', label: '관심물건' },
  { id: 'dash.drop', group: '대시보드', label: '유찰로 가격 매력이 생긴 물건' },
  // 물건 목록 컬럼
  { id: 'col.verdict', group: '물건 목록 컬럼', label: '판정' },
  { id: 'col.case', group: '물건 목록 컬럼', label: '사건번호' },
  { id: 'col.addr', group: '물건 목록 컬럼', label: '단지·주소' },
  { id: 'col.area', group: '물건 목록 컬럼', label: '면적(평)' },
  { id: 'col.appraisal', group: '물건 목록 컬럼', label: '감정가' },
  { id: 'col.min', group: '물건 목록 컬럼', label: '최저가(%)' },
  { id: 'col.market', group: '물건 목록 컬럼', label: '시세' },
  { id: 'col.am', group: '물건 목록 컬럼', label: '감정가÷시세' },
  { id: 'col.est', group: '물건 목록 컬럼', label: '예상낙찰가(안정)' },
  { id: 'col.discount', group: '물건 목록 컬럼', label: '시세 대비 할인율' },
  { id: 'col.maxbid', group: '물건 목록 컬럼', label: '고객 최대입찰가' },
  { id: 'col.dday', group: '물건 목록 컬럼', label: '매각기일' },
  { id: 'col.score', group: '물건 목록 컬럼', label: '점수' },
  { id: 'col.rights', group: '물건 목록 컬럼', label: '특수권리' },
  { id: 'col.fav', group: '물건 목록 컬럼', label: '관심 ★' },
  // 물건 상세 섹션
  { id: 'det.gates', group: '물건 상세', label: '3단 게이트 판정' },
  { id: 'det.estimate', group: '물건 상세', label: '예상 낙찰가 3안' },
  { id: 'det.market', group: '물건 상세', label: '시세·실거래' },
  { id: 'det.comps', group: '물건 상세', label: '낙찰사례 표본' },
  { id: 'det.funds', group: '물건 상세', label: '자금·대출 한도' },
  { id: 'det.costs', group: '물건 상세', label: '부대비용' },
  { id: 'det.memo', group: '물건 상세', label: '내 메모·체크리스트' },
  // 지도 (카카오맵)
  { id: 'map.list', group: '지도', label: '물건 목록 지도 보기' },
  { id: 'map.detail', group: '지도', label: '물건 상세 위치·로드뷰' },
];

const OFF_BY_DEFAULT = ['col.rights'];

/** state: localStorage `aw.v1.modules` 값 */
export function isOn(state: Record<string, boolean>, id: string): boolean {
  return id in state ? state[id] : !OFF_BY_DEFAULT.includes(id);
}
