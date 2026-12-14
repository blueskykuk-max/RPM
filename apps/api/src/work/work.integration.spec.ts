import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, WageType, WorkRecordStatus } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-010 Work Records Cross-Confirmation & Mismatch Dispute Transition (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000100',
    worker: '01081000101',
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

  async function createSignedContractAndWorkRecord(workDate: string) {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: `근무확인 테스트 (${workDate})`,
        categoryId,
        description: '근무 완료 교차 확인 테스트',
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

    const workRes = await request(app.getHttpServer())
      .post('/api/v1/work-records')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ contractId })
      .expect(201);

    return workRes.body.data.id as string;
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

    employerToken = await registerUser(phones.employer, '근무구인자', [UserRole.EMPLOYER]);
    workerToken = await registerUser(phones.worker, '근무구직자', [UserRole.WORKER]);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('1. 양측 근무 완료 확인 일치 시 CONFIRM_PENDING -> COMPLETED 처리', async () => {
    const workId = await createSignedContractAndWorkRecord('2026-12-28');

    const first = await request(app.getHttpServer())
      .post(`/api/v1/work-records/${workId}/confirm`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ isCompleted: true, actualMinutes: 480, extraMinutes: 0 })
      .expect(200);
    expect(first.body.data.workRecord.status).toBe(WorkRecordStatus.CONFIRM_PENDING);

    const second = await request(app.getHttpServer())
      .post(`/api/v1/work-records/${workId}/confirm`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ isCompleted: true, actualMinutes: 480, extraMinutes: 0 })
      .expect(200);
    expect(second.body.data.workRecord.status).toBe(WorkRecordStatus.COMPLETED);
    expect(second.body.data.disputeCase).toBeNull();
  });

  it('2. 양측 실근무시간/추가근무 불일치 시 자동으로 DISPUTE_REVIEW 및 분쟁 케이스 생성', async () => {
    const workId = await createSignedContractAndWorkRecord('2026-12-29');

    await request(app.getHttpServer())
      .post(`/api/v1/work-records/${workId}/confirm`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ isCompleted: true, actualMinutes: 480, extraMinutes: 0 })
      .expect(200);

    const mismatch = await request(app.getHttpServer())
      .post(`/api/v1/work-records/${workId}/confirm`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ isCompleted: true, actualMinutes: 480, extraMinutes: 60, memo: '1시간 연장 근무' })
      .expect(200);

    expect(mismatch.body.data.workRecord.status).toBe(WorkRecordStatus.DISPUTE_REVIEW);
    expect(mismatch.body.data.disputeCase).toBeDefined();
    expect(mismatch.body.data.disputeCase.category).toBe('WORK_MISMATCH');
  });
});
