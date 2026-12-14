'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Phone, ShieldCheck, X } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, AuthUser, getApiBaseUrl } from '@/lib/api-client';

interface GoogleCredentialResponse {
  credential?: string;
  select_by?: string;
}

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    context?: 'signin' | 'signup' | 'use';
    ux_mode?: 'popup' | 'redirect';
    itp_support?: boolean;
  }) => void;
  prompt: () => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      width?: number;
      locale?: string;
    },
  ) => void;
  cancel?: () => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleAccountsId;
      };
    };
  }
}

type SocialProvider = 'kakao' | 'naver' | 'google';

const PROVIDER_META: Record<SocialProvider, { label: string; bg: string; text: string; defaultEmail: string; defaultName: string }> = {
  kakao: {
    label: '카카오',
    bg: 'bg-[#FEE500]',
    text: 'text-[#191919]',
    defaultEmail: 'user@kakao.com',
    defaultName: '김카카오',
  },
  naver: {
    label: '네이버',
    bg: 'bg-[#03C75A]',
    text: 'text-white',
    defaultEmail: 'user@naver.com',
    defaultName: '이네이버',
  },
  google: {
    label: 'Google',
    bg: 'bg-slate-900',
    text: 'text-white',
    defaultEmail: 'user@gmail.com',
    defaultName: '박구글',
  },
};

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // 소셜 로그인 인증 모달 상태 (OAuth 키 미설정 시 개발용 폴백)
  const [oauthProviders, setOauthProviders] = useState<
    Record<SocialProvider, { configured: boolean; callbackUrl: string; clientId?: string }>
  >({
    kakao: { configured: false, callbackUrl: '' },
    naver: { configured: false, callbackUrl: '' },
    google: { configured: false, callbackUrl: '' },
  });
  const [googleGisReady, setGoogleGisReady] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const [socialModal, setSocialModal] = useState<SocialProvider | null>(null);
  const [socialEmail, setSocialEmail] = useState('');
  const [socialName, setSocialName] = useState('');
  const [socialLoading, setSocialLoading] = useState(false);

  useEffect(() => {
    apiRequest<
      Record<SocialProvider, { configured: boolean; callbackUrl: string; clientId?: string }>
    >('/auth/oauth/providers', { auth: 'none' })
      .then((data) => setOauthProviders(data))
      .catch(() => {
        // ignore network error on initial check
      });
  }, []);

  const handleGoogleCredential = useCallback(
    async (response: GoogleCredentialResponse) => {
      if (!response.credential) {
        setError('선택한 Google 계정의 인증 정보를 확인할 수 없습니다.');
        return;
      }
      setError(null);
      setGoogleLoading(true);
      try {
        const res = await apiRequest<{
          status: 'LOGGED_IN' | 'NEEDS_PHONE_VERIFICATION';
          provider: SocialProvider;
          user?: AuthUser;
          accessToken?: string;
          refreshToken?: string;
          socialSignupToken?: string;
          profile?: { name: string; email: string };
        }>('/auth/oauth/google/id-token', {
          method: 'POST',
          auth: 'none',
          body: JSON.stringify({ idToken: response.credential }),
        });

        if (res.status === 'LOGGED_IN' && res.user && res.accessToken && res.refreshToken) {
          setSession(res.user, res.accessToken, res.refreshToken);
          router.push('/mypage');
          return;
        }

        if (res.status === 'NEEDS_PHONE_VERIFICATION' && res.socialSignupToken) {
          window.sessionStorage.setItem(
            'rpm_pending_social',
            JSON.stringify({
              provider: res.provider,
              socialSignupToken: res.socialSignupToken,
              profile: res.profile ?? { name: '구글회원', email: '' },
            }),
          );
          router.push('/auth/social-complete');
        }
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Google 계정 로그인 처리 중 오류가 발생했습니다.',
        );
      } finally {
        setGoogleLoading(false);
      }
    },
    [router, setSession],
  );

  const googleClientId =
    oauthProviders.google.clientId || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '';

  useEffect(() => {
    if (!googleClientId || typeof window === 'undefined') return;

    const initGoogleIdentity = () => {
      const gsi = window.google?.accounts?.id;
      if (!gsi) return;

      gsi.initialize({
        client_id: googleClientId,
        callback: handleGoogleCredential,
        auto_select: false,
        cancel_on_tap_outside: true,
        context: 'signin',
        ux_mode: 'popup',
        itp_support: true,
      });

      if (googleButtonRef.current) {
        googleButtonRef.current.innerHTML = '';
        const containerWidth = googleButtonRef.current.getBoundingClientRect().width;
        gsi.renderButton(googleButtonRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: Math.min(380, Math.max(280, Math.floor(containerWidth || 340))),
          locale: 'ko',
        });
        setGoogleGisReady(true);
      }

      // PC·스마트폰에 이미 등록된 Google 계정 원탭 선택기 자동 표시
      gsi.prompt();
    };

    if (window.google?.accounts?.id) {
      initGoogleIdentity();
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existingScript) {
      existingScript.addEventListener('load', initGoogleIdentity);
      return () => existingScript.removeEventListener('load', initGoogleIdentity);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogleIdentity;
    document.head.appendChild(script);

    return () => {
      window.google?.accounts?.id?.cancel?.();
    };
  }, [googleClientId, handleGoogleCredential]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{
        user: AuthUser;
        accessToken: string;
        refreshToken: string;
      }>('/auth/login', {
        method: 'POST',
        auth: 'none',
        body: JSON.stringify({
          phoneNumber: phoneNumber.replace(/[^0-9]/g, ''),
          password,
        }),
      });
      setSession(data.user, data.accessToken, data.refreshToken);
      router.push('/mypage');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleSocialClick = (provider: SocialProvider) => {
    setError(null);
    if (oauthProviders[provider]?.configured) {
      const apiBase = getApiBaseUrl().replace(/\/+$/, '');
      const frontendOrigin = window.location.origin;
      window.location.href = `${apiBase}/auth/oauth/${provider}/authorize?frontendOrigin=${encodeURIComponent(frontendOrigin)}`;
      return;
    }

    setSocialModal(provider);
    setSocialEmail(PROVIDER_META[provider].defaultEmail);
    setSocialName(PROVIDER_META[provider].defaultName);
  };

  const handleSocialContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socialModal) return;
    setError(null);
    setSocialLoading(true);
    try {
      const cleanEmail = socialEmail.trim().toLowerCase();
      const socialId = `${socialModal}_${cleanEmail}`;

      const res = await apiRequest<{
        status: 'LOGGED_IN' | 'NEEDS_PHONE_VERIFICATION';
        provider: SocialProvider;
        user?: AuthUser;
        accessToken?: string;
        refreshToken?: string;
        socialSignupToken?: string;
        profile?: { name: string; email: string };
      }>(`/auth/social/${socialModal}`, {
        method: 'POST',
        auth: 'none',
        body: JSON.stringify({
          authorizationCode: `oauth_${socialModal}_${Date.now()}`,
          mockProfile: {
            socialId,
            name: socialName.trim() || PROVIDER_META[socialModal].defaultName,
            email: cleanEmail,
          },
        }),
      });

      setSocialModal(null);

      if (res.status === 'LOGGED_IN' && res.user && res.accessToken && res.refreshToken) {
        setSession(res.user, res.accessToken, res.refreshToken);
        router.push('/mypage');
        return;
      }

      if (res.status === 'NEEDS_PHONE_VERIFICATION' && res.socialSignupToken) {
        window.sessionStorage.setItem(
          'rpm_pending_social',
          JSON.stringify({
            provider: res.provider,
            socialSignupToken: res.socialSignupToken,
            profile: res.profile ?? { name: socialName, email: cleanEmail },
          }),
        );
        router.push('/auth/social-complete');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '소셜 로그인 처리 중 오류가 발생했습니다.');
      setSocialModal(null);
    } finally {
      setSocialLoading(false);
    }
  };

  return (
    <MobileShell headerTitle="로그인">
      <div className="p-6 space-y-6">
        {/* Editorial Brand Welcome */}
        <div className="pt-2 flex items-center gap-3.5">
          <img
            src="/icon-192.png?v=2"
            alt="RPM 구인·구직 매칭 아이콘"
            className="w-14 h-14 rounded-2xl object-cover shadow-lg shadow-indigo-900/20 ring-1 ring-slate-200/80 shrink-0"
          />
          <div className="space-y-1">
            <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
              다시 오신 것을 환영합니다
            </h1>
            <p className="text-[12px] text-slate-500">
              하나의 계정으로 구직자와 구인자 서비스를 모두 이용하세요.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-red-50 border border-red-200/80 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {/* Login Card */}
        <form onSubmit={handleSubmit} className="rpm-card p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="loginPhone" className="block text-xs font-bold text-slate-700">
              휴대폰 번호
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="loginPhone"
                type="tel"
                placeholder="01012345678 (숫자만)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="rpm-input h-12 pl-10 pr-3.5 text-sm font-medium tabular-nums"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="loginPassword" className="block text-xs font-bold text-slate-700">
              비밀번호
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="loginPassword"
                type="password"
                placeholder="비밀번호를 입력해 주세요"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rpm-input h-12 pl-10 pr-3.5 text-sm font-medium"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="rpm-btn-primary w-full h-12 rounded-xl text-sm font-bold tracking-tight mt-1"
          >
            {loading ? '로그인 확인 중...' : '로그인'}
          </button>
        </form>

        {/* Social Auth Section */}
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-[11px] font-semibold text-slate-400">간편 소셜 로그인</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSocialClick('kakao')}
              className="h-11 rounded-xl bg-[#FEE500] hover:brightness-95 text-[#191919] text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5"
            >
              <span>카카오 로그인</span>
              {oauthProviders.kakao.configured && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" title="실서비스 OAuth 연결됨" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSocialClick('naver')}
              className="h-11 rounded-xl bg-[#03C75A] hover:brightness-95 text-white text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5"
            >
              <span>네이버 로그인</span>
              {oauthProviders.naver.configured && (
                <span className="w-1.5 h-1.5 rounded-full bg-white" title="실서비스 OAuth 연결됨" />
              )}
            </button>
          </div>

          {/* Google 기기 등록 계정 선택 버튼 (GIS One Tap + Account Picker) */}
          <div className="space-y-1.5">
            {googleClientId ? (
              <div className="w-full flex flex-col items-center gap-1.5">
                <div
                  ref={googleButtonRef}
                  className="w-full flex justify-center min-h-[44px]"
                />
                {!googleGisReady && (
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={() => handleSocialClick('google')}
                    className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5"
                  >
                    <span>
                      {googleLoading ? 'Google 계정 확인 중...' : 'Google 계정 선택으로 로그인'}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={googleLoading}
                onClick={() => handleSocialClick('google')}
                className="w-full h-11 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-xs transition-all flex items-center justify-center gap-1.5"
              >
                <span>
                  {googleLoading ? 'Google 계정 확인 중...' : 'Google 계정 선택으로 로그인'}
                </span>
                {oauthProviders.google.configured && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="실서비스 OAuth 연결됨" />
                )}
              </button>
            )}
            {googleLoading && (
              <p className="text-center text-[11px] font-semibold text-indigo-600">
                선택하신 Google 계정으로 로그인 처리 중...
              </p>
            )}
          </div>

          <p className="text-center text-[11px] text-slate-400">
            PC·스마트폰에 등록된 Google 계정을 선택할 수 있으며, 최초 가입 시 휴대폰 본인인증이 진행됩니다.
          </p>
        </div>

        {/* Footer CTA */}
        <div className="rpm-card-soft p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <div>
              <p className="text-xs font-bold text-slate-900">처음이신가요?</p>
              <p className="text-[11px] text-slate-500">휴대폰 본인인증으로 1분 가입</p>
            </div>
          </div>
          <Link
            href="/auth/register"
            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            회원가입
          </Link>
        </div>
      </div>

      {/* 소셜 계정 인증 모달 */}
      {socialModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSocialContinue}
            className="w-full max-w-sm bg-white rounded-[24px] p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <div className="flex items-center justify-between">
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${PROVIDER_META[socialModal].bg} ${PROVIDER_META[socialModal].text}`}
              >
                {PROVIDER_META[socialModal].label} 계정 로그인
              </span>
              <button
                type="button"
                onClick={() => setSocialModal(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              연동할 {PROVIDER_META[socialModal].label} 계정 정보를 확인해 주세요. 이미 가입된 계정은 즉시
              로그인되며, 신규 회원은 다음 단계에서 <strong>휴대폰 본인인증</strong>을 진행합니다.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">소셜 이메일</label>
                <input
                  type="email"
                  required
                  value={socialEmail}
                  onChange={(e) => setSocialEmail(e.target.value)}
                  className="rpm-input h-11 px-3.5 text-xs font-medium"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">이름 / 닉네임</label>
                <input
                  type="text"
                  required
                  value={socialName}
                  onChange={(e) => setSocialName(e.target.value)}
                  className="rpm-input h-11 px-3.5 text-xs font-medium"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={socialLoading}
              className="rpm-btn-primary w-full h-11 rounded-xl text-xs font-bold"
            >
              {socialLoading ? '계정 확인 중...' : `${PROVIDER_META[socialModal].label} 계정으로 계속하기`}
            </button>
          </form>
        </div>
      )}
    </MobileShell>
  );
}
