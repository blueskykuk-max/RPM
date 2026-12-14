import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import { RedisService } from '../../redis/redis.service';

export interface SendOtpResult {
  phoneNumber: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  /** Mock 환경에서만 개발·테스트 편의를 위해 반환 */
  mockCode?: string;
}

export interface VerifyOtpResult {
  verified: boolean;
  verificationToken: string;
  expiresInSeconds: number;
}

export interface VerificationProvider {
  sendOtp(phoneNumber: string): Promise<SendOtpResult>;
  verifyOtp(phoneNumber: string, code: string): Promise<VerifyOtpResult>;
  consumeVerificationToken(phoneNumber: string, token: string): Promise<boolean>;
}

export const VERIFICATION_PROVIDER = Symbol('VERIFICATION_PROVIDER');

export const OTP_TTL_SECONDS = 180; // 3분
export const OTP_RESEND_COOLDOWN_SECONDS = 30; // 30초
export const OTP_MAX_ATTEMPTS = 5; // 5회 실패 시 잠금
export const OTP_LOCK_SECONDS = 600; // 10분 잠금
export const VERIFICATION_TOKEN_TTL_SECONDS = 600; // 인증 완료 토큰 10분 유효

@Injectable()
export class MockVerificationProvider implements VerificationProvider {
  constructor(private readonly redis: RedisService) {}

  private otpKey(phone: string) {
    return `otp:code:${phone}`;
  }
  private cooldownKey(phone: string) {
    return `otp:cooldown:${phone}`;
  }
  private attemptsKey(phone: string) {
    return `otp:attempts:${phone}`;
  }
  private lockKey(phone: string) {
    return `otp:lock:${phone}`;
  }
  private verifiedTokenKey(phone: string) {
    return `otp:verified:${phone}`;
  }

  async sendOtp(phoneNumber: string): Promise<SendOtpResult> {
    const lockTtl = await this.redis.ttl(this.lockKey(phoneNumber));
    if (lockTtl > 0) {
      throw new HttpException(
        {
          code: 'OTP_LOCKED',
          message: `인증 실패 횟수 초과로 잠금 상태입니다. ${lockTtl}초 후 다시 시도해 주세요.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const cooldownTtl = await this.redis.ttl(this.cooldownKey(phoneNumber));
    if (cooldownTtl > 0) {
      throw new HttpException(
        {
          code: 'OTP_RESEND_COOLDOWN',
          message: `인증번호 재발송은 ${cooldownTtl}초 후에 가능합니다.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const code = String(randomInt(100000, 1000000));
    await this.redis.set(this.otpKey(phoneNumber), code, OTP_TTL_SECONDS);
    await this.redis.set(this.cooldownKey(phoneNumber), '1', OTP_RESEND_COOLDOWN_SECONDS);
    await this.redis.del(this.attemptsKey(phoneNumber));

    return {
      phoneNumber,
      expiresInSeconds: OTP_TTL_SECONDS,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      ...(process.env.VERIFICATION_PROVIDER !== 'production' ? { mockCode: code } : {}),
    };
  }

  async verifyOtp(phoneNumber: string, code: string): Promise<VerifyOtpResult> {
    const lockTtl = await this.redis.ttl(this.lockKey(phoneNumber));
    if (lockTtl > 0) {
      throw new HttpException(
        {
          code: 'OTP_LOCKED',
          message: `인증 실패 횟수 초과로 잠금 상태입니다. ${lockTtl}초 후 다시 시도해 주세요.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const storedCode = await this.redis.get(this.otpKey(phoneNumber));
    if (!storedCode) {
      throw new BadRequestException({
        code: 'OTP_EXPIRED',
        message: '인증번호가 만료되었거나 발송 이력이 없습니다. 다시 요청해 주세요.',
      });
    }

    if (storedCode !== code) {
      const currentAttempts = Number((await this.redis.get(this.attemptsKey(phoneNumber))) ?? '0') + 1;
      if (currentAttempts >= OTP_MAX_ATTEMPTS) {
        await this.redis.set(this.lockKey(phoneNumber), '1', OTP_LOCK_SECONDS);
        await this.redis.del(this.otpKey(phoneNumber));
        await this.redis.del(this.attemptsKey(phoneNumber));
        throw new HttpException(
          {
            code: 'OTP_LOCKED',
            message: '인증번호 5회 오류로 본인인증이 일시 잠금되었습니다.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      await this.redis.set(this.attemptsKey(phoneNumber), String(currentAttempts), OTP_TTL_SECONDS);
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message: `인증번호가 일치하지 않습니다. (${currentAttempts}/${OTP_MAX_ATTEMPTS})`,
      });
    }

    await this.redis.del(this.otpKey(phoneNumber));
    await this.redis.del(this.attemptsKey(phoneNumber));
    await this.redis.del(this.cooldownKey(phoneNumber));

    const verificationToken = randomBytes(24).toString('hex');
    await this.redis.set(
      this.verifiedTokenKey(phoneNumber),
      verificationToken,
      VERIFICATION_TOKEN_TTL_SECONDS,
    );

    return {
      verified: true,
      verificationToken,
      expiresInSeconds: VERIFICATION_TOKEN_TTL_SECONDS,
    };
  }

  async consumeVerificationToken(phoneNumber: string, token: string): Promise<boolean> {
    const stored = await this.redis.get(this.verifiedTokenKey(phoneNumber));
    if (!stored || stored !== token) {
      return false;
    }
    await this.redis.del(this.verifiedTokenKey(phoneNumber));
    return true;
  }
}
