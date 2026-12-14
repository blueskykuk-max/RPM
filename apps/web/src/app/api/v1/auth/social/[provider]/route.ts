import { NextRequest } from 'next/server';
import {
  errorResponse,
  issueAuthTokens,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
  signPayload,
} from '@/lib/server-auth';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (!['kakao', 'naver', 'google'].includes(provider)) {
    return errorResponse(
      'UNSUPPORTED_SOCIAL_PROVIDER',
      `지원하지 않는 소셜 로그인 제공자입니다: ${provider}`,
      400,
    );
  }

  const body = (await req.json().catch(() => null)) as {
    authorizationCode?: string;
    mockProfile?: { socialId?: string; name?: string; email?: string };
  } | null;

  const socialId =
    body?.mockProfile?.socialId || `${provider}_${body?.authorizationCode || Date.now()}`;
  const name =
    body?.mockProfile?.name ||
    (provider === 'kakao' ? '카카오회원' : provider === 'naver' ? '네이버회원' : '구글회원');
  const email = body?.mockProfile?.email || `${socialId}@${provider}.local`;

  const users = readUsersFromRequest(req);
  const existing = users.find((u) => u.socialProvider === provider && u.socialId === socialId);
  if (existing) {
    const tokens = issueAuthTokens(existing);
    return okResponse({
      status: 'LOGGED_IN',
      provider,
      requiresPhoneVerification: false,
      user: sanitizeUser(existing),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  }

  const socialSignupToken = signPayload(
    { type: 'social_signup', provider, socialId, name, email },
    600,
  );

  return okResponse({
    status: 'NEEDS_PHONE_VERIFICATION',
    provider,
    requiresPhoneVerification: true,
    socialSignupToken,
    profile: { name, email },
    message: '소셜 계정 인증이 완료되었습니다. 거래 기능 이용을 위해 휴대폰 본인인증을 완료해 주세요.',
  });
}
