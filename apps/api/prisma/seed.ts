import { PrismaClient, AdminRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const SEED_CATEGORIES = [
  {
    code: 'FOOD_CAFE',
    name: '식당/카페',
    icon: 'utensils',
    sortOrder: 1,
    children: [
      { code: 'FOOD_HALL_SERVING', name: '홀서빙·테이블 정리', sortOrder: 1 },
      { code: 'FOOD_KITCHEN_PREP', name: '주방보조·재료 손질', sortOrder: 2 },
      { code: 'FOOD_DISHWASHING', name: '설거지·주방 마감청소', sortOrder: 3 },
      { code: 'FOOD_BARISTA', name: '음료 제조·바리스타 보조', sortOrder: 4 },
      { code: 'FOOD_CASHIER', name: '카운터·포스(POS) 응대', sortOrder: 5 },
    ],
  },
  {
    code: 'CONSTRUCTION',
    name: '건설/공사',
    icon: 'hard-hat',
    sortOrder: 2,
    children: [
      { code: 'CONST_MATERIAL_CARRY', name: '현장 자재 운반·곰방', sortOrder: 1 },
      { code: 'CONST_DEMOLITION_CLEAN', name: '철거·폐기물 정리', sortOrder: 2 },
      { code: 'CONST_SIGNALMAN', name: '신호수·현장 안전유도', sortOrder: 3 },
      { code: 'CONST_PAINTING_HELPER', name: '도장·페인트·방수 보조', sortOrder: 4 },
      { code: 'CONST_SKILLED_HELPER', name: '타일·목공·설비 조공', sortOrder: 5 },
      { code: 'CONST_FINISH_CLEAN', name: '준공·현장 마감 정리', sortOrder: 6 },
    ],
  },
  {
    code: 'CLEANING',
    name: '청소/정리',
    icon: 'sparkles',
    sortOrder: 3,
    children: [
      { code: 'CLEAN_MOVE_IN', name: '입주·이사 청소', sortOrder: 1 },
      { code: 'CLEAN_OFFICE_STORE', name: '사무실·상가 청소', sortOrder: 2 },
      { code: 'CLEAN_HOME_ORGANIZE', name: '원룸·가정집 정리수납', sortOrder: 3 },
      { code: 'CLEAN_WINDOW_EXTERIOR', name: '외벽·유리창·간판 청소', sortOrder: 4 },
      { code: 'CLEAN_EVENT_CLEANUP', name: '행사장·공연장 철수 청소', sortOrder: 5 },
    ],
  },
  {
    code: 'LOGISTICS',
    name: '물류/운반',
    icon: 'truck',
    sortOrder: 4,
    children: [
      { code: 'LOG_LOADING_UNLOADING', name: '택배·화물 상하차', sortOrder: 1 },
      { code: 'LOG_PICKING_SORTING', name: '물류센터 피킹·분류·검수', sortOrder: 2 },
      { code: 'LOG_PACKING_LABEL', name: '상품 포장·라벨링·패킹', sortOrder: 3 },
      { code: 'LOG_MOVING_HELPER', name: '이삿짐 운반·포장이사 보조', sortOrder: 4 },
      { code: 'LOG_FORKLIFT', name: '지게차·전동파렛트 운반', sortOrder: 5 },
    ],
  },
  {
    code: 'EVENT_STAFF',
    name: '행사/진행',
    icon: 'megaphone',
    sortOrder: 5,
    children: [
      { code: 'EVENT_GUIDE_USHER', name: '행사장 안내·입장객 동선 관리', sortOrder: 1 },
      { code: 'EVENT_BOOTH_PROMO', name: '팝업스토어·부스 판매/홍보', sortOrder: 2 },
      { code: 'EVENT_STAGE_SETUP', name: '무대·부스 설치 및 철거', sortOrder: 3 },
      { code: 'EVENT_PARKING_GUIDE', name: '주차 안내·차량 유도', sortOrder: 4 },
      { code: 'EVENT_FLYER_SAMPLING', name: '전단지·샘플링 배포', sortOrder: 5 },
    ],
  },
  {
    code: 'ERRAND_LIFE',
    name: '심부름/생활지원',
    icon: 'hand-helping',
    sortOrder: 6,
    children: [
      { code: 'ERRAND_FURNITURE_ASSEMBLY', name: '가구 조립·설치·재배치', sortOrder: 1 },
      { code: 'ERRAND_DELIVERY_PICKUP', name: '문서·물품 심부름·대리 수령', sortOrder: 2 },
      { code: 'ERRAND_LINE_WAITING', name: '줄서기·대기 대행', sortOrder: 3 },
      { code: 'ERRAND_FARM_HELPER', name: '농촌 일손 돕기·수확/선별', sortOrder: 4 },
      { code: 'ERRAND_PET_CARE', name: '반려동물 산책·돌봄 지원', sortOrder: 5 },
    ],
  },
];

export const SEED_SYSTEM_SETTINGS = [
  {
    key: 'minimum_wage_2026',
    value: {
      year: 2026,
      hourlyWageKrw: 10320,
      effectiveFrom: '2026-01-01',
      enforcementMode: 'BLOCK',
    },
    description: '2026년 대한민국 법정 최저임금 기준 (관리자 연도별 관리)',
  },
  {
    key: 'contract_template_daily_labor',
    value: {
      templateCode: 'DAILY_LABOR_V1',
      title: '표준 일용근로계약서',
      version: '1.0',
      clauses: [
        '1. 근로장소 및 업무내용: 계약서 명시 내용에 따름',
        '2. 근로일 및 근로시간(휴게시간 포함): 계약서 명시 내용에 따름',
        '3. 임금 및 지급방법: 법정 최저임금 이상을 약정 지급일에 직접 지급',
        '4. 안전보건 및 산재예방: 구인자는 작업장 안전수칙을 안내하고 근로자는 이를 준수',
        '5. 계약 변경 및 해지: 체결 후 조건 변경은 양측 합의 및 변경계약으로 처리',
      ],
    },
    description: '표준 일용근로계약서 기본 템플릿',
  },
  {
    key: 'contract_template_service_outsourcing',
    value: {
      templateCode: 'SERVICE_OUTSOURCING_V1',
      title: '표준 단기 업무위탁계약서',
      version: '1.0',
      clauses: [
        '1. 위탁 업무 범위 및 수행 장소: 계약서 명시 내용에 따름',
        '2. 수행 기간 및 완료 기준: 약정 일시 내 업무 완료 확인 기준',
        '3. 보수 및 정산 방식: 건별 또는 일별 약정 금액을 완료 확인 후 지급',
        '4. 비밀유지 및 손해배상: 업무상 알게 된 정보 보호 및 고의·중과실 책임',
        '5. 분쟁 해결: 상호 협의를 우선하며 미해결 시 플랫폼 분쟁조정 절차 활용',
      ],
    },
    description: '표준 단기 업무위탁계약서 기본 템플릿',
  },
];

async function main() {
  console.log('Seeding RPM database (2-level task categories)...');

  for (const cat of SEED_CATEGORIES) {
    const parent = await prisma.jobCategory.upsert({
      where: { code: cat.code },
      update: { name: cat.name, icon: cat.icon, sortOrder: cat.sortOrder, level: 1, parentId: null },
      create: {
        code: cat.code,
        name: cat.name,
        icon: cat.icon,
        sortOrder: cat.sortOrder,
        level: 1,
      },
    });

    for (const child of cat.children) {
      await prisma.jobCategory.upsert({
        where: { code: child.code },
        update: {
          name: child.name,
          sortOrder: child.sortOrder,
          level: 2,
          parentId: parent.id,
        },
        create: {
          code: child.code,
          name: child.name,
          sortOrder: child.sortOrder,
          level: 2,
          parentId: parent.id,
        },
      });
    }
  }

  for (const setting of SEED_SYSTEM_SETTINGS) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: { value: setting.value, description: setting.description },
      create: setting,
    });
  }

  const superAdminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@rpm.local';
  const superAdminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin1234!';
  const passwordHash = await bcrypt.hash(superAdminPassword, 10);

  await prisma.adminUser.upsert({
    where: { email: superAdminEmail },
    update: { name: 'RPM 슈퍼관리자', role: AdminRole.SUPER_ADMIN, isActive: true },
    create: {
      email: superAdminEmail,
      passwordHash,
      name: 'RPM 슈퍼관리자',
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
    },
  });

  console.log('RPM database seed completed (6 Level-1 + 31 Level-2 task categories).');
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
