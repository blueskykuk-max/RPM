'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserRole } from '@rpm/shared';
import {
  ArrowLeftRight,
  BadgeCheck,
  Bell,
  CalendarCheck2,
  ChevronRight,
  FileSignature,
  LogOut,
  Star,
  UserCircle2,
  UserCog,
  Wallet,
} from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';

export default function MyPage() {
  const router = useRouter();
  const { user, activeRole, isLoading, switchRole, logout } = useAuth();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSwitchRole = async (targetRole: UserRole) => {
    if (targetRole === activeRole || switching) return;
    setError(null);
    setSwitching(true);
    try {
      await switchRole(targetRole);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '역할 전환 중 오류가 발생했습니다.');
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/auth/login');
  };

  const isEmployer = activeRole === UserRole.EMPLOYER;

  return (
    <MobileShell headerTitle="마이페이지">
      <div className="p-5 space-y-5">
        {isLoading ? (
          <div className="py-16 text-center text-sm text-slate-400">회원 정보를 불러오는 중...</div>
        ) : !user ? (
          <div className="rpm-card p-8 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <UserCircle2 className="w-9 h-9" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-slate-900">로그인이 필요합니다</h1>
              <p className="text-xs text-slate-500 leading-relaxed">
                로그인 후 구직자·구인자 역할 전환, 전자계약서,
                <br />
                근무 및 정산 관리를 모두 이용하실 수 있습니다.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <Link
                href="/auth/login"
                className="rpm-btn-primary h-11 rounded-xl text-xs font-bold flex items-center justify-center"
              >
                로그인
              </Link>
              <Link
                href="/auth/register"
                className="h-11 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-bold flex items-center justify-center hover:bg-slate-50"
              >
                회원가입
              </Link>
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Executive Dark Membership Profile Card */}
            <section className="rpm-hero-dark rounded-[24px] p-5 text-white space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center text-base font-extrabold">
                    {user.name.slice(0, 1)}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <h1 className="text-lg font-extrabold tracking-tight">{user.name}</h1>
                      {user.isVerified && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-indigo-100 bg-indigo-500/40 border border-indigo-400/40 px-2 py-0.5 rounded-full">
                          <BadgeCheck className="w-3 h-3" /> 본인인증
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300 tabular-nums mt-0.5">{user.phoneNumber}</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/10 border border-white/15 text-slate-200">
                  {user.status}
                </span>
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-300">
                <span>활성 보유 역할</span>
                <span className="font-bold text-white">
                  {user.roles.map((r) => (r === UserRole.WORKER ? '구직자' : '구인자')).join(' · ')}
                </span>
              </div>
            </section>

            {/* Tactile Segmented Role Switcher */}
            <section className="rpm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ArrowLeftRight className="w-4 h-4 text-indigo-600" />
                  <h2 className="text-xs font-extrabold text-slate-900">서비스 모드 전환</h2>
                </div>
                <span className="text-[11px] text-slate-400">기존 이력 100% 유지</span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-slate-100">
                <button
                  type="button"
                  data-testid="switch-worker-btn"
                  disabled={switching}
                  onClick={() => handleSwitchRole(UserRole.WORKER)}
                  className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
                    !isEmployer
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  구직자 모드
                </button>
                <button
                  type="button"
                  data-testid="switch-employer-btn"
                  disabled={switching}
                  onClick={() => handleSwitchRole(UserRole.EMPLOYER)}
                  className={`py-2.5 rounded-xl text-xs font-bold transition-all ${
                    isEmployer
                      ? 'bg-white text-emerald-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  구인자 모드
                </button>
              </div>
            </section>

            {/* Grouped Menu List */}
            <section className="rpm-card divide-y divide-slate-100 overflow-hidden">
              {[
                {
                  href: isEmployer ? '/profile/employer' : '/profile/worker',
                  icon: UserCog,
                  title: isEmployer ? '구인자 프로필 및 사업장 관리' : '구직자 프로필 및 활동 반경',
                  sub: isEmployer ? '사업자 유형 · 신뢰도 지표' : '활동 반경 1~30km · 희망 직종',
                  tint: isEmployer ? 'bg-emerald-50 text-emerald-600' : 'bg-indigo-50 text-indigo-600',
                },
                {
                  href: '/contracts',
                  icon: FileSignature,
                  title: '전자근로계약서',
                  sub: '자필 전자서명 · 불변 PDF 보관함',
                  tint: 'bg-blue-50 text-blue-600',
                },
                {
                  href: '/work',
                  icon: CalendarCheck2,
                  title: '근무 일정 및 완료 확인',
                  sub: '오늘/예정 근무 · 양측 교차 확인',
                  tint: 'bg-violet-50 text-violet-600',
                },
                {
                  href: '/payments',
                  icon: Wallet,
                  title: '직접 급여 정산 관리',
                  sub: '지급 등록 · 수령 확인 · 미지급 이의제기',
                  tint: 'bg-amber-50 text-amber-600',
                },
                {
                  href: '/reviews',
                  icon: Star,
                  title: '상호 평가 및 계약불이행 신고',
                  sub: '6개 항목 평가 · 소명 및 이의제기',
                  tint: 'bg-rose-50 text-rose-600',
                },
                {
                  href: '/notifications',
                  icon: Bell,
                  title: '알림함 및 맞춤 알림 설정',
                  sub: '반경 내 신규 공고 · 채팅 · 계약 알림',
                  tint: 'bg-slate-100 text-slate-600',
                },
              ].map((menu) => {
                const Icon = menu.icon;
                return (
                  <Link
                    key={menu.href}
                    href={menu.href}
                    className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${menu.tint}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13px] font-bold text-slate-900 truncate">{menu.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{menu.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </Link>
                );
              })}
            </section>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full h-11 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 transition-colors"
            >
              <LogOut className="w-4 h-4" /> 로그아웃
            </button>
          </>
        )}
      </div>
    </MobileShell>
  );
}
