import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PaymentStatus, UserRole, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-011 Direct Payment Registration, Confirmation & Dispute (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000110',
    worker: '01081000111',
  };

  let employerToken: string;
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
    return regRes.body.data.accessToken as string;
  }

  async function cleanup() {
    const users = await prisma.user.findMany({
      where: { phoneNumber: { in: Object.values(phones) } },
      select: { id: true },
    });
    const ids = users.map((u) => u.id);
    if (ids.length > 0) {
      const contracts = await prisma.contract.findMany({
        where: { employerId: { in: ids } },
        select: { id: true },
      });
      const cIds = contracts.map((c) => c.id);
      if (cIds.length > 0) {
        await prisma.disputeCase.deleteMany({ where: { contractId: { in: cIds } } });
      }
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

  async function createSignedContractAndGetPaymentId(workDate: string) {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: `급여확인 테스트 (${workDate})`,
        categoryId,
        description: '직접 급여 지급 및 수령 확인 테스트',
        workDate,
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

    const payment = await prisma.paymentRecord.findUniqueOrThrow({ where: { contractId } });
    return payment.id;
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

    employerToken = await registerUser(phones.employer, '급여구인자', [UserRole.EMPLOYER]);
    workerToken = await registerUser(phones.worker, '급여구직자', [UserRole.WORKER]);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('1. 정산 계좌 열람(audit_logs) -> 급여 지급 등록 -> 수령 확인(CONFIRMED)', async () => {
    const paymentId = await createSignedContractAndGetPaymentId('2026-12-30');

    // 정산 계좌 안전 열람 + audit_logs 검증
    const accRes = await request(app.getHttpServer())
      .get(`/api/v1/payments/${paymentId}/account`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);
    expect(accRes.body.data.auditLogged).toBe(true);

    const auditCount = await prisma.auditLog.count({
      where: { resourceId: paymentId, action: 'SETTLEMENT_ACCOUNT_VIEWED' },
    });
    expect(auditCount).toBe(1);

    // 급여 지급 등록
    const regRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/${paymentId}/register`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ amount: 130000, payMethod: '계좌이체', memo: '입금 완료' })
      .expect(200);
    expect(regRes.body.data.status).toBe(PaymentStatus.CONFIRM_PENDING);

    // 구직자 수령 확인
    const confRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/${paymentId}/confirm`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ isReceived: true, memo: '확인 완료' })
      .expect(200);
    expect(confRes.body.data.status).toBe(PaymentStatus.CONFIRMED);
  });

  it('2. 급여 미지급 이의제기 및 증빙 접수 -> DISPUTED 및 dispute_cases(PAYMENT) 생성', async () => {
    const paymentId = await createSignedContractAndGetPaymentId('2026-12-31');

    const dispRes = await request(app.getHttpServer())
      .post(`/api/v1/payments/${paymentId}/dispute`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({
        reason: '약정일 경과 미입금',
        evidenceUrl: 'https://storage.rpm.local/evidences/receipt.png',
      })
      .expect(200);

    expect(dispRes.body.data.paymentRecord.status).toBe(PaymentStatus.DISPUTED);
    expect(dispRes.body.data.disputeCase.category).toBe('PAYMENT');
  });
});
