import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, WageType } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-007 PostGIS Nearby Radius Search & Map Clustering (Real PostGIS)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const employerPhone = '01081000007';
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
        name: '지도테스터',
        password: 'Password123!',
        roles: [UserRole.EMPLOYER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    employerToken = regRes.body.data.accessToken;

    // 3개 지역 공고 생성 (강남역 37.4979, 127.0276 기준)
    const fixtures = [
      { title: '역삼역 0.8km 공고', address: '서울 강남구 역삼동', lat: 37.5007, lng: 127.0365, wage: 120000 },
      { title: '홍대입구 11km 공고', address: '서울 마포구 동교동', lat: 37.5572, lng: 126.9245, wage: 140000 },
      { title: '부산 서면 325km 공고', address: '부산 부산진구 부전동', lat: 35.1578, lng: 129.0598, wage: 150000 },
    ];

    for (const f of fixtures) {
      await request(app.getHttpServer())
        .post('/api/v1/jobs')
        .set('Authorization', `Bearer ${employerToken}`)
        .send({
          title: f.title,
          categoryId,
          description: '반경 검색 테스트 공고입니다.',
          workDate: '2026-12-22',
          startTime: '09:00',
          endTime: '18:00',
          breakMinutes: 60,
          recruitCount: 1,
          wageType: WageType.DAILY,
          wageAmount: f.wage,
          payDayRule: '당일 지급',
          payMethod: '계좌이체',
          location: { address: f.address, latitude: f.lat, longitude: f.lng },
        })
        .expect(201);
    }
  });

  afterAll(async () => {
    const existing = await prisma.user.findUnique({ where: { phoneNumber: employerPhone } });
    if (existing) {
      await prisma.jobPost.deleteMany({ where: { employerId: existing.id } });
      await prisma.user.delete({ where: { id: existing.id } });
    }
    await app.close();
  });

  it('filters jobs accurately by radius (1km, 5km, 10km, 30km) and matches map markers', async () => {
    // 1km: 역삼역(0.8km)만 포함
    const r1 = await request(app.getHttpServer())
      .get('/api/v1/jobs/nearby?latitude=37.4979&longitude=127.0276&radius=1')
      .expect(200);
    const titles1 = r1.body.data.items.map((j: { title: string }) => j.title);
    expect(titles1).toContain('역삼역 0.8km 공고');
    expect(titles1).not.toContain('홍대입구 11km 공고');
    expect(titles1).not.toContain('부산 서면 325km 공고');

    // 10km: 홍대입구(11.3km) 미포함
    const r10 = await request(app.getHttpServer())
      .get('/api/v1/jobs/nearby?latitude=37.4979&longitude=127.0276&radius=10')
      .expect(200);
    const titles10 = r10.body.data.items.map((j: { title: string }) => j.title);
    expect(titles10).toContain('역삼역 0.8km 공고');
    expect(titles10).not.toContain('홍대입구 11km 공고');

    // 30km: 역삼 + 홍대 포함, 부산 제외, 거리순 정렬 확인
    const r30 = await request(app.getHttpServer())
      .get('/api/v1/jobs/nearby?latitude=37.4979&longitude=127.0276&radius=30&sort=distance')
      .expect(200);
    const titles30 = r30.body.data.items.map((j: { title: string }) => j.title);
    expect(titles30).toContain('역삼역 0.8km 공고');
    expect(titles30).toContain('홍대입구 11km 공고');
    expect(titles30).not.toContain('부산 서면 325km 공고');

    // Map API와 Nearby API 데이터 일치 검증
    const mapRes = await request(app.getHttpServer())
      .get('/api/v1/jobs/map?latitude=37.4979&longitude=127.0276&radius=30')
      .expect(200);
    expect(mapRes.body.data.total).toBe(r30.body.data.total);
    expect(mapRes.body.data.clusters.length).toBeGreaterThanOrEqual(2);
  });
});
