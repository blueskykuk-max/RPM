import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole } from '@rpm/shared';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../main';
import { PrismaService } from '../prisma/prisma.service';

describe('Social Login with Mandatory Phone OTP Verification (Real PostgreSQL)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const socialPhone = '01081000199';
  const socialId = 'kakao_social_test_199';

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
    await prisma.user.deleteMany({
      where: { OR: [{ phoneNumber: socialPhone }, { socialId }] },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { OR: [{ phoneNumber: socialPhone }, { socialId }] },
    });
    await app.close();
  });

  it('requires phone OTP verification for new social users and logs in directly on subsequent social logins', async () => {
    // 1. 최초 카카오 소셜 로그인 -> NEEDS_PHONE_VERIFICATION 반환
    const firstSocial = await request(app.getHttpServer())
      .post('/api/v1/auth/social/kakao')
      .send({
        authorizationCode: 'kakao-code-199',
        mockProfile: { socialId, name: '김카카오', email: 'test199@kakao.com' },
      })
      .expect(200);

    expect(firstSocial.body.data.status).toBe('NEEDS_PHONE_VERIFICATION');
    expect(firstSocial.body.data.requiresPhoneVerification).toBe(true);
    const socialSignupToken = firstSocial.body.data.socialSignupToken;
    expect(socialSignupToken).toBeDefined();

    // 2. 휴대폰 OTP 미인증 토큰으로 가입 시도 -> 400 INVALID_VERIFICATION_TOKEN 차단
    const unverifiedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/social/complete-registration')
      .send({
        socialSignupToken,
        phoneNumber: socialPhone,
        verificationToken: 'fake-token',
        name: '김카카오',
        roles: [UserRole.WORKER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(400);
    expect(unverifiedRes.body.error.code).toBe('INVALID_VERIFICATION_TOKEN');

    // 3. 휴대폰 OTP 발송 & 검증 후 소셜 회원가입 완료
    const otpRes = await request(app.getHttpServer())
      .post('/api/v1/auth/send-otp')
      .send({ phoneNumber: socialPhone })
      .expect(200);
    const verRes = await request(app.getHttpServer())
      .post('/api/v1/auth/verify-otp')
      .send({ phoneNumber: socialPhone, code: otpRes.body.data.mockCode })
      .expect(200);

    const completeRes = await request(app.getHttpServer())
      .post('/api/v1/auth/social/complete-registration')
      .send({
        socialSignupToken,
        phoneNumber: socialPhone,
        verificationToken: verRes.body.data.verificationToken,
        name: '김카카오',
        roles: [UserRole.WORKER],
        consents: { termsOfService: true, privacyPolicy: true, locationService: true },
      })
      .expect(201);

    expect(completeRes.body.data.user.isVerified).toBe(true);
    expect(completeRes.body.data.user.phoneNumber).toBe(socialPhone);
    expect(completeRes.body.data.accessToken).toBeDefined();

    // 4. 동일 카카오 계정으로 재로그인 시 휴대폰 인증 없이 즉시 LOGGED_IN + 토큰 발급
    const secondSocial = await request(app.getHttpServer())
      .post('/api/v1/auth/social/kakao')
      .send({
        authorizationCode: 'kakao-code-199-again',
        mockProfile: { socialId, name: '김카카오', email: 'test199@kakao.com' },
      })
      .expect(200);

    expect(secondSocial.body.data.status).toBe('LOGGED_IN');
    expect(secondSocial.body.data.requiresPhoneVerification).toBe(false);
    expect(secondSocial.body.data.accessToken).toBeDefined();
  });

  it('executes full OAuth 2.0 authorize -> callback -> one-time exchange flow for Kakao', async () => {
    const prevClientId = process.env.KAKAO_CLIENT_ID;
    process.env.KAKAO_CLIENT_ID = 'test-kakao-client-id';

    const originalFetch = global.fetch;
    global.fetch = jest.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('kauth.kakao.com/oauth/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-kakao-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('kapi.kakao.com/v2/user/me')) {
        return new Response(
          JSON.stringify({
            id: 9988776655,
            kakao_account: {
              email: 'realoauth@kakao.com',
              profile: { nickname: '실제카카오유저' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return originalFetch(input);
    }) as typeof fetch;

    try {
      // 1. OAuth 설정 상태 조회 -> kakao configured === true
      const providersRes = await request(app.getHttpServer())
        .get('/api/v1/auth/oauth/providers')
        .expect(200);
      expect(providersRes.body.data.kakao.configured).toBe(true);
      expect(providersRes.body.data.kakao.callbackUrl).toContain('/api/v1/auth/oauth/kakao/callback');

      // 2. OAuth authorize -> 302 카카오 공식 인가 URL로 리다이렉트
      const authRes = await request(app.getHttpServer())
        .get('/api/v1/auth/oauth/kakao/authorize?frontendOrigin=http://localhost:3000')
        .expect(302);
      const location = authRes.headers.location as string;
      expect(location).toContain('https://kauth.kakao.com/oauth/authorize?');
      const state = new URL(location).searchParams.get('state');
      expect(state).toBeTruthy();

      // 3. OAuth callback -> 302 프론트엔드 콜백 URL(exchangeCode 포함)로 리다이렉트
      const cbRes = await request(app.getHttpServer())
        .get(`/api/v1/auth/oauth/kakao/callback?code=real-auth-code&state=${state}`)
        .expect(302);
      const cbLocation = cbRes.headers.location as string;
      expect(cbLocation).toContain('http://localhost:3000/auth/oauth/callback?exchangeCode=');
      const exchangeCode = new URL(cbLocation).searchParams.get('exchangeCode');
      expect(exchangeCode).toBeTruthy();

      // 4. 1회성 exchangeCode 교환 -> 신규 회원이므로 NEEDS_PHONE_VERIFICATION 반환
      const exchangeRes = await request(app.getHttpServer())
        .post('/api/v1/auth/oauth/exchange')
        .send({ exchangeCode })
        .expect(200);
      expect(exchangeRes.body.data.status).toBe('NEEDS_PHONE_VERIFICATION');
      expect(exchangeRes.body.data.provider).toBe('kakao');
      expect(exchangeRes.body.data.profile.name).toBe('실제카카오유저');
      expect(exchangeRes.body.data.socialSignupToken).toBeTruthy();

      // 5. 동일 exchangeCode 재사용 시 400 차단 (1회성 검증)
      const replayRes = await request(app.getHttpServer())
        .post('/api/v1/auth/oauth/exchange')
        .send({ exchangeCode })
        .expect(400);
      expect(replayRes.body.error.code).toBe('INVALID_OAUTH_EXCHANGE_CODE');
    } finally {
      global.fetch = originalFetch;
      if (prevClientId === undefined) {
        delete process.env.KAKAO_CLIENT_ID;
      } else {
        process.env.KAKAO_CLIENT_ID = prevClientId;
      }
    }
  });

  it('verifies Google Identity Services ID token and prompts phone verification for new Google users', async () => {
    const prevGoogleClientId = process.env.GOOGLE_CLIENT_ID;
    process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

    const originalFetch = global.fetch;
    global.fetch = jest.fn(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('oauth2.googleapis.com/tokeninfo')) {
        return new Response(
          JSON.stringify({
            sub: 'google_gis_sub_777',
            aud: 'test-google-client-id.apps.googleusercontent.com',
            email: 'gisuser@gmail.com',
            name: '홍길동',
            email_verified: 'true',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return originalFetch(input);
    }) as typeof fetch;

    try {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/oauth/google/id-token')
        .send({ idToken: 'mock-gis-id-token-jwt' })
        .expect(200);

      expect(res.body.data.status).toBe('NEEDS_PHONE_VERIFICATION');
      expect(res.body.data.provider).toBe('google');
      expect(res.body.data.profile.name).toBe('홍길동');
      expect(res.body.data.socialSignupToken).toBeTruthy();
    } finally {
      global.fetch = originalFetch;
      if (prevGoogleClientId === undefined) {
        delete process.env.GOOGLE_CLIENT_ID;
      } else {
        process.env.GOOGLE_CLIENT_ID = prevGoogleClientId;
      }
    }
  });
});
