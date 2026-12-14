'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Loader2 } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, AuthUser } from '@/lib/api-client';

function OAuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAuth();
  const executedRef = useRef(false);

  const [error, setError] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('소셜 계정 인증을 확인하고 있습니다...');

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    const queryError = searchParams.get('error');
    const exchangeCode = searchParams.get('exchangeCode');

    if (queryError) {
      setError(queryError);
      return;
    }

    if (!exchangeCode) {
      setError('유효하지 않은 OAuth 콜백 요청입니다. 다시 로그인해 주세요.');
      return;
    }

    (async () => {
      try {
        const res = await apiRequest<{
          status: 'LOGGED_IN' | 'NEEDS_PHONE_VERIFICATION';
          provider: 'kakao' | 'naver' | 'google';
          user?: AuthUser;
          accessToken?: string;
          refreshToken?: string;
          socialSignupToken?: string;
          profile?: { name: string; email: string };
        }>('/auth/oauth/exchange', {
          method: 'POST',
          auth: 'none',
          body: JSON.stringify({ exchangeCode }),
        });

        if (res.status === 'LOGGED_IN' && res.user && res.accessToken && res.refreshToken) {
          setStatusText('로그인 완료! 마이페이지로 이동합니다...');
          setSession(res.user, res.accessToken, res.refreshToken);
          router.replace('/mypage');
          return;
        }

        if (res.status === 'NEEDS_PHONE_VERIFICATION' && res.socialSignupToken) {
          setStatusText('소셜 인증 완료! 휴대폰 본인인증 단계로 이동합니다...');
          window.sessionStorage.setItem(
            'rpm_pending_social',
            JSON.stringify({
              provider: res.provider,
              socialSignupToken: res.socialSignupToken,
              profile: res.profile ?? { name: '', email: '' },
            }),
          );
          router.replace('/auth/social-complete');
          return;
        }

        setError('소셜 로그인 응답을 처리할 수 없습니다. 다시 시도해 주세요.');
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : '소셜 인증 코드 교환 중 오류가 발생했습니다.',
        );
      }
    })();
  }, [router, searchParams, setSession]);

  return (
    <div className="p-6 min-h-[60vh] flex items-center justify-center">
      {error ? (
        <div className="rpm-card p-6 w-full max-w-sm text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-base font-extrabold text-slate-900">소셜 로그인 실패</h1>
            <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
          </div>
          <Link
            href="/auth/login"
            className="rpm-btn-primary w-full h-11 rounded-xl text-xs font-bold flex items-center justify-center"
          >
            로그인 화면으로 돌아가기
          </Link>
        </div>
      ) : (
        <div className="rpm-card p-6 w-full max-w-sm text-center space-y-4">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-900">{statusText}</p>
            <p className="text-xs text-slate-500">잠시만 기다려 주세요.</p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <MobileShell headerTitle="소셜 로그인 인증">
      <Suspense
        fallback={
          <div className="p-6 min-h-[60vh] flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
        }
      >
        <OAuthCallbackContent />
      </Suspense>
    </MobileShell>
  );
}
