import { NextRequest } from 'next/server';
import { okResponse } from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const kakaoClientId = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
  const naverClientId = (process.env.NAVER_OAUTH_CLIENT_ID || process.env.NAVER_CLIENT_ID || '').trim();
  const naverSecret = (
    process.env.NAVER_OAUTH_CLIENT_SECRET ||
    process.env.NAVER_CLIENT_SECRET ||
    ''
  ).trim();
  const googleClientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
  const googleSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();

  return okResponse({
    kakao: {
      configured: Boolean(kakaoClientId),
      callbackUrl: (process.env.KAKAO_REDIRECT_URI || `${origin}/api/v1/auth/oauth/kakao/callback`).trim(),
    },
    naver: {
      configured: Boolean(naverClientId && naverSecret),
      callbackUrl: (process.env.NAVER_REDIRECT_URI || `${origin}/api/v1/auth/oauth/naver/callback`).trim(),
    },
    google: {
      configured: Boolean(googleClientId && googleSecret) || Boolean(googleClientId),
      callbackUrl: (process.env.GOOGLE_REDIRECT_URI || `${origin}/api/v1/auth/oauth/google/callback`).trim(),
      ...(googleClientId ? { clientId: googleClientId } : {}),
    },
  });
}
