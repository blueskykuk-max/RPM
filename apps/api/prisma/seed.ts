import { PrismaClient, AdminRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

export const SEED_CATEGORIES = [
  { code: 'FOOD_CAFE', name: '식당/카페', icon: 'utensils', sortOrder: 1 },
  { code: 'CONSTRUCTION', name: '건설/공사', icon: 'hard-hat', sortOrder: 2 },
  { code: 'CLEANING', name: '청소/정리', icon: 'sparkles', sortOrder: 3 },
  { code: 'LOGISTICS', name: '물류/운반', icon: 'truck', sortOrder: 4 },
  { code: 'EVENT_STAFF', name: '행사/진행', icon: 'megaphone', sortOrder: 5 },
  { code: 'ERRAND_LIFE', name: '심부름/생활지원', icon: 'hand-helping', sortOrder: 6 },
];

export const SEED_SYSTEM_SETTINGS = [
  {
    key: 'minimum_wage_2026',
    value: {
      year: 2026,
      hourlyWageKrw: 10320,
      effectiveFrom: '2026-01-01',
      enforcementMode: 'BLOCK', // BLOCK | ADMIN_REVIEW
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
  console.log('Seeding RPM database...');

  for (const cat of SEED_CATEGORIES) {
    await prisma.jobCategory.upsert({
      where: { code: cat.code },
      update: { name: cat.name, icon: cat.icon, sortOrder: cat.sortOrder },
      create: cat,
    });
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

  console.log('RPM database seed completed.');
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
