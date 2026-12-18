/* =========================================================
   types.ts — 물건·고객·설정·분석 결과의 데이터 구조
   ========================================================= */

export type Cat = 'apt' | 'villa' | 'shop' | 'etc';
export type RightClass = 'exclude' | 'caution' | 'ignore';
export type HouseStatus = 'first' | 'lowIncome' | 'general' | 'oneHouse';
export type Verdict = 'pass' | 'caution' | 'check' | 'exclude';
export type Theme = 'system' | 'light' | 'dark';

export interface Trade {
  date: string; // YYYY-MM-DD
  price: number;
  floor: number;
}

/** 낙찰사례 */
export interface Comp {
  cat: Cat;
  gu: string;
  stage: number;
  date: string;
  am: number | null; // 감정가÷시세 (모르면 null)
  rate: number; // 낙찰가율 (감정가 대비)
  dong: string;
  complex: string;
  caseNo: string;
}

/** 대항력 있는 임차인 1명 (매각물건명세서를 보고 입력) */
export interface Tenant {
  name: string;
  moveIn: string | null; // 전입일
  fixedDate: string | null; // 확정일자
  noFixedDate: boolean; // 확정일자가 없음을 확인함
  deposit: number | null; // 보증금
  claimed: boolean | null; // 배당요구종기 안에 배당요구를 했는지 (모르면 null)
}

export interface TenantInfo {
  tenants: Tenant[];
  claimDeadline: string | null; // 배당요구종기
  seniorClaims: number | null; // 임차인보다 먼저 배당되는 금액 (집행비용 포함)
}

/** 임차인 보증금 배당 계산 결과 */
export interface TenantResult {
  status: 'pass' | 'check' | 'exclude';
  missing: string[]; // 모르는 값
  assumed: number | null; // 낙찰자가 떠안을 금액
  minSafeBid: number | null; // 이 금액 이상이면 전액 배당
  bid: number; // 계산에 쓴 낙찰가
}

export type SpecStatus = 'unchecked' | 'clean' | 'issue' | 'not_open';

export interface Property {
  id: string;
  caseNo: string;
  court: string;
  cat: Cat;
  kind: string;
  sido: string;
  gu: string;
  dong: string;
  complex: string;
  address: string;
  areaM2: number;
  floor: number;
  appraisal: number;
  minPrice: number;
  stage: number;
  dropRate: number;
  saleDate: string;
  status: string;
  rights: string[];
  checks: string[];
  households: number;
  trades: Trade[];
  marketManual: number | null;
  malso: string;
  unpaidFee: number;
  eviction: string;
  resale: boolean;

  /* ---- 아래는 DB에서 온 실제 물건에만 있다 (샘플·기존 엔진 대조에는 없음) ---- */
  itemNo?: number;
  jibun?: string;
  dbStatus?: string; // active | sold | closed | unknown
  /** 수집한 곳의 물건 화면 주소 (예: 마이옥션 상세) */
  sourceUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** 연결된 실거래도, 직접 입력한 시세도 없음 → 배제가 아니라 확인필요 */
  tradesUnknown?: boolean;
  /** 대항력 임차인 정보. 있으면 배당 계산으로 판정한다 */
  tenantInfo?: TenantInfo;
  specStatus?: SpecStatus;
  specComment?: string;
  /** 입력하지 않아 점수에 반영하지 못한 항목 */
  missing?: string[];
  reviewVersion?: number;
}

export interface Client {
  id: string;
  name: string;
  houseStatus: HouseStatus;
  income: number;
  coupleIncome: number;
  cash: number;
  annualDebtPay: number;
  prefSido: string[];
  prefCats: Cat[];
  residence: boolean;
  nonHousingLoan: number;
  note: string;
  /* ---- DB에서 온 고객에만 있다 ---- */
  phone?: string;
  email?: string;
  consentAt?: string | null; // 개인정보 수집·이용 동의를 받은 시각
  version?: number;
}

export interface TaxBracket { upTo: number; rate: number }
export interface CapBracket { upTo: number; cap: number }
type LtvRow = Record<HouseStatus, number>;

export interface Config {
  appName: string;
  rights: Record<string, RightClass>;
  price: {
    maxAppraisalToMarket: number;
    minMarginRatio: number;
    tradeWindowsDays: number[];
  };
  costs: {
    acqTaxHousing: TaxBracket[];
    acqTaxNonHousing: number;
    consultingFeeRate: number;
    legalFeeRate: number;
    evictionCost: number;
  };
  model: {
    K: number;
    minAnchor: number;
    sigma: number;
    probCap: number;
    tailWon: number;
    similarAmBand: number;
    correction: { enabled: boolean; a: number; b: number };
  };
  loan: {
    basisDate: string;
    regulated: Record<string, string[]>;
    ltv: { regulated: LtvRow; nonRegulated: LtvRow };
    lowIncomeMaxPrice: number;
    lowIncomeMaxIncome: number;
    bidCapRatio: number;
    roomDeduction: Record<string, number>;
    priceCaps: CapBracket[];
    dsrRatio: number;
    rate: number;
    stressRate: number;
    years: number;
  };
  checklist: string[];
}

