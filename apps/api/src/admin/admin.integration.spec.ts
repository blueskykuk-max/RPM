import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, UserStatus, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-014 Admin Operations, Suspension Trade Block & Contract Audit Log (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000140',
    worker: '01081000141',
  };

  let adminToken: string;
  let employerToken: string;
  let employerId: string;
  let workerToken: string;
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

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@rpm.local', password: 'Admin1234!' })
      .expect(200);
    adminToken = adminLogin.body.data.accessToken;

    const emp = await registerUser(phones.employer, '관리대상구인자', [UserRole.EMPLOYER]);
    employerToken = emp.token;
    employerId = emp.id;

    workerToken = (await registerUser(phones.worker, '관리대상구직자', [UserRole.WORKER])).token;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('enforces suspension trade block, requires reason & records admin_logs on contract view, and serves dashboard stats', async () => {
    // 1. 공고 -> 지원 -> 선정 -> 계약 생성
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '관리자 감사 테스트 공고',
        categoryId,
        description: '계약 열람 감사 로그 테스트',
        workDate: '2026-12-29',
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

    // 2. 관리자 계약서 열람 시 사유 미입력 -> 400 REASON_REQUIRED 차단
    const noReasonRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/contracts/${contractId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);
    expect(noReasonRes.body.error.code).toBe('REASON_REQUIRED');

    // 3. 열람 사유 입력 후 정상 열람 + admin_logs 기록 확인
    await request(app.getHttpServer())
      .get(`/api/v1/admin/contracts/${contractId}?reason=${encodeURIComponent('분쟁 조사 목적 열람')}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const contractViewLog = await prisma.adminLog.findFirst({
      where: { action: 'CONTRACT_VIEWED', targetId: contractId },
    });
    expect(contractViewLog).toBeDefined();
    expect(contractViewLog?.reason).toBe('분쟁 조사 목적 열람');

    // 4. 관리자가 회원 정지(SUSPENDED) 처리 -> 정지된 회원의 거래 API(신규 공고 등록) 즉시 403 차단
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/users/${employerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: UserStatus.SUSPENDED, reason: '허위 구인 신고 확인' })
      .expect(200);

    const blockedJob = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '정지계정 등록 시도',
        categoryId,
        description: '차단되어야 함',
        workDate: '2026-12-30',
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
      .expect(403);
    expect(blockedJob.body.error.code).toBe('ACCOUNT_SUSPENDED');

    // 5. 대시보드 통계 조회
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(dashRes.body.data.totalUsers).toBeGreaterThanOrEqual(2);
  });
});
