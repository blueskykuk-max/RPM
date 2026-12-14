import { ApplicationStatus, WageType } from '@rpm/shared';

export const APPLICATIONS_COOKIE = 'rpm_applications_store';

export interface StoredVercelApplication {
  id: string;
  workerId: string;
  jobPostId: string;
  status: ApplicationStatus;
  message: string | null;
  createdAt: string;
}

export interface VercelCategory {
  id: string;
  code: string;
  name: string;
  level: number;
  parentId: string | null;
  children: Array<{ id: string; code: string; name: string; level: number; parentId: string }>;
}

export const VERCEL_CATEGORIES: VercelCategory[] = [
  {
    id: 'cat-food',
    code: 'FOOD_CAFE',
    name: '식당/카페',
    level: 1,
    parentId: null,
    children: [
      { id: 'cat-food-serving', code: 'FOOD_HALL_SERVING', name: '홀서빙·테이블 정리', level: 2, parentId: 'cat-food' },
      { id: 'cat-food-kitchen', code: 'FOOD_KITCHEN_PREP', name: '주방보조·식재료 손질', level: 2, parentId: 'cat-food' },
      { id: 'cat-food-dish', code: 'FOOD_DISHWASH', name: '설거지·주방 마감청소', level: 2, parentId: 'cat-food' },
      { id: 'cat-food-barista', code: 'FOOD_BARISTA', name: '음료 제조·카운터(POS)', level: 2, parentId: 'cat-food' },
    ],
  },
  {
    id: 'cat-logistics',
    code: 'LOGISTICS',
    name: '물류/운반',
    level: 1,
    parentId: null,
    children: [
      { id: 'cat-log-load', code: 'LOG_LOADING', name: '택배 상하차·적재', level: 2, parentId: 'cat-logistics' },
      { id: 'cat-log-pick', code: 'LOG_PICKING_PACKING', name: '상품 피킹·분류·포장', level: 2, parentId: 'cat-logistics' },
      { id: 'cat-log-move', code: 'LOG_MOVING_CARRY', name: '이사짐 운반·가구 이동', level: 2, parentId: 'cat-logistics' },
    ],
  },
  {
    id: 'cat-const',
    code: 'CONSTRUCTION',
    name: '건설/현장',
    level: 1,
    parentId: null,
    children: [
      { id: 'cat-const-carry', code: 'CONST_MATERIAL_CARRY', name: '현장 자재 운반·곰방', level: 2, parentId: 'cat-const' },
      { id: 'cat-const-demo', code: 'CONST_DEMOLITION_ASSIST', name: '철거 보조·폐기물 정리', level: 2, parentId: 'cat-const' },
      { id: 'cat-const-paint', code: 'CONST_INTERIOR_PAINT', name: '도장·페인트·보양 작업', level: 2, parentId: 'cat-const' },
    ],
  },
  {
    id: 'cat-clean',
    code: 'CLEANING',
    name: '청소/정리',
    level: 1,
    parentId: null,
    children: [
      { id: 'cat-clean-move', code: 'CLEAN_MOVE_IN', name: '입주·이사 청소', level: 2, parentId: 'cat-clean' },
      { id: 'cat-clean-office', code: 'CLEAN_OFFICE', name: '사무실·상가 정기청소', level: 2, parentId: 'cat-clean' },
    ],
  },
  {
    id: 'cat-event',
    code: 'EVENT_PROMO',
    name: '행사/스태프',
    level: 1,
    parentId: null,
    children: [
      { id: 'cat-event-stage', code: 'EVENT_STAGE_SETUP', name: '행사장 부스·무대 설치/철거', level: 2, parentId: 'cat-event' },
      { id: 'cat-event-guide', code: 'EVENT_GUIDE', name: '관객 안내·입장 검표', level: 2, parentId: 'cat-event' },
    ],
  },
];

export interface VercelNearbyJob {
  id: string;
  title: string;
  description: string;
  workDate: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  beginnerOk: boolean;
  isSameDay: boolean;
  mealProvided: boolean;
  status: string;
  category: { id: string; code: string; name: string; parentId?: string | null };
  location: { address: string; latitude: number; longitude: number };
}

export const VERCEL_SAMPLE_JOBS: VercelNearbyJob[] = [
  {
    id: 'sample-job-1',
    title: '강남역 브런치 카페 주말 홀서빙',
    description: '초보 가능하며 현장 담당자가 친절히 안내해 드립니다.',
    workDate: '2026-12-20',
    startTime: '09:00',
    endTime: '18:00',
    breakMinutes: 60,
    recruitCount: 2,
    wageType: WageType.DAILY,
    wageAmount: 130000,
    beginnerOk: true,
    isSameDay: true,
    mealProvided: true,
    status: 'OPEN',
    category: { id: 'cat-food-serving', code: 'FOOD_HALL_SERVING', name: '홀서빙·테이블 정리', parentId: 'cat-food' },
    location: { address: '서울 강남구 테헤란로 152 (역삼동)', latitude: 37.5007, longitude: 127.0365 },
  },
  {
    id: 'sample-job-2',
    title: '역삼역 물류센터 단기 분류·포장',
    description: '당일 정산 계좌이체, 초보 환영합니다.',
    workDate: '2026-12-20',
    startTime: '09:00',
    endTime: '18:00',
    breakMinutes: 60,
    recruitCount: 3,
    wageType: WageType.DAILY,
    wageAmount: 150000,
    beginnerOk: true,
    isSameDay: true,
    mealProvided: true,
    status: 'OPEN',
    category: { id: 'cat-log-pick', code: 'LOG_PICKING_PACKING', name: '상품 피킹·분류·포장', parentId: 'cat-logistics' },
    location: { address: '서울 강남구 역삼로 180', latitude: 37.4955, longitude: 127.0389 },
  },
  {
    id: 'sample-job-3',
    title: '가양역 상가 인테리어 자재 운반·곰방',
    description: '현장 자재 운반 및 정리 보조 업무입니다.',
    workDate: '2026-12-20',
    startTime: '08:30',
    endTime: '17:30',
    breakMinutes: 60,
    recruitCount: 2,
    wageType: WageType.DAILY,
    wageAmount: 200000,
    beginnerOk: true,
    isSameDay: true,
    mealProvided: false,
    status: 'OPEN',
    category: { id: 'cat-const-carry', code: 'CONST_MATERIAL_CARRY', name: '현장 자재 운반·곰방', parentId: 'cat-const' },
    location: { address: '서울 강서구 가양역 인근', latitude: 37.5614, longitude: 126.8544 },
  },
];

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Number((2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}
