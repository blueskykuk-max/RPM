import { NextRequest } from 'next/server';
import { okResponse } from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const googleClientId = (
    process.env.GOOGLE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    ''
  ).trim();

  return okResponse({
    kakao: {
      configured: false,
      callbackUrl: `${origin}/api/v1/auth/oauth/kakao/callback`,
    },
    naver: {
      configured: false,
      callbackUrl: `${origin}/api/v1/auth/oauth/naver/callback`,
    },
    google: {
      configured: Boolean(googleClientId),
      callbackUrl: `${origin}/api/v1/auth/oauth/google/callback`,
      ...(googleClientId ? { clientId: googleClientId } : {}),
    },
  });
}