/** 설정 화면에서 바꾼 값 (localStorage `aw.v1.config`) */
export interface ConfigOverride {
  rights?: Record<string, RightClass>;
  price?: Partial<Config['price']>;
  costs?: Partial<Config['costs']>;
  loan?: Partial<Config['loan']>;
  model?: Partial<Omit<Config['model'], 'correction'>> & { correction?: Partial<Config['model']['correction']> };
}

/* ---------- 엔진 결과 ---------- */

export interface MarketResult {
  value: number | null;
  source: '실거래' | '수동입력' | '없음';
  windowDays: number | null;
  n: number;
  n12: number;
  widened?: boolean;
}

export interface CostItem { label: string; value: number }
export interface CostResult { items: CostItem[]; total: number }

export interface Plan {
  key: 'stable' | 'balanced' | 'aggressive';
  label: string;
  note: string;
  raw: number;
  bid: number;
  clamped: boolean;
  prob: number;
}

export interface EstimateFail { ok: false; reason: string; path: string[] }
export interface EstimateOk {
  ok: true;
  pred: number;
  pred1: number;
  r: number;
  anchorRate: number;
  corr: number | null;
  path: string[];
  am: number | null;
  interval: [number, number];
  plans: Plan[];
  sample: number;
}
export type EstimateResult = EstimateFail | EstimateOk;

export interface LoanRow { key: 'ltv' | 'bid' | 'cap' | 'dsr'; label: string; value: number }
export interface LoanManual { manual: true; value: number; binding: string; rows: LoanRow[]; statusNote?: undefined }
export interface LoanAuto {
  manual: false;
  value: number;
  binding: string;
  bindingKey: LoanRow['key'];
  rows: LoanRow[];
  regulated: boolean;
  ltv: number;
  status: HouseStatus;
  statusNote: string;
  basis: number;
}
export type LoanResult = LoanManual | LoanAuto;

export interface Gate {
  name: '권리' | '가격' | '자금';
  verdict: Verdict;
  reasons: string[];
  cautions: string[];
  checks: string[];
  /** 판정에 영향 없는 안내 (예: 임차인 보증금 전액 배당 예상) */
  notes?: string[];
  skipped?: boolean;
  loan?: LoanResult;
  need?: number;
  deposit?: number;
}

export interface Score {
  total: number;
  merit: number;
  meritPts: number;
  liqPts: number;
  riskPts: number;
}

export interface Analysis {
  p: Property;
  mkt: MarketResult;
  est: EstimateResult;
  bid: number;
  cost: CostResult;
  gates: [Gate, Gate, Gate];
  verdict: Verdict;
  score: Score | null;
  maxBid: number | null;
  am: number | null;
  discount: number | null;
  breakEven: number | null;
  /** 대항력 임차인 배당 계산 (해당 물건만) */
  tenant?: TenantResult;
}

/** 서버가 계산해 보내는 판정 결과 (물건 본문은 빼고 ID만) */
export type AnalysisLite = Omit<Analysis, 'p'> & { pid: string };

/** 상세 화면 '내 입찰가'로 다시 계산한 값 */
export interface BidQuote {
  bid: number;
  cost: CostResult;
  prob: number | null;
  loan: LoanResult | null;
  need: number | null;
  tenant: TenantResult | null;
}

export interface Memo { text: string; checks: Record<string, boolean> }

/** 서버가 화면에 보내는 자료 한 묶음 (판정까지 끝난 상태) */
export interface Workspace {
  todayStr: string; // 한국 시간 기준 오늘
  properties: Property[];
  comps: Comp[];
  configOverride: ConfigOverride;
  cfg: Config;
  clients: Client[];
  activeClientId: string | null;
  favs: string[];
  memo: Record<string, Memo>;
  /** 판정 결과. 지금 선택한 고객 것만 보낸다 (키: 고객 ID, 고객 미선택은 ''). 다른 고객 것은 필요할 때 따로 받는다 */
  analyses: Record<string, AnalysisLite[]>;
  /** 고객별 통과·주의 물건 수 (대시보드 「고객별 매칭」) */
  matchCounts: Record<string, number>;
  userName: string;
}

export interface Sample { properties: Property[]; comps: Comp[]; todayStr: string }
