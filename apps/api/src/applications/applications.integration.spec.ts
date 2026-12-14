import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ApplicationStatus, JobPostStatus, UserRole, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-008 Applications, Schedule Overlap & Concurrent Selection Lock (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000080',
    worker1: '01081000081',
    worker2: '01081000082',
  };

  let employerToken: string;
  let worker1Token: string;
  let worker2Token: string;
  let categoryId: string;

  async function registerUser(phoneNumber: string, name: string, roles: UserRole[]) {
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(200);
    const verRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber, code: otpRes.body.data.mockCode })
      .expect(200);
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: verRes.body.data.verificationToken,
        name,
        password: 'Password123!',
        roles,
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);
    return regRes.body.data.accessToken as string;
  }

  async function cleanup() {
    const users = await prisma.user.findMany({
      where: { phoneNumber: { in: Object.values(phones) } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
      await prisma.auditLog.deleteMany({ where: { actorId: { in: ids } } });
      await prisma.workerSelection.deleteMany({ where: { workerId: { in: ids } } });
      await prisma.jobApplication.deleteMany({ where: { workerId: { in: ids } } });
      await prisma.jobPost.deleteMany({ where: { employerId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  }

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
    await cleanup();

    const cats = await prisma.jobCategory.findMany({ orderBy: { sortOrder: 'asc' } });
    categoryId = cats[0].id;

    employerToken = await registerUser(phones.employer, '선정구인자', [UserRole.EMPLOYER]);
    worker1Token = await registerUser(phones.worker1, '지원자1', [UserRole.WORKER]);
    worker2Token = await registerUser(phones.worker2, '지원자2', [UserRole.WORKER]);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('1. 시간대 중복 지원 차단(SCHEDULE_CONFLICT) 및 비겹침 동일 날짜 지원 허용', async () => {
    // 오전 공고 (09:00 ~ 13:00)
    const morningJob = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '오전 서빙 (09~13)',
        categoryId,
        description: '오전 근무 테스트',
        workDate: '2026-12-25',
        startTime: '09:00',
        endTime: '13:00',
        breakMinutes: 0,
        recruitCount: 1,
        wageType: WageType.HOURLY,
        wageAmount: 13000,
        payDayRule: '당일',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);

    // 겹치는 공고 (12:00 ~ 16:00)
    const overlapJob = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '점심 서빙 (12~16)',
        categoryId,
        description: '겹치는 시간대 테스트',
        workDate: '2026-12-25',
        startTime: '12:00',
        endTime: '16:00',
        breakMinutes: 0,
        recruitCount: 1,
        wageType: WageType.HOURLY,
        wageAmount: 13000,
        payDayRule: '당일',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);

    // 안 겹치는 저녁 공고 (14:00 ~ 18:00)
    const eveningJob = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '오후 서빙 (14~18)',
        categoryId,
        description: '안 겹치는 시간대 테스트',
        workDate: '2026-12-25',
        startTime: '14:00',
        endTime: '18:00',
        breakMinutes: 0,
        recruitCount: 1,
        wageType: WageType.HOURLY,
        wageAmount: 13000,
        payDayRule: '당일',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);

    // 오전 공고 정상 지원
    await request(app.getHttpServer())
      .post(`/api/v1/jobs/${morningJob.body.data.id}/applications`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ message: '오전 지원합니다' })
      .expect(201);

    // 동일 공고 중복 지원 차단
    const dupRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${morningJob.body.data.id}/applications`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({})
      .expect(409);
    expect(dupRes.body.error.code).toBe('ALREADY_APPLIED');

    // 시간대 겹치는 공고(12~16) 차단
    const conflictRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${overlapJob.body.data.id}/applications`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({})
      .expect(409);
    expect(conflictRes.body.error.code).toBe('SCHEDULE_CONFLICT');

    // 같은 날짜지만 안 겹치는 오후 공고(14~18)는 정상 지원 허용!
    await request(app.getHttpServer())
      .post(`/api/v1/jobs/${eveningJob.body.data.id}/applications`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ message: '오후도 가능합니다' })
      .expect(201);
  });

  it('2. 동시 선정 요청 시 FOR UPDATE 락으로 recruit_count 초과 방지 및 자동 마감·결원 재오픈 검증', async () => {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '동시성 락 테스트 공고 (1명 모집)',
        categoryId,
        description: '1명 모집 공고에 2명 동시 선정 경합 테스트',
        workDate: '2026-12-26',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        recruitCount: 1,
        wageType: WageType.DAILY,
        wageAmount: 130000,
        payDayRule: '당일',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);
    const jobId = jobRes.body.data.id;

    const app1Res = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/applications`)
      .set('Authorization', `Bearer ${worker1Token}`)
      .send({ message: '지원자1' })
      .expect(201);

    const app2Res = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobId}/applications`)
      .set('Authorization', `Bearer ${worker2Token}`)
      .send({ message: '지원자2' })
      .expect(201);

    // 지원 단계에서는 연락처 마스킹 확인
    const listBefore = await request(app.getHttpServer())
      .get(`/api/v1/jobs/${jobId}/applications`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);
    expect(listBefore.body.data[0].worker.phoneNumber).toContain('****');

    // 동시 선정 요청 (Promise.all) -> 정확히 1명만 200 성공, 1명은 409 RECRUIT_COUNT_EXCEEDED!
    const [res1, res2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/applications/${app1Res.body.data.id}/select`)
        .set('Authorization', `Bearer ${employerToken}`),
      request(app.getHttpServer())
        .post(`/api/v1/applications/${app2Res.body.data.id}/select`)
        .set('Authorization', `Bearer ${employerToken}`),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);

    const winnerAppId = res1.status === 200 ? app1Res.body.data.id : app2Res.body.data.id;
    const winnerToken = res1.status === 200 ? worker1Token : worker2Token;
    const loserAppId = res1.status === 200 ? app2Res.body.data.id : app1Res.body.data.id;

    // 공고 자동 마감 확인
    const jobAfterSelect = await request(app.getHttpServer())
      .get(`/api/v1/jobs/${jobId}`)
      .expect(200);
    expect(jobAfterSelect.body.data.status).toBe(JobPostStatus.CLOSED);

    // 선정된 작업자가 지원 취소 -> 결원 발생으로 공고 자동 재오픈(OPEN) -> 다른 지원자 추가 선정 가능!
    await request(app.getHttpServer())
      .post(`/api/v1/applications/${winnerAppId}/cancel`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .expect(200);

    const jobAfterCancel = await request(app.getHttpServer())
      .get(`/api/v1/jobs/${jobId}`)
      .expect(200);
    expect(jobAfterCancel.body.data.status).toBe(JobPostStatus.OPEN);

    const reselectRes = await request(app.getHttpServer())
      .post(`/api/v1/applications/${loserAppId}/select`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);
    expect(reselectRes.body.data.application.status).toBe(ApplicationStatus.SELECTED);
    expect(reselectRes.body.data.jobAutoClosed).toBe(true);
  });
});
