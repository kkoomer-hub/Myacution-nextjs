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
  am: number; // 감정가÷시세
  rate: number; // 낙찰가율 (감정가 대비)
  dong: string;
  complex: string;
  caseNo: string;
}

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
}

export interface Memo { text: string; checks: Record<string, boolean> }

export interface Sample { properties: Property[]; comps: Comp[]; todayStr: string }
