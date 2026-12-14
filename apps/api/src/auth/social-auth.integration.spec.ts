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
});
