'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Briefcase,
  Building2,
  ClipboardList,
  HardHat,
  Home,
  MapPin,
  MessageCircle,
  PlusCircle,
  User,
} from 'lucide-react';
import { UserRole } from '@rpm/shared';
import { useAuth } from '@/contexts/AuthContext';

interface MobileShellProps {
  children: React.ReactNode;
  activeRole?: UserRole;
  headerTitle?: string;
}

const WORKER_TABS = [
  { href: '/', label: '홈', icon: Home },
  { href: '/map', label: '지도', icon: MapPin },
  { href: '/applications', label: '구직내역', icon: ClipboardList },
  { href: '/chat', label: '채팅', icon: MessageCircle },
  { href: '/mypage', label: '마이', icon: User },
];

const EMPLOYER_TABS = [
  { href: '/', label: '홈', icon: Home },
  { href: '/jobs/new', label: '구인등록', icon: PlusCircle },
  { href: '/jobs/manage', label: '구인관리', icon: Briefcase },
  { href: '/chat', label: '채팅', icon: MessageCircle },
  { href: '/mypage', label: '마이', icon: User },
];

export function MobileShell({
  children,
  activeRole: overrideRole,
  headerTitle = '공수래',
}: MobileShellProps) {
  const pathname = usePathname();
  const { activeRole: contextRole, user } = useAuth();
  const effectiveRole = overrideRole ?? contextRole;
  const isEmployer = effectiveRole === UserRole.EMPLOYER;
  const tabs = isEmployer ? EMPLOYER_TABS : WORKER_TABS;

  return (
    <div className="min-h-screen flex justify-center sm:py-5 sm:px-4">
      <div className="w-full max-w-[460px] min-h-screen sm:min-h-[calc(100vh-2.5rem)] bg-[#F8FAFC] sm:rounded-[32px] sm:border sm:border-slate-200/80 sm:shadow-[0_30px_80px_-24px_rgba(15,23,42,0.28)] flex flex-col relative overflow-x-clip">
        {/* Frosted-Glass Top Navigation */}
        <header className="sticky top-0 z-30 h-16 px-5 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 flex items-center justify-between sm:rounded-t-[32px]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/" className="flex items-center gap-2 shrink-0 group">
              <img
                src="/icon-192.png?v=3"
                alt="공수래 앱 아이콘"
                className="w-9 h-9 rounded-xl object-cover shadow-sm ring-1 ring-slate-200/80 group-hover:scale-105 transition-transform"
              />
            </Link>
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-slate-900 tracking-tight truncate">
                {headerTitle === '공수래' || headerTitle === 'RPM' ? '공수래' : headerTitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/notifications"
              aria-label="알림함"
              className="w-9 h-9 rounded-full bg-slate-100/80 hover:bg-slate-200/70 flex items-center justify-center text-slate-600 transition-colors"
            >
              <Bell className="w-4 h-4" />
            </Link>
            <Link
              href={user ? '/mypage' : '/auth/login'}
              data-testid="active-role-badge"
              title={isEmployer ? '구인자 모드' : '구직자 모드'}
              aria-label={`${isEmployer ? '구인자 모드' : '구직자 모드'} · ${user?.name ?? '로그인'}`}
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-full border tracking-tight transition-colors ${
                isEmployer
                  ? 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100/80'
                  : 'bg-indigo-50/90 text-indigo-700 border-indigo-200/80 hover:bg-indigo-100/80'
              }`}
            >
              {isEmployer ? (
                <Building2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <HardHat className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="max-w-[84px] truncate">{user?.name ?? '로그인'}</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 pb-24">{children}</main>

        {/* Floating Frosted-Glass Bottom 5-Tab Bar */}
        <nav
          aria-label="하단 메뉴"
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] bg-white/92 backdrop-blur-xl border-t border-slate-200/80 px-2 py-1.5 grid grid-cols-5 z-30 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)] sm:rounded-b-[32px]"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              tab.href === '/' ? pathname === '/' : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center justify-center py-1.5 rounded-2xl gap-1 text-[11px] transition-all ${
                  isActive
                    ? isEmployer
                      ? 'text-emerald-700 font-bold bg-emerald-50/80'
                      : 'text-indigo-700 font-bold bg-indigo-50/80'
                    : 'text-slate-500 font-medium hover:text-slate-800 hover:bg-slate-100/60'
                }`}
              >
                <Icon className={`w-[19px] h-[19px] ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span className="leading-none">{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
