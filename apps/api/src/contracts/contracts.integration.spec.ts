import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ContractStatus, UserRole, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-009 Electronic Contracts, SHA-256 Integrity, PDF & Amendment (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const phones = {
    employer: '01081000090',
    worker: '01081000091',
    outsider: '01081000092',
  };

  let employerToken: string;
  let workerToken: string;
  let outsiderToken: string;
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

    employerToken = await registerUser(phones.employer, '계약구인자', [UserRole.EMPLOYER]);
    workerToken = await registerUser(phones.worker, '계약구직자', [UserRole.WORKER]);
    outsiderToken = await registerUser(phones.outsider, '제삼자', [UserRole.WORKER]);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  it('creates, sends, signs contract, verifies SHA-256 & PDF download, and creates immutable amended version', async () => {
    const jobRes = await request(app.getHttpServer())
      .post('/api/v1/jobs')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({
        title: '전자계약 테스트 공고',
        categoryId,
        description: '전자계약 체결 및 PDF 생성 테스트',
        workDate: '2026-12-27',
        startTime: '09:00',
        endTime: '18:00',
        breakMinutes: 60,
        recruitCount: 1,
        wageType: WageType.DAILY,
        wageAmount: 130000,
        payDayRule: '당일 지급',
        payMethod: '계좌이체',
        location: { address: '서울 강남구 역삼동' },
      })
      .expect(201);

    const appRes = await request(app.getHttpServer())
      .post(`/api/v1/jobs/${jobRes.body.data.id}/applications`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ message: '지원합니다' })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/applications/${appRes.body.data.id}/select`)
      .set('Authorization', `Bearer ${employerToken}`)
      .expect(200);

    // 1. 계약서 작성
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/contracts')
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ selectionId: appRes.body.data.id, specialTerms: '안전수칙 준수' })
      .expect(201);

    const contractId = createRes.body.data.id;
    const v1Hash = createRes.body.data.versions[0].contentHash;
    expect(v1Hash).toHaveLength(64);
    expect(createRes.body.data.status).toBe(ContractStatus.DRAFT);

    // 제3자 접근 차단
    await request(app.getHttpServer())
      .get(`/api/v1/contracts/${contractId}`)
      .set('Authorization', `Bearer ${outsiderToken}`)
      .expect(403);

    // 2. 구인자 선행 서명 및 발송
    const sendRes = await request(app.getHttpServer())
      .post(`/api/v1/contracts/${contractId}/send`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ signatureData: 'data:image/png;base64,EMPLOYER_SIG', deviceInfo: 'Jest' })
      .expect(200);
    expect(sendRes.body.data.status).toBe(ContractStatus.SENT);

    // 3. 구직자 전자서명 -> SIGNED + 불변 PDF 생성
    const signRes = await request(app.getHttpServer())
      .post(`/api/v1/contracts/${contractId}/sign`)
      .set('Authorization', `Bearer ${workerToken}`)
      .send({ signatureData: 'data:image/png;base64,WORKER_SIG', deviceInfo: 'Jest' })
      .expect(200);

    expect(signRes.body.data.status).toBe(ContractStatus.SIGNED);
    expect(signRes.body.data.documents).toHaveLength(1);
    const pdfHash = signRes.body.data.documents[0].fileHash;

    // 4. PDF 다운로드 및 바이너리 검증
    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/contracts/${contractId}/document`)
      .set('Authorization', `Bearer ${workerToken}`)
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['x-contract-file-sha256']).toBe(pdfHash);
    expect(Buffer.from(pdfRes.body).toString('utf-8')).toContain('%PDF-1.4');

    // 5. 변경계약 -> v1 불변 유지 + v2 생성
    const amendRes = await request(app.getHttpServer())
      .post(`/api/v1/contracts/${contractId}/amend`)
      .set('Authorization', `Bearer ${employerToken}`)
      .send({ amendReason: '급여 인상 합의', wageAmount: 150000 })
      .expect(200);

    expect(amendRes.body.data.currentVersion).toBe(2);
    expect(amendRes.body.data.status).toBe(ContractStatus.AMENDED);
    expect(amendRes.body.data.versions).toHaveLength(2);
    expect(amendRes.body.data.versions[1].contentHash).toBe(v1Hash);
    expect(amendRes.body.data.versions[0].contentHash).not.toBe(v1Hash);
  });
});
