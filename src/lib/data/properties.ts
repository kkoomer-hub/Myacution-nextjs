/* =========================================================
   properties.ts — 샘플 물건 15건 (가상 데이터)
   단지명·주소·사건번호는 모두 가상이다. 실데이터 연동 전 화면·계산 검증용.
   날짜는 '오늘' 기준 상대값으로 만들어 언제 열어도 일정이 살아 있게 한다.
   → generateSample(today)는 브라우저에서(마운트 후) 호출한다. 빌드 시점 날짜로 굳지 않게.
   ========================================================= */
import { ymd } from '../format';
import type { Cat, Comp, Property, Sample, Trade } from '../types';

/** 고정 시드 난수 — 새로고침해도 같은 샘플이 나오게 */
function rng(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** 용도·유찰단계별 기준 낙찰가율 (감정가 대비) */
const BASE_RATE: Record<Cat, number[]> = {
  apt: [0.97, 0.86, 0.74, 0.62, 0.52],
  villa: [0.85, 0.72, 0.60, 0.50, 0.42],
  shop: [0.80, 0.68, 0.55, 0.45, 0.38],
  etc: [0.78, 0.66, 0.54, 0.44, 0.36],
};

type Spec = [
  id: string, cat: Cat, kind: string, sido: string, gu: string, dong: string, complex: string,
  area: number, floor: number, appraisal: number, am: number, stage: number, saleOff: number,
  rights: string[], checks: string[], households: number, nTrades: number,
  nGu: number, nDong: number, nCx: number, dropRate: number, unpaid: number,
  eviction: string, resale: boolean, manualMarket: number | null,
];

// [id, 용도, 세부, 시도, 시군구, 동, 단지, 전용㎡, 층, 감정가, 감정가÷시세, 유찰, 매각기일(+일),
//  권리[], 확인필요[], 동일평형 세대수, 실거래건수, 구표본, 동표본, 단지표본, 저감률, 미납관리비, 명도난이도, 재매각, 수동시세]
const SPECS: Spec[] = [
  ['2025-10231', 'apt', '아파트', '서울', '강남구', '대치동', '대치한빛', 84.9, 9, 2350000000, 0.948, 1, 3,
    [], [], 240, 6, 12, 4, 2, 0.8, 0, '보통', false, null],
  ['2025-20417', 'apt', '아파트', '서울', '송파구', '잠실동', '잠실푸른마을', 59.9, 14, 1580000000, 0.878, 1, 5,
    ['대항력임차인'], [], 360, 7, 9, 3, 1, 0.8, 2400000, '어려움', false, null],
  ['2025-31108', 'apt', '아파트', '서울', '서초구', '반포동', '반포새솔', 114.7, 21, 3900000000, 0.97, 1, 8,
    ['지분매각'], [], 190, 4, 7, 2, 1, 0.8, 0, '보통', false, null],
  ['2025-40552', 'apt', '아파트', '서울', '마포구', '아현동', '아현늘봄', 84.6, 11, 1350000000, 0.93, 1, 2,
    [], [], 160, 5, 10, 3, 1, 0.8, 0, '쉬움', false, null],
  ['2025-51276', 'apt', '아파트', '서울', '노원구', '상계동', '상계초록', 59.4, 7, 620000000, 0.97, 2, 6,
    [], [], 210, 8, 14, 5, 2, 0.8, 800000, '보통', false, null],
  ['2025-60894', 'apt', '아파트', '경기', '성남시 분당구', '정자동', '정자느티', 84.8, 12, 1450000000, 1.15, 0, 9,
    [], [], 120, 5, 8, 2, 1, 0.8, 0, '보통', false, null],
  ['2025-71633', 'apt', '아파트', '경기', '화성시', '오산동', '동탄숲속', 84.9, 18, 680000000, 0.96, 1, 12,
    ['유치권'], ['유치권 신고서 접수됨 — 공사대금 내역·점유 여부를 현황조사서·문건접수내역에서 확인'],
    150, 6, 11, 3, 1, 0.7, 0, '보통', false, null],
  ['2025-82045', 'apt', '아파트', '인천', '연수구', '송도동', '송도바다빛', 84.3, 25, 720000000, 0.95, 2, 15,
    ['선순위가처분'], [], 180, 6, 9, 2, 1, 0.7, 0, '보통', false, null],
  ['2025-90318', 'villa', '다세대', '서울', '강서구', '화곡동', '화곡하늘빌', 49.6, 3, 280000000, 0.93, 3, 4,
    ['대항력임차인', 'HUG인수조건변경'], [], 24, 3, 10, 4, 0, 0.8, 0, '보통', false, null],
  ['2025-11902', 'villa', '다세대', '서울', '은평구', '불광동', '불광솔빌', 56.2, 4, 330000000, 0.95, 2, 7,
    [], [], 19, 3, 8, 3, 0, 0.8, 500000, '쉬움', false, null],
  ['2025-12477', 'villa', '다세대', '경기', '부천시', '심곡동', '부천그린빌', 52.8, 2, 240000000, 0.96, 2, 10,
    ['대지권미등기'], [], 16, 2, 7, 2, 0, 0.7, 0, '보통', false, null],
  ['2025-13350', 'villa', '오피스텔', '서울', '영등포구', '여의도동', '여의도센트럴', 42.1, 17, 410000000, 0.95, 1, 11,
    [], [], 32, 0, 9, 3, 0, 0.8, 1200000, '보통', false, null],
  ['2025-14028', 'shop', '근린상가', '서울', '송파구', '문정동', '문정스퀘어 1층', 66.0, 1, 950000000, 1.0, 2, 14,
    [], ['임대차 현황·월세 수준 확인 (수익률 검증)'], 0, 0, 2, 1, 0, 0.8, 3500000, '보통', false, 980000000],
  ['2025-15563', 'shop', '근린시설', '경기', '수원시 영통구', '영통동', '영통타워 2층', 132.0, 2, 1200000000, 1.0, 1, 18,
    ['건물만매각'], [], 0, 0, 4, 1, 0, 0.7, 0, '보통', false, 1150000000],
  ['2025-16741', 'etc', '임야', '경기', '양평군', '서종면', '서종면 산', 3300.0, 0, 300000000, 1.0, 3, 21,
    ['법정지상권', '분묘기지권'], ['분묘 위치·기수 현장 확인'], 0, 0, 1, 0, 0, 0.7, 0, '보통', false, 310000000],
];

/** 빌드 때 알 수 있는 물건 목록 (상세 경로 생성·화면 제목용). 날짜와 무관하다. */
export const PROPERTY_INDEX: { id: string; complex: string }[] = SPECS.map((s) => ({ id: s[0], complex: s[6] }));

/** 오늘 날짜 기준으로 샘플 물건·낙찰사례를 만든다 (고정 시드 → 같은 날 같은 결과) */
export function generateSample(today: Date): Sample {
  const day = (offset: number) => {
    const d = new Date(today); d.setDate(d.getDate() + offset);
    return ymd(d);
  };

  const R = rng(20261122);
  const round = (v: number, unit: number) => Math.round(v / unit) * unit;
  const props: Property[] = [];
  const comps: Comp[] = [];

  SPECS.forEach((s, i) => {
    const [id, cat, kind, sido, gu, dong, complex, area, floor, appraisal, am, stage, saleOff,
      rights, checks, households, nTrades, nGu, nDong, nCx, dropRate, unpaid, eviction, resale, manualMarket] = s;
    const saleDate = day(saleOff);
    const market = round(appraisal / am, 1000000);
    const minPrice = round(appraisal * Math.pow(dropRate, stage), 1000);

    // 실거래 — 동일단지·동일평형
    const trades: Trade[] = [];
    for (let k = 0; k < nTrades; k++) {
      const off = -Math.floor(8 + R() * (cat === 'villa' ? 330 : 170));
      trades.push({ date: day(off), price: round(market * (1 + (R() - 0.5) * 0.06), 5000000), floor: 2 + Math.floor(R() * 20) });
    }
    trades.sort((a, b) => b.date.localeCompare(a.date));

    // 낙찰사례 — 동일 구·동일 단계 (앞쪽 nDong 건은 동일 법정동, 그중 nCx 건은 동일 단지)
    for (let k = 0; k < nGu; k++) {
      const inDong = k < nDong, inCx = k < nCx;
      const off = -Math.floor(inDong ? 5 + R() * 80 : 5 + R() * 350);
      const cAm = Math.max(0.7, am + (R() - 0.5) * 0.16);
      const rate = BASE_RATE[cat][Math.min(stage, 4)] * (1 + 0.6 * (1 - cAm)) * (1 + (R() - 0.5) * 0.06);
      comps.push({
        cat, gu, stage, date: day(off), am: +cAm.toFixed(3), rate: +rate.toFixed(4),
        dong: inDong ? dong : '(인근)', complex: inCx ? complex : '(인근단지)',
        caseNo: `2025타경${String(3000 + i * 37 + k * 11)}`,
      });
    }

    props.push({
      id, caseNo: id.replace('-', '타경'), court: sido === '서울' ? '서울중앙지방법원' : sido === '인천' ? '인천지방법원' : '수원지방법원',
      cat, kind, sido, gu, dong, complex,
      address: `${sido} ${gu} ${dong} ${complex}${cat === 'apt' ? ` ${100 + (i % 9)}동 ${floor}층` : cat === 'villa' ? ` ${floor}층` : ''}`,
      areaM2: area, floor, appraisal, minPrice, stage, dropRate, saleDate,
      status: stage === 0 ? '신건' : `유찰 ${stage}회`,
      rights, checks, households, trades, marketManual: manualMarket,
      malso: `근저당 ${day(-900 - i * 41).replace(/-/g, '.')}`,
      unpaidFee: unpaid, eviction, resale,
    });
  });

  return { properties: props, comps, todayStr: day(0) };
}
