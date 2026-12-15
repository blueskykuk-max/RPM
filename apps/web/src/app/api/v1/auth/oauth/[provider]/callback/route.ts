import { NextRequest, NextResponse } from 'next/server';
import {
  issueAuthTokens,
  readUsersFromRequest,
  sanitizeUser,
  signPayload,
  verifyPayload,
} from '@/lib/server-auth';
import { dbFindUserBySocial, isCloudDbEnabled } from '@/lib/vercel-db';

async function fetchProviderProfile(
  provider: 'kakao' | 'naver' | 'google',
  code: string,
  state: string,
  origin: string,
): Promise<{ provider: 'kakao' | 'naver' | 'google'; socialId: string; name: string; email: string }> {
  if (provider === 'kakao') {
    const clientId = (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim();
    const clientSecret = (process.env.KAKAO_CLIENT_SECRET || '').trim();
    const redirectUri = (process.env.KAKAO_REDIRECT_URI || `${origin}/api/v1/auth/oauth/kakao/callback`).trim();

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      redirect_uri: redirectUri,
      code,
    });
    if (clientSecret) body.set('client_secret', clientSecret);

    const tokenRes = await fetch('https://kauth.kakao.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: body.toString(),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || '카카오 액세스 토큰 발급에 실패했습니다.');
    }

    const userRes = await fetch('https://kapi.kakao.com/v2/user/me', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const raw = (await userRes.json().catch(() => ({}))) as Record<string, unknown>;
    const id = raw.id ? String(raw.id) : '';
    if (!id) throw new Error('카카오 사용자 정보를 확인할 수 없습니다.');
    const acc = (raw.kakao_account as Record<string, unknown> | undefined) ?? {};
    const prof = (acc.profile as Record<string, unknown> | undefined) ?? {};
    const props = (raw.properties as Record<string, unknown> | undefined) ?? {};
    const name =
      (typeof prof.nickname === 'string' && prof.nickname) ||
      (typeof props.nickname === 'string' && props.nickname) ||
      '카카오회원';
    const email = (typeof acc.email === 'string' && acc.email) || `kakao_${id}@kakao.local`;
    return { provider: 'kakao', socialId: id, name, email };
  }

  if (provider === 'naver') {
    const clientId = (process.env.NAVER_OAUTH_CLIENT_ID || process.env.NAVER_CLIENT_ID || '').trim();
    const clientSecret = (
      process.env.NAVER_OAUTH_CLIENT_SECRET ||
      process.env.NAVER_CLIENT_SECRET ||
      ''
    ).trim();
    const redirectUri = (process.env.NAVER_REDIRECT_URI || `${origin}/api/v1/auth/oauth/naver/callback`).trim();

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      code,
      state,
    });
    const tokenRes = await fetch('https://nid.naver.com/oauth2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
      body: body.toString(),
    });
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error_description?: string;
    };
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || '네이버 액세스 토큰 발급에 실패했습니다.');
    }

    const userRes = await fetch('https://openapi.naver.com/v1/nid/me', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const raw = (await userRes.json().catch(() => ({}))) as Record<string, unknown>;
    const resp = (raw.response as Record<string, unknown> | undefined) ?? {};
    const id = typeof resp.id === 'string' ? resp.id : '';
    if (!id) throw new Error('네이버 사용자 정보를 확인할 수 없습니다.');
    const name =
      (typeof resp.name === 'string' && resp.name) ||
      (typeof resp.nickname === 'string' && resp.nickname) ||
      '네이버회원';
    const email = (typeof resp.email === 'string' && resp.email) || `naver_${id}@naver.local`;
    return { provider: 'naver', socialId: id, name, email };
  }

  // Google
  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = (process.env.GOOGLE_REDIRECT_URI || `${origin}/api/v1/auth/oauth/google/callback`).trim();

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code,
  });
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8' },
    body: body.toString(),
  });
  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    access_token?: string;
    error_description?: string;
  };
  if (!tokenRes.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || 'Google 액세스 토큰 발급에 실패했습니다.');
  }

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenJson.access_token}` },
  });
  const raw = (await userRes.json().catch(() => ({}))) as Record<string, unknown>;
  const id = typeof raw.sub === 'string' ? raw.sub : '';
  if (!id) throw new Error('Google 사용자 정보를 확인할 수 없습니다.');
  const name =
    (typeof raw.name === 'string' && raw.name) ||
    (typeof raw.given_name === 'string' && raw.given_name) ||
    '구글회원';
  const email = (typeof raw.email === 'string' && raw.email) || `google_${id}@google.local`;
  return { provider: 'google', socialId: id, name, email };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  const origin = req.nextUrl.origin;

  if (provider !== 'kakao' && provider !== 'naver' && provider !== 'google') {
    return NextResponse.redirect(
      `${origin}/auth/oauth/callback?error=${encodeURIComponent('지원하지 않는 소셜 제공자입니다.')}`,
      302,
    );
  }

  const code = req.nextUrl.searchParams.get('code') ?? '';
  const state = req.nextUrl.searchParams.get('state') ?? '';
  const error = req.nextUrl.searchParams.get('error');
  const errorDescription = req.nextUrl.searchParams.get('error_description');

  let targetOrigin = origin;
  const verifiedState = verifyPayload<{ type: string; provider: string; frontendOrigin?: string }>(state);
  if (verifiedState && verifiedState.type === 'oauth_state' && verifiedState.provider === provider) {
    if (verifiedState.frontendOrigin) {
      targetOrigin = verifiedState.frontendOrigin;
    }
  }

  if (error || !code) {
    const msg = errorDescription || error || '소셜 로그인이 취소되었습니다.';
    return NextResponse.redirect(
      `${targetOrigin}/auth/oauth/callback?error=${encodeURIComponent(msg)}`,
      302,
    );
  }

  try {
    const profile = await fetchProviderProfile(provider, code, state, origin);
    const existingFromDb = isCloudDbEnabled()
      ? await dbFindUserBySocial(profile.provider, profile.socialId)
      : null;
    const users = readUsersFromRequest(req);
    const existing =
      existingFromDb ??
      users.find((u) => u.socialProvider === profile.provider && u.socialId === profile.socialId);

    let exchangePayload: Record<string, unknown>;
    if (existing) {
      const tokens = issueAuthTokens(existing);
      exchangePayload = {
        status: 'LOGGED_IN',
        provider: profile.provider,
        requiresPhoneVerification: false,
        user: sanitizeUser(existing),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    } else {
      const socialSignupToken = signPayload(
        {
          type: 'social_signup',
          provider: profile.provider,
          socialId: profile.socialId,
          name: profile.name,
          email: profile.email,
        },
        600,
      );
      exchangePayload = {
        status: 'NEEDS_PHONE_VERIFICATION',
        provider: profile.provider,
        requiresPhoneVerification: true,
        socialSignupToken,
        profile: {
          name: profile.name,
          email: profile.email,
        },
      };
    }

    const exchangeCode = signPayload({ type: 'oauth_exchange', data: exchangePayload }, 120);
    return NextResponse.redirect(
      `${targetOrigin}/auth/oauth/callback?exchangeCode=${encodeURIComponent(exchangeCode)}`,
      302,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '소셜 인증 처리 중 오류가 발생했습니다.';
    return NextResponse.redirect(
      `${targetOrigin}/auth/oauth/callback?error=${encodeURIComponent(msg)}`,
      302,
    );
  }
}
