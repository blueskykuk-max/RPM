'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Lock, Phone, ShieldCheck } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, AuthUser } from '@/lib/api-client';

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [socialNotice, setSocialNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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

  const handleSocial = async (provider: 'kakao' | 'naver' | 'google') => {
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>(`/auth/social/${provider}`, {
        method: 'POST',
        auth: 'none',
        body: JSON.stringify({ authorizationCode: 'web-stub-code' }),
      });
      setSocialNotice(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '소셜 로그인 연동 오류');
    }
  };

  return (
    <MobileShell headerTitle="로그인">
      <div className="p-6 space-y-6">
        {/* Editorial Brand Welcome */}
        <div className="pt-2 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-900 to-blue-700 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-indigo-900/20">
            RPM
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              다시 오신 것을 환영합니다
            </h1>
            <p className="text-[13px] text-slate-500">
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
        {socialNotice && (
          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200/80 text-xs font-medium text-indigo-800">
            {socialNotice}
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

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => handleSocial('kakao')}
              className="h-11 rounded-xl bg-[#FEE500] hover:brightness-95 text-[#191919] text-xs font-bold shadow-xs transition-all"
            >
              카카오
            </button>
            <button
              type="button"
              onClick={() => handleSocial('naver')}
              className="h-11 rounded-xl bg-[#03C75A] hover:brightness-95 text-white text-xs font-bold shadow-xs transition-all"
            >
              네이버
            </button>
            <button
              type="button"
              onClick={() => handleSocial('google')}
              className="h-11 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-bold shadow-xs transition-all"
            >
              Google
            </button>
          </div>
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
    </MobileShell>
  );
}
