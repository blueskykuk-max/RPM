import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JobPostStatus, UserRole, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-006 Job Posting, Geocoding & Minimum Wage Verification (Real PostGIS)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const employerPhone = '01081000006';
  let employerToken: string;
  let categoryId: string;

  beforeAll(async () => {
    delete process.env.USE_IN_MEMORY_STORE;
    delete process.env.SKIP_DB_CONNECT;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
    const existing = await prisma.user.findUnique({ where: { phoneNumber: employerPhone } });
    if (existing) {
      await prisma.jobPost.deleteMany({ where: { employerId: existing.id } });
      await prisma.user.delete({ where: { id: existing.id } });
    }

    const cats = await prisma.jobCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    categoryId = cats[0].id;

    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber: employerPhone })
      .expect(200);
    const verRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber: employerPhone, code: otpRes.body.data.mockCode })
      .expect(200);
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber: employerPhone,
        verificationToken: verRes.body.data.verificationToken,
        name: '구인테스터',
        password: 'Password123!',
        roles: [UserRole.EMPLOYER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    employerToken = regRes.body.data.accessToken;
  });

  afterAll(async () => {
    const existing = await prisma.user.findUnique({ where: { phoneNumber: employerPhone } });
    if (existing) {
      await prisma.jobPost.deleteMany({ where: { employerId: existing.id } });
      await prisma.user.delete({ where: { id: existing.id } });
    }
    await app.close();
  });

  it('1. 2026년 최저임금(10,320원/시간) 미달 공고 등록 차단 (400 BELOW_MINIMUM_WAGE)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '최저임금 미달 테스트',
        categoryId,
        description: '8시간 근무에 5만원 일급 (시급 6,250원 -> 차단)',
        workDate: '2026-12-20',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        recruitCount: 1,
        wageType: WageType.DAILY,
        wageAmount: 50000,
        payDayRule: '당일 지급',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(400);

    expect(res.body.error.code).toBe('BELOW_MINIMUM_WAGE');
  });

  it('2. 정상 공고 등록 -> PostGIS 좌표 저장 -> 수정 -> 모집 마감 -> 취소 처리', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '강남역 브런치 카페 주말 서빙',
        categoryId,
        description: '홀 서빙 및 테이블 정리 업무입니다.',
        workDate: '2026-12-21',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        recruitCount: 2,
        wageType: WageType.DAILY,
        wageAmount: 120000,
        payDayRule: '당일 지급',
        payMethod: '계좌이체',
        mealProvided: true,
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);

    const jobId = createRes.body.data.id;
    expect(createRes.body.data.status).toBe(JobPostStatus.OPEN);
    expect(createRes.body.data.location.latitude).toBeCloseTo(37.5007, 3);

    // PostGIS geography 컬럼 저장 확인
    const geoCheck = await prisma.$queryRaw<Array<{ has_geo: boolean }>>`
      SELECT ("location" IS NOT NULL) AS has_geo
      FROM "job_locations"
      WHERE "job_post_id" = ${jobId}
    `;
    expect(geoCheck[0]?.has_geo).toBe(true);

    // 수정
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/jobs/${jobId}`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ wageAmount: 130000 })
      .expect(200);
    expect(patchRes.body.data.wageAmount).toBe(130000);

    // 모집 마감
    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/close`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);
    expect(closeRes.body.data.status).toBe(JobPostStatus.CLOSED);

    // 삭제(상태 CANCELED 전환)
    const delRes = await request(app.getHttpServer())
      .delete(`/api/v1/jobs/${jobId}`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);
    expect(delRes.body.data.status).toBe(JobPostStatus.CANCELED);
  });
});
