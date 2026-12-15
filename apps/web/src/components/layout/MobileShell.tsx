'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Briefcase,
  Building2,
  Check,
  ChevronDown,
  ClipboardList,
  HardHat,
  Home,
  List,
  LogOut,
  MapPin,
  MessageCircle,
  PlusCircle,
  Settings,
  User,
  UserCog,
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
  { href: '/jobs', label: '목록', icon: List },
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
  const router = useRouter();
  const { activeRole: contextRole, user, switchRole, logout } = useAuth();
  const effectiveRole = overrideRole ?? contextRole;
  const isEmployer = effectiveRole === UserRole.EMPLOYER;
  const tabs = isEmployer ? EMPLOYER_TABS : WORKER_TABS;

  const [menuOpen, setMenuOpen] = useState(false);
  const [switching, setSwitching] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const handleModeSwitch = async (role: UserRole) => {
    if (!user || role === effectiveRole || switching) return;
    setSwitching(true);
    try {
      await switchRole(role);
      setMenuOpen(false);
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    router.push('/auth/login');
  };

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

          <div className="flex items-center gap-2 shrink-0 relative" ref={menuRef}>
            <Link
              href="/notifications"
              aria-label="알림함"
              className="w-9 h-9 rounded-full bg-slate-100/80 hover:bg-slate-200/70 flex items-center justify-center text-slate-600 transition-colors"
            >
              <Bell className="w-4 h-4" />
            </Link>

            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  data-testid="active-role-badge"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  title={`${isEmployer ? '구인자 모드' : '구직자 모드'} · 메뉴 열기`}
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
                  <span className="max-w-[76px] truncate">{user.name}</span>
                  <ChevronDown
                    className={`w-3 h-3 shrink-0 transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-12 w-64 rounded-2xl bg-white border border-slate-200/90 shadow-xl shadow-slate-900/15 p-3 space-y-3 z-50"
                  >
                    {/* 사용자 요약 */}
                    <div className="px-2 pt-0.5 pb-2 border-b border-slate-100">
                      <p className="text-xs font-extrabold text-slate-900 truncate">{user.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">{user.phoneNumber}</p>
                    </div>

                    {/* 서비스 모드 전환 */}
                    <div className="space-y-1.5">
                      <p className="px-1 text-[10px] font-bold text-slate-400">서비스 모드 전환</p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={switching}
                          onClick={() => handleModeSwitch(UserRole.WORKER)}
                          className={`h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                            !isEmployer
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
                          }`}
                        >
                          <HardHat className="w-3.5 h-3.5" />
                          구직자
                          {!isEmployer && <Check className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          disabled={switching}
                          onClick={() => handleModeSwitch(UserRole.EMPLOYER)}
                          className={`h-9 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 border transition-all ${
                            isEmployer
                              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          구인자
                          {isEmployer && <Check className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>

                    {/* 등록 정보 변경 메뉴 */}
                    <div className="space-y-0.5 pt-1 border-t border-slate-100">
                      <p className="px-1 pb-1 text-[10px] font-bold text-slate-400">등록 정보 변경</p>
                      <Link
                        href="/profile/account"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100/80 transition-colors"
                      >
                        <UserCog className="w-3.5 h-3.5 text-slate-500" />
                        내 등록 정보 변경
                      </Link>
                      <Link
                        href={isEmployer ? '/profile/employer' : '/profile/worker'}
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100/80 transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5 text-slate-500" />
                        {isEmployer ? '구인자(사업장) 정보 수정' : '구직자 프로필 수정'}
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        로그아웃
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <Link
                href="/auth/login"
                data-testid="active-role-badge"
                title="로그인"
                className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-full border bg-indigo-50/90 text-indigo-700 border-indigo-200/80 hover:bg-indigo-100/80 tracking-tight transition-colors"
              >
                <HardHat className="w-3.5 h-3.5 shrink-0" />
                <span>로그인</span>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 pb-24">{children}</main>

        {/* Floating Frosted-Glass Bottom 5-Tab Bar */}
        <nav
          aria-label="하단 메뉴"
          className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[460px] bg-white/92 backdrop-blur-xl border-t border-slate-200/80 px-1.5 py-1.5 grid ${
            tabs.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
          } z-30 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.12)] sm:rounded-b-[32px]`}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive =
              tab.href === '/'
                ? pathname === '/'
                : tab.href === '/jobs'
                  ? pathname === '/jobs'
                  : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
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
