import { PrismaClient, WageType, JobPostStatus, UserRoleType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash('Password123!', 10);

  const emp = await prisma.user.upsert({
    where: { phoneNumber: '01012345678' },
    update: {},
    create: {
      phoneNumber: '01012345678',
      passwordHash: hash,
      name: '김구인(데모)',
      activeRole: UserRoleType.EMPLOYER,
      isVerified: true,
      roles: { create: [{ role: UserRoleType.EMPLOYER }, { role: UserRoleType.WORKER }] },
      employerProfile: {
        create: {
          employerType: 'SOLE_PROPRIETOR',
          businessName: '강남 브런치 카페',
          businessAddress: '서울특별시 강남구 역삼동',
        },
      },
      workerProfile: { create: { radiusKm: 10, regionName: '서울 강남구' } },
    },
  });

  await prisma.user.upsert({
    where: { phoneNumber: '01099998888' },
    update: {},
    create: {
      phoneNumber: '01099998888',
      passwordHash: hash,
      name: '이구직(데모)',
      activeRole: UserRoleType.WORKER,
      isVerified: true,
      roles: { create: [{ role: UserRoleType.WORKER }, { role: UserRoleType.EMPLOYER }] },
      workerProfile: {
        create: { radiusKm: 10, regionName: '서울 강남구', bio: '성실하게 근무합니다.' },
      },
      employerProfile: { create: {} },
    },
  });

  const cats = await prisma.jobCategory.findMany({ orderBy: { sortOrder: 'asc' } });
  const existingCount = await prisma.jobPost.count({ where: { employerId: emp.id } });

  if (existingCount === 0 && cats.length >= 5) {
    const samples = [
      {
        title: '강남역 브런치 카페 주말 홀서빙',
        catIdx: 0,
        wageType: WageType.DAILY,
        wage: 130000,
        addr: '서울특별시 강남구 테헤란로 152 (역삼동)',
        lat: 37.5007,
        lng: 127.0365,
        meal: true,
      },
      {
        title: '서초동 오피스 빌딩 오후 정리/청소',
        catIdx: 2,
        wageType: WageType.HOURLY,
        wage: 15000,
        addr: '서울특별시 서초구 서초대로 301',
        lat: 37.4937,
        lng: 127.0138,
        meal: false,
      },
      {
        title: '역삼역 물류센터 단기 분류·포장',
        catIdx: 3,
        wageType: WageType.DAILY,
        wage: 150000,
        addr: '서울특별시 강남구 역삼로 180',
        lat: 37.4955,
        lng: 127.0389,
        meal: true,
      },
      {
        title: '잠실 복합몰 팝업스토어 행사 진행',
        catIdx: 4,
        wageType: WageType.DAILY,
        wage: 140000,
        addr: '서울특별시 송파구 올림픽로 300',
        lat: 37.5133,
        lng: 127.1001,
        meal: true,
      },
    ];

    for (const s of samples) {
      const job = await prisma.jobPost.create({
        data: {
          employerId: emp.id,
          categoryId: cats[s.catIdx].id,
          title: s.title,
          description: '초보 가능하며 현장 담당자가 업무를 친절히 안내해 드립니다.',
          workDate: new Date('2026-12-20T00:00:00.000Z'),
          startTime: '09:00',
          endTime: '18:00',
          breakMinutes: 60,
          recruitCount: 2,
          wageType: s.wageType,
          wageAmount: s.wage,
          payDayRule: '당일 지급',
          payMethod: '계좌이체',
          beginnerOk: true,
          mealProvided: s.meal,
          status: JobPostStatus.OPEN,
          location: { create: { address: s.addr, latitude: s.lat, longitude: s.lng } },
        },
        include: { location: true },
      });

      if (job.location) {
        await prisma.$executeRaw`
          UPDATE "job_locations"
          SET "location" = ST_SetSRID(ST_MakePoint(${s.lng}, ${s.lat}), 4326)::geography
          WHERE "id" = ${job.location.id}
        `;
      }
    }
  }

  console.log('Demo seed complete!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
