import { NextRequest } from 'next/server';
import {
  errorResponse,
  generateSixDigitOtp,
  okResponse,
  OTP_COOKIE_NAME,
  signPayload,
  verifyPayload,
} from '@/lib/server-auth';

const PHONE_REGEX = /^01[016789]\d{7,8}$/;
const OTP_TTL_SECONDS = 180;
const COOLDOWN_SECONDS = 30;

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { phoneNumber?: string } | null;
  const phoneNumber = (body?.phoneNumber ?? '').replace(/[^0-9]/g, '');

  if (!PHONE_REGEX.test(phoneNumber)) {
    return errorResponse('INVALID_PHONE', '유효한 휴대폰 번호(10~11자리)를 입력해 주세요.', 400);
  }

  const now = Math.floor(Date.now() / 1000);
  const existingCookie = req.cookies.get(OTP_COOKIE_NAME)?.value;
  if (existingCookie) {
    const prev = verifyPayload<{ phoneNumber: string; cooldownUntil: number }>(existingCookie);
    if (prev && prev.phoneNumber === phoneNumber && prev.cooldownUntil > now) {
      const wait = prev.cooldownUntil - now;
      return errorResponse(
        'OTP_RESEND_COOLDOWN',
        `인증번호 재발송은 ${wait}초 후에 가능합니다.`,
        429,
      );
    }
  }

  const code = generateSixDigitOtp();
  const signedOtp = signPayload(
    {
      phoneNumber,
      code,
      cooldownUntil: now + COOLDOWN_SECONDS,
      attempts: 0,
    },
    OTP_TTL_SECONDS,
  );

  const res = okResponse({
    phoneNumber,
    expiresInSeconds: OTP_TTL_SECONDS,
    resendCooldownSeconds: COOLDOWN_SECONDS,
    mockCode: code,
  });

  res.cookies.set(OTP_COOKIE_NAME, signedOtp, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: OTP_TTL_SECONDS,
  });

  return res;
}
