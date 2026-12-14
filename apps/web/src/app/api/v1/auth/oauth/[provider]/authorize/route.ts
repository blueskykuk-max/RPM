import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, isHttpsRequest, signPayload } from '@/lib/server-auth';

const OAUTH_STATE_COOKIE = 'rpm_oauth_state';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (provider !== 'kakao' && provider !== 'naver' && provider !== 'google') {
    return errorResponse('UNSUPPORTED_SOCIAL_PROVIDER', `지원하지 않는 소셜 제공자입니다: ${provider}`, 400);
  }

  const origin = req.nextUrl.origin;
  const frontendOrigin = req.nextUrl.searchParams.get('frontendOrigin') || origin;
  const state = signPayload({ type: 'oauth_state', provider, frontendOrigin }, 600);

  let authorizeUrl = '';
  if (provider === 'kakao') {
    const clientId = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
    if (!clientId) {
      return errorResponse('OAUTH_PROVIDER_NOT_CONFIGURED', 'KAKAO_CLIENT_ID가 설정되지 않았습니다.', 400);
    }
    const redirectUri = (process.env.KAKAO_REDIRECT_URI || `${origin}/api/v1/auth/oauth/kakao/callback`).trim();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      scope: 'profile_nickname',
    });
    authorizeUrl = `https://kauth.kakao.com/oauth/authorize?${params.toString()}`;
  } else if (provider === 'naver') {
    const clientId = (process.env.NAVER_OAUTH_CLIENT_ID || process.env.NAVER_CLIENT_ID || '').trim();
    if (!clientId) {
      return errorResponse('OAUTH_PROVIDER_NOT_CONFIGURED', 'NAVER_OAUTH_CLIENT_ID가 설정되지 않았습니다.', 400);
    }
    const redirectUri = (process.env.NAVER_REDIRECT_URI || `${origin}/api/v1/auth/oauth/naver/callback`).trim();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
    });
    authorizeUrl = `https://nid.naver.com/oauth2.0/authorize?${params.toString()}`;
  } else {
    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
    if (!clientId) {
      return errorResponse('OAUTH_PROVIDER_NOT_CONFIGURED', 'GOOGLE_CLIENT_ID가 설정되지 않았습니다.', 400);
    }
    const redirectUri = (process.env.GOOGLE_REDIRECT_URI || `${origin}/api/v1/auth/oauth/google/callback`).trim();
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
    });
    authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  const res = NextResponse.redirect(authorizeUrl, 302);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    path: '/',
    maxAge: 600,
  });
  return res;
}
