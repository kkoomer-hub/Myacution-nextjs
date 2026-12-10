/* =========================================================
   clients.ts — 샘플 고객 3명 (가상 인물)
   고객 화면에서 수정·추가하면 브라우저에 저장된 값이 우선한다.
   ========================================================= */
import type { Client } from '../types';

export const SAMPLE_CLIENTS: Client[] = [
  {
    id: 'c1', name: '김서연 (샘플)', houseStatus: 'first',
    income: 85000000, coupleIncome: 85000000, cash: 450000000, annualDebtPay: 0,
    prefSido: ['서울'], prefCats: ['apt'], residence: true, nonHousingLoan: 0,
    note: '마포·성동 실거주 희망, 학군 무관',
  },
  {
    id: 'c2', name: '박준호 (샘플)', houseStatus: 'oneHouse',
    income: 150000000, coupleIncome: 210000000, cash: 900000000, annualDebtPay: 12000000,
    prefSido: ['서울'], prefCats: ['apt', 'shop'], residence: true, nonHousingLoan: 300000000,
    note: '강남3구 갈아타기, 기존 주택 6개월 내 처분 예정',
  },
  {
    id: 'c3', name: '이민지 (샘플)', houseStatus: 'lowIncome',
    income: 52000000, coupleIncome: 78000000, cash: 120000000, annualDebtPay: 3600000,
    prefSido: ['서울', '경기'], prefCats: ['villa', 'apt'], residence: true, nonHousingLoan: 0,
    note: '신혼부부, 출퇴근 강서·영등포권',
  },
];

/** '+ 고객 추가'로 만드는 새 고객의 기본값 */
export function newClient(id: string): Client {
  return {
    id, name: '새 고객', houseStatus: 'general', income: 60000000, coupleIncome: 60000000, cash: 200000000, annualDebtPay: 0,
    prefSido: ['서울'], prefCats: ['apt'], residence: true, nonHousingLoan: 0, note: '',
  };
}
