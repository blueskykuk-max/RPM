import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UserRole, registerSchema, sendOtpSchema, verifyOtpSchema } from '../index';

describe('@rpm/shared auth schemas', () => {
  it('validates Korean mobile phone numbers for OTP', () => {
    assert.equal(sendOtpSchema.safeParse({ phoneNumber: '01012345678' }).success, true);
    assert.equal(sendOtpSchema.safeParse({ phoneNumber: '010-1234-5678' }).success, false);
    assert.equal(sendOtpSchema.safeParse({ phoneNumber: '0212345678' }).success, false);
  });

  it('validates 6-digit OTP code', () => {
    assert.equal(verifyOtpSchema.safeParse({ phoneNumber: '01012345678', code: '123456' }).success, true);
    assert.equal(verifyOtpSchema.safeParse({ phoneNumber: '01012345678', code: '12345' }).success, false);
  });

  it('requires mandatory consents for registration', () => {
    const valid = registerSchema.safeParse({
      phoneNumber: '01012345678',
      verificationToken: 'verif-token-123',
      name: '홍길동',
      password: 'Password123!',
      roles: [UserRole.WORKER],
      consents: {
        termsOfService: true,
        privacyPolicy: true,
        locationService: true,
        marketing: false,
      },
    });
    assert.equal(valid.success, true);

    const missingConsent = registerSchema.safeParse({
      phoneNumber: '01012345678',
      verificationToken: 'verif-token-123',
      name: '홍길동',
      password: 'Password123!',
      roles: [UserRole.WORKER],
      consents: {
        termsOfService: true,
        privacyPolicy: false,
        locationService: true,
        marketing: false,
      },
    });
    assert.equal(missingConsent.success, false);
  });
});
