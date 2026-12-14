import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { EmployerType, UserRole, WageType, WorkerStatus } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('TASK-005 Worker & Employer Profiles (Real PostgreSQL/PostGIS)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const testPhone = '01081000005';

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
    await prisma.user.deleteMany({ where: { phoneNumber: testPhone } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { phoneNumber: testPhone } });
    await app.close();
  });

  it('saves and retrieves worker profile with PostGIS location, radius, categories, and employer profile', async () => {
    // 1. Categories
    const catRes = await request(app.getHttpServer()).get('/api/v1/categories').expect(200);
    expect(catRes.body.data.length).toBeGreaterThanOrEqual(6);
    const firstCatId = catRes.body.data[0].id;

    // 2. Register user in real PostgreSQL
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber: testPhone })
      .expect(200);

    const verRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber: testPhone, code: otpRes.body.data.mockCode })
      .expect(200);

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber: testPhone,
        verificationToken: verRes.body.data.verificationToken,
        name: '프로필테스터',
        password: 'Password123!',
        roles: [UserRole.WORKER, UserRole.EMPLOYER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    const token = regRes.body.data.accessToken;

    // 3. Update worker profile with 10km radius & Gangnam coordinates
    const workerPatch = await request(app.getHttpServer())
      .patch('/api/v1/workers/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        radiusKm: 10,
        status: WorkerStatus.ACTIVE,
        regionName: '서울 강남구',
        desiredWageType: WageType.DAILY,
        desiredWage: 130000,
        bio: '성실합니다',
        categoryIds: [firstCatId],
        availabilities: [{ dayOfWeek: 1, startTime: '09:00', endTime: '18:00' }],
        primaryLocation: {
          label: '거주지',
          address: '서울특별시 강남구 역삼동',
          latitude: 37.4979,
          longitude: 127.0276,
        },
      })
      .expect(200);

    expect(workerPatch.body.data.radiusKm).toBe(10);
    expect(workerPatch.body.data.categories).toHaveLength(1);
    expect(workerPatch.body.data.availabilities).toHaveLength(1);
    expect(workerPatch.body.data.locations[0].address).toBe('서울특별시 강남구 역삼동');

    // Verify PostGIS geography column was populated
    const rows = await prisma.$queryRaw<Array<{ has_geo: boolean }>>`
      SELECT ("location" IS NOT NULL) AS has_geo
      FROM "worker_locations"
      WHERE "id" = ${workerPatch.body.data.locations[0].id}
    `;
    expect(rows[0]?.has_geo).toBe(true);

    // 4. Update & read employer profile
    const empPatch = await request(app.getHttpServer())
      .patch('/api/v1/employers/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        employerType: EmployerType.SOLE_PROPRIETOR,
        businessName: '강남 테스트 카페',
        businessNumber: '123-45-67890',
        businessAddress: '서울특별시 강남구 테헤란로 100',
        businessPhone: '02-555-0000',
      })
      .expect(200);

    expect(empPatch.body.data.employerType).toBe(EmployerType.SOLE_PROPRIETOR);
    expect(empPatch.body.data.businessName).toBe('강남 테스트 카페');
    expect(empPatch.body.data.paymentConfirmRate).toBe(100);
  });
});
