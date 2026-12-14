import { BadRequestException, Injectable, InternalServerErrorException } from '@nestjs/common';

export type OAuthProviderName = 'kakao' | 'naver' | 'google';

export interface OAuthUserProfile {
  provider: OAuthProviderName;
  socialId: string;
  name: string;
  email: string;
}

export interface OAuthProviderConfig {
  provider: OAuthProviderName;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
  userInfoUrl: string;
  scope?: string;
}

@Injectable()
export class OAuthProviderService {
  private getDefaultApiBaseUrl(): string {
    const port = process.env.API_PORT || '4000';
    return (process.env.API_PUBLIC_URL || `http://localhost:${port}`).replace(/\/+$/, '');
  }

  isSupportedProvider(provider: string): provider is OAuthProviderName {
    return provider === 'kakao' || provider === 'naver' || provider === 'google';
  }

  getProviderConfig(provider: OAuthProviderName, apiOrigin?: string): OAuthProviderConfig {
    const base = (apiOrigin || this.getDefaultApiBaseUrl()).replace(/\/+$/, '');

    if (provider === 'kakao') {
      return {
        provider: 'kakao',
        clientId: (process.env.KAKAO_CLIENT_ID || process.env.KAKAO_REST_API_KEY || '').trim(),
        clientSecret: (process.env.KAKAO_CLIENT_SECRET || '').trim(),
        redirectUri: (
          process.env.KAKAO_REDIRECT_URI || `${base}/api/v1/auth/oauth/kakao/callback`
        ).trim(),
        authorizeUrl: 'https://kauth.kakao.com/oauth/authorize',
        tokenUrl: 'https://kauth.kakao.com/oauth/token',
        userInfoUrl: 'https://kapi.kakao.com/v2/user/me',
        scope: 'profile_nickname',
      };
    }

    if (provider === 'naver') {
      return {
        provider: 'naver',
        clientId: (process.env.NAVER_OAUTH_CLIENT_ID || process.env.NAVER_CLIENT_ID || '').trim(),
        clientSecret: (
          process.env.NAVER_OAUTH_CLIENT_SECRET ||
          process.env.NAVER_CLIENT_SECRET ||
          ''
        ).trim(),
        redirectUri: (
          process.env.NAVER_REDIRECT_URI || `${base}/api/v1/auth/oauth/naver/callback`
        ).trim(),
        authorizeUrl: 'https://nid.naver.com/oauth2.0/authorize',
        tokenUrl: 'https://nid.naver.com/oauth2.0/token',
        userInfoUrl: 'https://openapi.naver.com/v1/nid/me',
      };
    }

    return {
      provider: 'google',
      clientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
      clientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
      redirectUri: (
        process.env.GOOGLE_REDIRECT_URI || `${base}/api/v1/auth/oauth/google/callback`
      ).trim(),
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userInfoUrl: 'https://www.googleapis.com/oauth2/v3/userinfo',
      scope: 'openid email profile',
    };
  }

  isConfigured(provider: OAuthProviderName): boolean {
    const cfg = this.getProviderConfig(provider);
    if (provider === 'kakao') {
      return Boolean(cfg.clientId);
    }
    return Boolean(cfg.clientId && cfg.clientSecret);
  }

  getProvidersStatus(apiOrigin?: string) {
    const providers: OAuthProviderName[] = ['kakao', 'naver', 'google'];
    return Object.fromEntries(
      providers.map((p) => {
        const cfg = this.getProviderConfig(p, apiOrigin);
        return [
          p,
          {
            configured: this.isConfigured(p),
            callbackUrl: cfg.redirectUri,
            ...(p === 'google' && cfg.clientId ? { clientId: cfg.clientId } : {}),
          },
        ];
      }),
    ) as Record<
      OAuthProviderName,
      { configured: boolean; callbackUrl: string; clientId?: string }
    >;
  }

