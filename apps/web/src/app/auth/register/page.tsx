'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserRole } from '@rpm/shared';
import { CheckCircle2, Lock, Phone, ShieldCheck, User } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, AuthUser } from '@/lib/api-client';

type RoleChoice = 'WORKER' | 'EMPLOYER' | 'BOTH';

export default function RegisterPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [mockCodeHint, setMockCodeHint] = useState<string | null>(null);
  const [otpTimer, setOtpTimer] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [roleChoice, setRoleChoice] = useState<RoleChoice>('WORKER');

  const [termsOfService, setTermsOfService] = useState(false);
  const [privacyPolicy, setPrivacyPolicy] = useState(false);
  const [locationService, setLocationService] = useState(false);
  const [marketing, setMarketing] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (otpTimer <= 0 && resendCooldown <= 0) return;
    const id = window.setInterval(() => {
      setOtpTimer((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [otpTimer > 0, resendCooldown > 0]);

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const handleSendOtp = async () => {
    setError(null);
    setInfo(null);
    const cleanPhone = phoneNumber.replace(/[^0-9]/g, '');
    setPhoneNumber(cleanPhone);

    if (!/^01[016789]\d{7,8}$/.test(cleanPhone)) {
      setError('휴대폰 번호 10~11자리를 정확히 입력해 주세요. (예: 01012345678)');
      return;
    }

    try {
      const data = await apiRequest<{
        expiresInSeconds: number;
        resendCooldownSeconds: number;
        mockCode?: string;
      }>('/auth/send-otp', {
        method: 'POST',
        auth: 'none',
        body: JSON.stringify({ phoneNumber: cleanPhone }),
      });

      setOtpTimer(data.expiresInSeconds);
      setResendCooldown(data.resendCooldownSeconds);
      setMockCodeHint(data.mockCode ?? null);
      setVerificationToken(null);
      setInfo('인증번호 6자리가 발송되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '인증번호 발송에 실패했습니다.');
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    setInfo(null);
    const cleanPhone = phoneNumber.replace(/[^0-9]/g, '');
    try {
      const data = await apiRequest<{ verified: boolean; verificationToken: string }>(
        '/auth/verify-otp',
        {
          method: 'POST',
          auth: 'none',
          body: JSON.stringify({ phoneNumber: cleanPhone, code: otpCode.trim() }),
        },
      );
      setVerificationToken(data.verificationToken);
      setOtpTimer(0);
      setInfo('휴대폰 본인인증이 완료되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '인증번호 확인에 실패했습니다.');
    }
  };

  const allAgreed = termsOfService && privacyPolicy && locationService && marketing;
  const toggleAllConsents = (checked: boolean) => {
    setTermsOfService(checked);
    setPrivacyPolicy(checked);
    setLocationService(checked);
    setMarketing(checked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!verificationToken) {
      setError('휴대폰 본인인증을 먼저 완료해 주세요.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('비밀번호가 일치하지 않습니다.');
      return;
    }
    if (!termsOfService || !privacyPolicy || !locationService) {
      setError('필수 약관에 모두 동의해 주세요.');
      return;
    }

    const roles: UserRole[] =
      roleChoice === 'BOTH'
        ? [UserRole.WORKER, UserRole.EMPLOYER]
        : roleChoice === 'EMPLOYER'
          ? [UserRole.EMPLOYER]
          : [UserRole.WORKER];

    setSubmitting(true);
    try {
      const data = await apiRequest<{
        user: AuthUser;
        accessToken: string;
        refreshToken: string;
      }>('/auth/register', {
        method: 'POST',
        auth: 'none',
        body: JSON.stringify({
          phoneNumber,
          verificationToken,
          name,
          password,
          roles,
          consents: {
            termsOfService,
            privacyPolicy,
            locationService,
            marketing,
          },
        }),
      });

      setSession(data.user, data.accessToken, data.refreshToken);
      router.push('/mypage');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '회원가입에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell headerTitle="회원가입">
      <form onSubmit={handleSubmit} className="p-5 space-y-5">
        <div className="space-y-1 px-0.5">
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">RPM 시작하기</h1>
          <p className="text-xs text-slate-500">
            안전한 직거래를 위해 휴대폰 본인인증 후 가입을 진행합니다.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}
        {info && (
          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-medium text-indigo-800">
            {info}
          </div>
        )}

        {/* Step 1: 휴대폰 본인인증 */}
        <section className="rpm-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <label htmlFor="phoneNumber" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              1. 휴대폰 본인인증
            </label>
            {verificationToken && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5" /> 인증완료
              </span>
            )}
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="phoneNumber"
                type="tel"
                placeholder="01012345678 (숫자만)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                disabled={Boolean(verificationToken)}
                className="rpm-input h-11 pl-9 pr-3 text-xs font-medium tabular-nums disabled:opacity-60"
                required
              />
            </div>
            <button
              type="button"
              onClick={handleSendOtp}
              disabled={Boolean(verificationToken) || resendCooldown > 0 || !phoneNumber}
              className="rpm-btn-dark px-3.5 h-11 rounded-xl text-xs font-bold disabled:opacity-40 shrink-0"
            >
              {resendCooldown > 0 ? `재발송 (${resendCooldown}s)` : otpTimer > 0 ? '재발송' : '인증요청'}
            </button>
          </div>

          {mockCodeHint && !verificationToken && (
            <div className="text-xs px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-900">
              [테스트 OTP 안내] 인증번호:{' '}
              <strong data-testid="mock-otp-code" className="font-mono text-sm tracking-wider">
                {mockCodeHint}
              </strong>
            </div>
          )}

          {!verificationToken && (otpTimer > 0 || mockCodeHint) && (
            <div className="flex gap-2 items-center">
              <div className="relative flex-1">
                <input
                  id="otpCode"
                  type="text"
                  maxLength={6}
                  placeholder="인증번호 6자리 입력"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  className="rpm-input h-11 px-3.5 pr-14 text-sm font-mono tracking-widest"
                />
                {otpTimer > 0 && (
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold font-mono text-rose-600 tabular-nums">
                    {formatSeconds(otpTimer)}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleVerifyOtp}
                disabled={otpCode.length !== 6}
                className="rpm-btn-primary px-4 h-11 rounded-xl text-xs font-bold shrink-0"
              >
                확인
              </button>
            </div>
          )}
        </section>

        {/* Step 2: 기본 정보 */}
        <section className="rpm-card p-4 space-y-3.5">
          <p className="text-xs font-bold text-slate-800">2. 회원 기본정보</p>
          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="name"
              type="text"
              placeholder="실명 입력"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rpm-input h-11 pl-10 pr-3 text-sm font-medium"
              required
            />
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="password"
              type="password"
              placeholder="비밀번호 (8자 이상)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="rpm-input h-11 pl-10 pr-3 text-sm font-medium"
              required
              minLength={8}
            />
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="passwordConfirm"
              type="password"
              placeholder="비밀번호 확인"
              value={passwordConfirm}
              onChange={(e) => setPasswordConfirm(e.target.value)}
              className="rpm-input h-11 pl-10 pr-3 text-sm font-medium"
              required
            />
          </div>
        </section>

        {/* Step 3: 시작 역할 선택 */}
        <section className="rpm-card p-4 space-y-3">
          <p className="text-xs font-bold text-slate-800">3. 시작 역할 (가입 후 자유롭게 전환 가능)</p>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'WORKER', label: '구직자', desc: '일자리 찾기' },
                { value: 'EMPLOYER', label: '구인자', desc: '작업자 모집' },
                { value: 'BOTH', label: '둘 다 사용', desc: '통합 계정' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRoleChoice(opt.value)}
                className={`py-3 px-2 rounded-xl text-center border transition-all ${
                  roleChoice === opt.value
                    ? 'border-indigo-600 bg-indigo-50/80 text-indigo-800 shadow-xs'
                    : 'border-slate-200 bg-slate-50/50 text-slate-600 hover:bg-slate-100/70'
                }`}
              >
                <p className="text-xs font-bold">{opt.label}</p>
                <p className="text-[10px] opacity-75 mt-0.5">{opt.desc}</p>
              </button>
            ))}
          </div>
        </section>

        {/* Step 4: 약관 동의 */}
        <section className="rpm-card p-4 space-y-2.5">
          <label className="flex items-center gap-2.5 text-sm font-bold text-slate-900 pb-2.5 border-b border-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={allAgreed}
              onChange={(e) => toggleAllConsents(e.target.checked)}
              className="w-4 h-4 rounded accent-indigo-600"
            />
            전체 약관 동의
          </label>
          {[
            [termsOfService, setTermsOfService, '[필수] 서비스 이용약관 동의'],
            [privacyPolicy, setPrivacyPolicy, '[필수] 개인정보 처리방침 동의'],
            [locationService, setLocationService, '[필수] 위치기반 서비스 이용약관 동의'],
            [marketing, setMarketing, '[선택] 마케팅 정보 수신 동의'],
          ].map(([checked, setter, label]) => (
            <label
              key={label as string}
              className="flex items-center gap-2.5 text-xs text-slate-600 cursor-pointer py-0.5"
            >
              <input
                type="checkbox"
                checked={checked as boolean}
                onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              {label as string}
            </label>
          ))}
        </section>

        <button
          type="submit"
          disabled={submitting}
          className="rpm-btn-primary w-full h-12 rounded-xl text-sm font-bold"
        >
          {submitting ? '가입 처리 중...' : '회원가입 완료'}
        </button>

        <p className="text-center text-xs text-slate-500">
          이미 계정이 있으신가요?{' '}
          <Link href="/auth/login" className="text-indigo-600 font-bold hover:underline">
            로그인하기
          </Link>
        </p>
      </form>
    </MobileShell>
  );
}
