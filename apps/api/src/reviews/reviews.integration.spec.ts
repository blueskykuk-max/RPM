import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, UserStatus, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-012 Mutual Reviews & Violation Reports (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000120',
    worker: '01081000121',
    outsider: '01081000122',
  };

  let employerToken: string;
  let workerToken: string;
  let outsiderToken: string;
  let workerId: string;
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
    return { token: regRes.body.data.accessToken as string, id: regRes.body.data.user.id as string };
  }

  async function cleanup() {
    const users = await prisma.user.findMany({
      where: { phoneNumber: { in: Object.values(phones) } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      await prisma.violationReport.deleteMany({ where: { reporterId: { in: ids } } });
      await prisma.review.deleteMany({ where: { authorId: { in: ids } } });
      await prisma.paymentRecord.deleteMany({ where: { payerId: { in: ids } } });
      await prisma.workRecord.deleteMany({ where: { employerId: { in: ids } } });
      await prisma.contract.deleteMany({ where: { employerId: { in: ids } } });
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

    employerToken = (await registerUser(phones.employer, '평가구인자', [UserRole.EMPLOYER])).token;
    const worker = await registerUser(phones.worker, '평가구직자', [UserRole.WORKER]);
    workerToken = worker.token;
    workerId = worker.id;
    outsiderToken = (await registerUser(phones.outsider, '무자격자', [UserRole.WORKER])).token;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('blocks unauthorized & duplicate reviews, updates average rating, and handles violation report/explanation/appeal without auto-suspension', async () => {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '상호평가 테스트 공고',
        categoryId,
        description: '평가 및 신고 테스트',
        workDate: '2026-12-27',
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

    const appRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobRes.body.data.id}/applications`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/applications/${appRes.body.data.id}/select`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);

    const contractRes = await request(app.getHttpServer())
      .post('/api/v1/contracts')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ selectionId: appRes.body.data.id })
      .expect(201);
    const contractId = contractRes.body.data.id;

    await request(app.getHttpServer())
      .post(`/api/v1/contracts/${contractId}/send`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ signatureData: 'EMP_SIG' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/contracts/${contractId}/sign`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ signatureData: 'WRK_SIG' })
      .expect(200);

    const items = [
      { itemCode: 'PUNCTUALITY', score: 5 },
      { itemCode: 'ATTITUDE', score: 5 },
      { itemCode: 'COMMUNICATION', score: 4 },
      { itemCode: 'QUALITY', score: 5 },
      { itemCode: 'SAFETY', score: 5 },
      { itemCode: 'REHIRE', score: 5 },
    ];

    // 1. 무자격 제3자 평가 차단
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${outsiderToken}`)
      .send({ contractId, items })
      .expect(403);

    // 2. 정상 평가 작성
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ contractId, items, comment: '매우 성실합니다' })
      .expect(201);

    // 3. 중복 평가 차단
    await request(app.getHttpServer())
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ contractId, items })
      .expect(409);

    // 4. 평균 평점 실시간 집계 확인
    const reviewsRes = await request(app.getHttpServer())
      .get(`/api/v1/users/${workerId}/reviews`)
      .expect(200);
    expect(reviewsRes.body.data.totalCount).toBe(1);
    expect(reviewsRes.body.data.averageRating).toBeCloseTo(4.83, 1);

    // 5. 계약불이행 신고 접수 -> 자동 제재 금지(ACTIVE 유지) + 소명 + 이의제기
    const vioRes = await request(app.getHttpServer())
      .post('/api/v1/violations')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        contractId,
        targetId: workerId,
        violationType: 'EARLY_LEAVE',
        description: '사전 협의 없는 조기 퇴근',
        evidences: [{ fileUrl: 'https://storage.rpm.local/ev1.png', mimeType: 'image/png' }],
      })
      .expect(201);
    expect(vioRes.body.data.status).toBe('RECEIVED');

    const workerAfterReport = await prisma.user.findUniqueOrThrow({ where: { id: workerId } });
    expect(workerAfterReport.status).toBe(UserStatus.ACTIVE);

    const expRes = await request(app.getHttpServer())
      .post(`/api/v1/violations/${vioRes.body.data.id}/explain`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ explanation: '현장 관리자와 구두 협의했습니다.' })
      .expect(200);
    expect(expRes.body.data.status).toBe('REVIEWING');

    const appealRes = await request(app.getHttpServer())
      .post(`/api/v1/violations/${vioRes.body.data.id}/appeal`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ appealContent: '추가 증빙 제출 및 이의제기합니다.' })
      .expect(200);
    expect(appealRes.body.data.status).toBe('APPEALED');
  });
});