  buildAuthorizeUrl(provider: OAuthProviderName, state: string, apiOrigin?: string): string {
    const cfg = this.getProviderConfig(provider, apiOrigin);
    if (!this.isConfigured(provider)) {
      throw new BadRequestException({
        code: 'OAUTH_PROVIDER_NOT_CONFIGURED',
        message: `${provider.toUpperCase()} OAuth 키가 .env에 설정되지 않았습니다.`,
      });
    }

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      state,
    });

    if (cfg.scope) {
      params.set('scope', cfg.scope);
    }

    if (provider === 'google') {
      params.set('access_type', 'online');
      params.set('prompt', 'select_account');
    }

    return `${cfg.authorizeUrl}?${params.toString()}`;
  }

  async exchangeCodeForProfile(
    provider: OAuthProviderName,
    code: string,
    state: string,
    apiOrigin?: string,
  ): Promise<OAuthUserProfile> {
    const cfg = this.getProviderConfig(provider, apiOrigin);
    if (!this.isConfigured(provider)) {
      throw new BadRequestException({
        code: 'OAUTH_PROVIDER_NOT_CONFIGURED',
        message: `${provider.toUpperCase()} OAuth 키가 .env에 설정되지 않았습니다.`,
      });
    }

    const tokenBody = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      redirect_uri: cfg.redirectUri,
      code,
    });

    if (cfg.clientSecret) {
      tokenBody.set('client_secret', cfg.clientSecret);
    }
    if (provider === 'naver') {
      tokenBody.set('state', state);
    }

    const tokenRes = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=utf-8',
      },
      body: tokenBody.toString(),
    });

    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      throw new InternalServerErrorException({
        code: 'OAUTH_TOKEN_EXCHANGE_FAILED',
        message:
          tokenData.error_description ||
          tokenData.error ||
          `${provider.toUpperCase()} 액세스 토큰 발급에 실패했습니다.`,
      });
    }

    const profileRes = await fetch(cfg.userInfoUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
      },
    });

    const profileJson = (await profileRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!profileRes.ok) {
      throw new InternalServerErrorException({
        code: 'OAUTH_USERINFO_FAILED',
        message: `${provider.toUpperCase()} 사용자 프로필 조회에 실패했습니다.`,
      });
    }

    return this.parseProfile(provider, profileJson);
  }

  async verifyGoogleIdToken(idToken: string): Promise<OAuthUserProfile> {
    const cfg = this.getProviderConfig('google');
    if (!cfg.clientId) {
      throw new BadRequestException({
        code: 'OAUTH_PROVIDER_NOT_CONFIGURED',
        message: 'GOOGLE_CLIENT_ID가 .env에 설정되지 않았습니다.',
      });
    }

    const res = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { method: 'GET' },
    );

    const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || typeof payload.sub !== 'string' || !payload.sub) {
      throw new BadRequestException({
        code: 'INVALID_GOOGLE_ID_TOKEN',
        message: '유효하지 않거나 만료된 Google 계정 인증 토큰입니다.',
      });
    }

    if (payload.aud !== cfg.clientId) {
      throw new BadRequestException({
        code: 'GOOGLE_TOKEN_AUDIENCE_MISMATCH',
        message: 'Google 클라이언트 ID가 일치하지 않습니다.',
      });
    }

    const id = payload.sub;
    const name =
      (typeof payload.name === 'string' && payload.name) ||
      (typeof payload.given_name === 'string' && payload.given_name) ||
      '구글회원';
    const email =
      (typeof payload.email === 'string' && payload.email) || `google_${id}@google.local`;

    return {
      provider: 'google',
      socialId: id,
      name,
      email,
    };
  }

  private parseProfile(
    provider: OAuthProviderName,
    raw: Record<string, unknown>,
  ): OAuthUserProfile {
    if (provider === 'kakao') {
      const id = raw.id ? String(raw.id) : '';
      if (!id) {
        throw new InternalServerErrorException({
          code: 'OAUTH_PROFILE_INVALID',
          message: '카카오 사용자 식별자(id)를 확인할 수 없습니다.',
        });
      }
      const kakaoAccount = (raw.kakao_account as Record<string, unknown> | undefined) ?? {};
      const profile = (kakaoAccount.profile as Record<string, unknown> | undefined) ?? {};
      const properties = (raw.properties as Record<string, unknown> | undefined) ?? {};
      const nickname =
        (typeof profile.nickname === 'string' && profile.nickname) ||
        (typeof properties.nickname === 'string' && properties.nickname) ||
        '카카오회원';
      const email =
        (typeof kakaoAccount.email === 'string' && kakaoAccount.email) ||
        `kakao_${id}@kakao.local`;

      return {
        provider: 'kakao',
        socialId: id,
        name: nickname,
        email,
      };
    }

    if (provider === 'naver') {
      const response = (raw.response as Record<string, unknown> | undefined) ?? {};
      const id = typeof response.id === 'string' ? response.id : '';
      if (!id) {
        throw new InternalServerErrorException({
          code: 'OAUTH_PROFILE_INVALID',
          message: '네이버 사용자 식별자(id)를 확인할 수 없습니다.',
        });
      }
      const name =
        (typeof response.name === 'string' && response.name) ||
        (typeof response.nickname === 'string' && response.nickname) ||
        '네이버회원';
      const email =
        (typeof response.email === 'string' && response.email) || `naver_${id}@naver.local`;

      return {
        provider: 'naver',
        socialId: id,
        name,
        email,
      };
    }

    // Google
    const id = typeof raw.sub === 'string' ? raw.sub : '';
    if (!id) {
      throw new InternalServerErrorException({
        code: 'OAUTH_PROFILE_INVALID',
        message: 'Google 사용자 식별자(sub)를 확인할 수 없습니다.',
      });
    }
    const name =
      (typeof raw.name === 'string' && raw.name) ||
      (typeof raw.given_name === 'string' && raw.given_name) ||
      '구글회원';
    const email = (typeof raw.email === 'string' && raw.email) || `google_${id}@google.local`;

    return {
      provider: 'google',
      socialId: id,
      name,
      email,
    };
  }
}
