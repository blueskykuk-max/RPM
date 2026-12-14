import { NextRequest } from 'next/server';
import {
  errorResponse,
  issueAuthTokens,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
  signPayload,
} from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { idToken?: string } | null;
  const idToken = (body?.idToken ?? '').trim();
  if (!idToken) {
    return errorResponse('INVALID_GOOGLE_ID_TOKEN', 'Google ID 토큰이 필요합니다.', 400);
  }

  const googleClientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();

  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
  );
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || typeof payload.sub !== 'string' || !payload.sub) {
    return errorResponse('INVALID_GOOGLE_ID_TOKEN', '유효하지 않은 Google 인증 토큰입니다.', 400);
  }
  if (googleClientId && payload.aud !== googleClientId) {
    return errorResponse('GOOGLE_TOKEN_AUDIENCE_MISMATCH', 'Google 클라이언트 ID가 일치하지 않습니다.', 400);
  }

  const socialId = payload.sub;
  const name =
    (typeof payload.name === 'string' && payload.name) ||
    (typeof payload.given_name === 'string' && payload.given_name) ||
    '구글회원';
  const email = (typeof payload.email === 'string' && payload.email) || `google_${socialId}@google.local`;

  const users = readUsersFromRequest(req);
  const existing = users.find((u) => u.socialProvider === 'google' && u.socialId === socialId);
  if (existing) {
    const tokens = issueAuthTokens(existing);
    return okResponse({
      status: 'LOGGED_IN',
      provider: 'google',
      requiresPhoneVerification: false,
      user: sanitizeUser(existing),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  }

  const socialSignupToken = signPayload(
    { type: 'social_signup', provider: 'google', socialId, name, email },
    600,
  );

  return okResponse({
    status: 'NEEDS_PHONE_VERIFICATION',
    provider: 'google',
    requiresPhoneVerification: true,
    socialSignupToken,
    profile: { name, email },
    message: 'Google 계정 인증이 완료되었습니다. 거래 기능 이용을 위해 휴대폰 본인인증을 완료해 주세요.',
  });
}
