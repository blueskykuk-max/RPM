import { NextRequest } from 'next/server';
import {
  errorResponse,
  okResponse,
  OTP_COOKIE_NAME,
  signPayload,
  verifyPayload,
} from '@/lib/server-auth';

const VERIFICATION_TOKEN_TTL_SECONDS = 600;

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    phoneNumber?: string;
    code?: string;
  } | null;
  const phoneNumber = (body?.phoneNumber ?? '').replace(/[^0-9]/g, '');
  const code = (body?.code ?? '').trim();

  const cookieVal = req.cookies.get(OTP_COOKIE_NAME)?.value;
  if (!cookieVal) {
    return errorResponse(
      'OTP_EXPIRED',
      '인증번호가 만료되었거나 발송 이력이 없습니다. 다시 요청해 주세요.',
      400,
    );
  }

  const state = verifyPayload<{
    phoneNumber: string;
    code: string;
    cooldownUntil: number;
    attempts: number;
  }>(cookieVal);

  if (!state || state.phoneNumber !== phoneNumber) {
    return errorResponse(
      'OTP_EXPIRED',
      '인증번호가 만료되었거나 전화번호가 일치하지 않습니다. 다시 요청해 주세요.',
      400,
    );
  }

  if (state.code !== code) {
    const nextAttempts = (state.attempts ?? 0) + 1;
    const remaining = Math.max(0, 5 - nextAttempts);
    const errRes = errorResponse(
      remaining === 0 ? 'OTP_LOCKED' : 'OTP_MISMATCH',
      remaining === 0
        ? '인증번호 5회 오류로 본인인증이 일시 잠금되었습니다. 다시 요청해 주세요.'
        : `인증번호가 일치하지 않습니다. (남은 시도 ${remaining}회)`,
      remaining === 0 ? 429 : 400,
    );

    if (remaining === 0) {
      errRes.cookies.delete(OTP_COOKIE_NAME);
    } else {
      const updated = signPayload(
        { ...state, attempts: nextAttempts },
        Math.max(10, state.exp - Math.floor(Date.now() / 1000)),
      );
      errRes.cookies.set(OTP_COOKIE_NAME, updated, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: Math.max(10, state.exp - Math.floor(Date.now() / 1000)),
      });
    }
    return errRes;
  }

  const verificationToken = signPayload(
    { type: 'phone_verified', phoneNumber },
    VERIFICATION_TOKEN_TTL_SECONDS,
  );

  const res = okResponse({
    verified: true,
    verificationToken,
    expiresInSeconds: VERIFICATION_TOKEN_TTL_SECONDS,
  });
  res.cookies.delete(OTP_COOKIE_NAME);
  return res;
}
