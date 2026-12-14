import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, UserStatus } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { RedisService } from '../redis/redis.service';
import { AUTH_REPOSITORY, InMemoryAuthRepository } from './repositories/auth.repository';

describe('TASK-003 Auth, OTP, Role Switching & Account Status Integration', () => {
  let app: INestApplication;
  let redis: RedisService;
  let repo: InMemoryAuthRepository;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.SKIP_DB_CONNECT = 'true';
    process.env.USE_IN_MEMORY_STORE = 'true';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await configureApp(app);
    await app.init();

    redis = app.get(RedisService);
    repo = app.get(AUTH_REPOSITORY);
  });

  beforeEach(() => {
    redis.clearMemoryStore();
    repo.reset();
  });

  afterAll(async () => {
    await app.close();
  });

  async function verifyPhone(phoneNumber: string): Promise<string> {
    const sendRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(200);

    const code = sendRes.body.data.mockCode;
    const verifyRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber, code })
      .expect(200);

    return verifyRes.body.data.verificationToken;
  }

  it('1. 정상 OTP 발송/검증 -> 회원가입 -> 로그인 -> 내 정보 조회 -> 역할 전환', async () => {
    const phoneNumber = '01011112222';
    const verificationToken = await verifyPhone(phoneNumber);

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken,
        name: '홍길동',
        password: 'Password123!',
        roles: [UserRole.WORKER],
        consents: {
          termsOfService: true,
          privacyPolicy: true,
          locationService: true,
          marketing: false,
        },
      })
      .expect(201);

    expect(regRes.body.success).toBe(true);
    expect(regRes.body.data.user.activeRole).toBe(UserRole.WORKER);
    expect(regRes.body.data.user.roles).toEqual([UserRole.WORKER]);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ phoneNumber, password: 'Password123!' })
      .expect(200);

    const { accessToken, refreshToken } = loginRes.body.data;
    expect(accessToken).toBeDefined();
    expect(refreshToken).toBeDefined();

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.data.name).toBe('홍길동');

    // 역할 추가 및 구인자 모드로 전환
    const switchRes = await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ addRole: UserRole.EMPLOYER, activeRole: UserRole.EMPLOYER })
      .expect(200);

    expect(switchRes.body.data.activeRole).toBe(UserRole.EMPLOYER);
    expect(switchRes.body.data.roles).toEqual(
      expect.arrayContaining([UserRole.WORKER, UserRole.EMPLOYER]),
    );
  });

  it('2. OTP 재발송 30초 제한 검증 (429 OTP_RESEND_COOLDOWN)', async () => {
    const phoneNumber = '01022223333';
    await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(200);

    const secondRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(429);

    expect(secondRes.body.error.code).toBe('OTP_RESEND_COOLDOWN');
  });

  it('3. 만료 또는 미발송 OTP 검증 실패 (400 OTP_EXPIRED)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber: '01033334444', code: '000000' })
      .expect(400);

    expect(res.body.error.code).toBe('OTP_EXPIRED');
  });

  it('4. OTP 5회 오류 시 잠금 처리 (429 OTP_LOCKED)', async () => {
    const phoneNumber = '01044445555';
    const sendRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(200);

    const wrongCode = sendRes.body.data.mockCode === '999999' ? '888888' : '999999';

    for (let i = 0; i < 4; i++) {
      const failRes = await request(app.getHttpServer())
        .post('/api/v1/auth/verify-otp')
        .send({ phoneNumber, code: wrongCode })
        .expect(400);
      expect(failRes.body.error.code).toBe('OTP_INVALID');
    }

    const fifthRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber, code: wrongCode })
      .expect(429);
    expect(fifthRes.body.error.code).toBe('OTP_LOCKED');

    // 잠금 상태에서 재발송 시도도 차단
    const lockedSend = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber })
      .expect(429);
    expect(lockedSend.body.error.code).toBe('OTP_LOCKED');
  });

  it('5. 중복 휴대폰 번호 가입 차단 (409 DUPLICATE_PHONE_NUMBER)', async () => {
    const phoneNumber = '01055556666';
    const token1 = await verifyPhone(phoneNumber);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: token1,
        name: '김일용',
        password: 'Password123!',
        roles: [UserRole.WORKER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    const token2 = await verifyPhone(phoneNumber);
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: token2,
        name: '중복가입',
        password: 'Password123!',
        roles: [UserRole.EMPLOYER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(409);

    expect(dupRes.body.error.code).toBe('DUPLICATE_PHONE_NUMBER');
  });

  it('6. Refresh Token 재발급 및 로그아웃 후 기존 세션 차단', async () => {
    const phoneNumber = '01066667777';
    const token = await verifyPhone(phoneNumber);

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: token,
        name: '이갱신',
        password: 'Password123!',
        roles: [UserRole.WORKER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: regRes.body.data.refreshToken })
      .expect(200);

    expect(refreshRes.body.data.accessToken).toBeDefined();
    expect(refreshRes.body.data.refreshToken).toBeDefined();

    // 로그아웃
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${refreshRes.body.data.accessToken}`)
      .expect(200);

    // 로그아웃된 Refresh Token 재사용 시 차단
    const revokedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshRes.body.data.refreshToken })
      .expect(401);

    expect(revokedRes.body.error.code).toBe('SESSION_REVOKED');
  });

  it('7. 정지 계정(SUSPENDED) 거래/변경 요청 차단 Guard (403 ACCOUNT_SUSPENDED)', async () => {
    const phoneNumber = '01077778888';
    const token = await verifyPhone(phoneNumber);

    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        phoneNumber,
        verificationToken: token,
        name: '박정지',
        password: 'Password123!',
        roles: [UserRole.WORKER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    const userId = regRes.body.data.user.id;
    const accessToken = regRes.body.data.accessToken;

    await repo.updateUser(userId, { status: UserStatus.SUSPENDED });

    const blockedRes = await request(app.getHttpServer())
      .patch('/api/v1/users/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ activeRole: UserRole.EMPLOYER })
      .expect(403);

    expect(blockedRes.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('8. 관리자 전용 로그인 및 관리자 세션 검증', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({ email: 'admin@rpm.local', password: 'Admin1234!' })
      .expect(200);

    expect(loginRes.body.data.admin.role).toBe('SUPER_ADMIN');
    const adminToken = loginRes.body.data.accessToken;

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(meRes.body.data.email).toBe('admin@rpm.local');
  });

  it('9. 소셜 로그인 연동 뼈대 호출 확인', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/social/kakao')
      .send({ authorizationCode: 'sample-kakao-code' })
      .expect(200);

    expect(res.body.data.provider).toBe('kakao');
    expect(res.body.data.requiresPhoneVerification).toBe(true);
  });
});
