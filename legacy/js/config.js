/* =========================================================
   config.js — 판단 기준을 한 곳에 모은 파일
   여기 숫자만 바꾸면 사이트 전체 판정이 바뀐다.
   (설정 화면에서 바꾼 값은 브라우저에 저장되어 이 기본값을 덮어쓴다)
   ========================================================= */
window.AW = window.AW || {};

AW.CONFIG = {
  appName: '경매 워크벤치',

  /* ---------- 게이트 1: 권리 ----------
     exclude = 즉시 배제 / caution = 주의 표시 후 통과 / ignore = 무시 */
  rights: {
    '지분매각':        'exclude',
    '대지권미등기':    'exclude',
    '건물만매각':      'exclude',
    '선순위가등기':    'exclude',
    '선순위가처분':    'exclude',
    '토지만매각':      'caution',
    '유치권':          'caution',
    '법정지상권':      'caution',
    '대항력임차인':    'caution',
    '선순위전세권':    'caution',
    '특별매각조건':    'caution',
    'HUG인수조건변경': 'caution',
    '임차권등기':      'caution',
    '위반건축물':      'caution',
    '농지취득자격증명': 'caution',
    '맹지':            'caution',
    '분묘기지권':      'caution',
    '재매각':          'caution'
  },

  /* ---------- 게이트 2: 가격 ---------- */
  price: {
    maxAppraisalToMarket: 1.10, // 감정가÷시세가 이보다 크면 과대감정 → 배제
    minMarginRatio: 0.95,       // 예상낙찰가+부대비용 ≥ 시세×95% 이면 수익 없음 → 배제
    tradeWindowsDays: [92, 183, 365] // 시세 산정 창: 3개월 → 6개월 → 12개월
  },

  /* ---------- 부대비용 ---------- */
  costs: {
    acqTaxHousing: [            // 주택 취득세(지방교육세 포함 근사) — 가격 구간별
      { upTo: 600000000, rate: 0.011 },
      { upTo: 900000000, rate: 0.022 },
      { upTo: Infinity,  rate: 0.035 }
    ],
    acqTaxNonHousing: 0.046,    // 상가·토지 취득세
    consultingFeeRate: 0.01,    // 컨설팅 수수료 (낙찰가 대비)
    legalFeeRate: 0.002,        // 법무비 등 (낙찰가 대비)
    evictionCost: 3000000       // 명도비 (원, 고정)
  },

  /* ---------- 예상 낙찰가 모델 v3 ---------- */
  model: {
    K: 2,                 // 축소추정 강도 (백테스트 최적값)
    minAnchor: 3,         // 앵커 표본이 이보다 적으면 '산정 불가'
    sigma: 0.0831,        // 잔차 표준편차 8.31%
    probCap: 0.95,        // 낙찰확률 표시 상한
    tailWon: 7777,        // 입찰가 끝자리
    similarAmBand: 0.05,  // '균형안' 유사사례: 감정가÷시세 ±5%p
    correction: {         // 감정가÷시세 보정 — 지역 표본으로 재적합 전까지 꺼 둠
      enabled: false,
      a: -0.360,          // 동탄 61건 적합값(참고용)
      b: 0.369
    }
  },

  /* ---------- 대출 기준 (2026-08-15 대출기준표) ---------- */
  loan: {
    basisDate: '2026-08-15',
    // 토지거래허가구역(규제지역) — 최신 기준 확인 필요
    regulated: {
      '서울': ['*'],
      '경기': ['과천시', '광명시', '성남시 분당구', '성남시 수정구', '성남시 중원구',
               '수원시 영통구', '수원시 장안구', '수원시 팔달구', '안양시 동안구',
               '용인시 수지구', '의왕시', '하남시']
    },
    ltv: {
      regulated:    { first: 0.70, lowIncome: 0.60, general: 0.40, oneHouse: 0.40 },
      nonRegulated: { first: 0.70, lowIncome: 0.70, general: 0.70, oneHouse: 0.70 }
    },
    lowIncomeMaxPrice: 800000000,   // 서민실수요자: 주택가격 8억 이하
    lowIncomeMaxIncome: 90000000,   // 그리고 부부합산 9천만원 이하
    bidCapRatio: 0.80,              // 낙찰가의 80%
    roomDeduction: { '서울': 55000000, '경기': 48000000, '평택': 28000000, '기타': 25000000 },
    priceCaps: [                    // 시가 구간별 최대 대출금
      { upTo: 1500000000, cap: 600000000 },
      { upTo: 2500000000, cap: 400000000 },
      { upTo: Infinity,   cap: 200000000 }
    ],
    dsrRatio: 0.40,       // 1금융 DSR 40%
    rate: 0.052,          // 대출 금리 (아파트 5.2%~)
    stressRate: 0.015,    // 스트레스 가산금리
    years: 30
  },

  /* ---------- 상세 화면 체크리스트 기본 항목 ---------- */
  checklist: [
    '매각물건명세서 확인', '등기부 최신본 확인', '전입세대 열람',
    '현장 임장', '관리비 미납 확인', '대출 가승인'
  ]
};

/* 용도 분류 — 우선순위 순서대로 */
AW.CATEGORIES = [
  { id: 'apt',   label: '아파트' },
  { id: 'villa', label: '빌라·오피스텔' },
  { id: 'shop',  label: '상가·근린' },
  { id: 'etc',   label: '기타' }
];

AW.HOUSE_STATUS = {
  first:     '생애최초(무주택)',
  lowIncome: '서민실수요자',
  general:   '일반(무주택)',
  oneHouse:  '1주택(처분조건)'
};
