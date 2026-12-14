'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldAlert,
  Star,
  Users,
  X,
} from 'lucide-react';
import { AdminProfile, apiRequest, tokenStorage } from '@/lib/api-client';

const ADMIN_MENUS = [
  { href: '/admin', label: '대시보드', shortLabel: '대시보드', icon: LayoutDashboard },
  { href: '/admin/users', label: '회원 관리', shortLabel: '회원', icon: Users },
  { href: '/admin/jobs', label: '구인정보 관리', shortLabel: '구인', icon: Briefcase },
  { href: '/admin/contracts', label: '계약 관리', shortLabel: '계약', icon: FileText },
  { href: '/admin/disputes', label: '신고 및 분쟁', shortLabel: '신고', icon: ShieldAlert },
  { href: '/admin/reviews', label: '후기 관리', shortLabel: '후기', icon: Star },
  { href: '/admin/settings', label: '운영 정책', shortLabel: '정책', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/admin/login';

  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(!isLoginPage);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.innerWidth >= 768) {
      setSidebarOpen(true);
    }
  }, []);

  useEffect(() => {
    if (isLoginPage) {
      setChecking(false);
      return;
    }

    const token = tokenStorage.getAdminToken();
    if (!token) {
      router.replace('/admin/login');
      return;
    }

    let cancelled = false;
    apiRequest<AdminProfile>('/admin/auth/me', { method: 'GET', auth: 'admin' })
      .then((profile) => {
        if (!cancelled) {
          setAdmin(profile);
          setChecking(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          tokenStorage.clearAdminToken();
          router.replace('/admin/login');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isLoginPage, router]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (checking) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-sm text-slate-400">
        관리자 세션을 안전하게 확인하는 중...
      </div>
    );
  }

  const handleLogout = () => {
    tokenStorage.clearAdminToken();
    setAdmin(null);
    router.replace('/admin/login');
  };

  const handleMobileNavClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex relative overflow-x-hidden">
      {/* 모바일 사이드바 백드롭 */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px] z-30 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 좌측 콘솔 메뉴 (모바일: 슬라이드 드로어, 데스크톱: 접기/펼치기 가능) */}
      {sidebarOpen && (
        <aside className="fixed inset-y-0 left-0 z-40 w-64 md:static md:z-auto bg-[#0B1120] text-slate-200 flex flex-col shrink-0 border-r border-slate-800/80 shadow-2xl md:shadow-none">
          <div className="h-16 md:h-18 px-5 flex items-center justify-between border-b border-slate-800/80">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-black text-xs flex items-center justify-center shadow-lg shadow-indigo-900/50 shrink-0">
                RPM
              </div>
              <div className="min-w-0">
                <Link
                  href="/admin"
                  onClick={handleMobileNavClick}
                  className="font-bold text-base tracking-tight text-white block leading-tight truncate"
                >
                  RPM Console
                </Link>
                <span className="text-[10px] font-semibold tracking-wider uppercase text-indigo-400">
                  Operations Suite
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="좌측 메뉴 숨기기"
              title="좌측 메뉴 숨기기"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4 md:hidden" />
              <PanelLeftClose className="w-4 h-4 hidden md:block" />
            </button>
          </div>
          <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
            {ADMIN_MENUS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={handleMobileNavClick}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-all ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-semibold shadow-md shadow-indigo-950/60'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-white font-medium'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
            <Link
              href="/"
              onClick={handleMobileNavClick}
              className="flex items-center justify-center py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
            >
              ← 모바일 앱으로 이동
            </Link>
          </div>
        </aside>
      )}

      <div className="flex-1 flex flex-col min-w-0 w-full">
        <header className="h-14 md:h-18 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-3 sm:px-6 md:px-8 flex items-center justify-between gap-2 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label={sidebarOpen ? '좌측 메뉴 숨기기' : '좌측 메뉴 열기'}
              title={sidebarOpen ? '좌측 메뉴 숨기기' : '좌측 메뉴 열기'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight truncate">
                RPM 운영 관리자 콘솔
              </h1>
              <p className="text-[11px] text-slate-500 hidden sm:block truncate">
                실시간 거래·계약·신고 통합 관제 시스템
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-4 shrink-0">
            {admin && (
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900">{admin.name}</p>
                <p className="text-[10px] font-semibold text-indigo-600">{admin.role}</p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 sm:px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">로그아웃</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 md:p-8 pb-24 max-w-7xl w-full mx-auto min-w-0">
          {children}
        </main>
      </div>

      {/* 하단 아이콘 네비게이션 바 (모바일 항상 표시, 데스크톱에서는 좌측 메뉴 숨김 시 표시) */}
      <nav
        aria-label="관리자 콘솔 하단 메뉴"
        className={`fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] pb-[env(safe-area-inset-bottom)] ${
          sidebarOpen ? 'md:hidden' : ''
        }`}
      >
        <div className="max-w-3xl mx-auto grid grid-cols-7">
          {ADMIN_MENUS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex flex-col items-center justify-center py-2 px-1 gap-1 transition-colors min-w-0 ${
                  active ? 'text-indigo-600' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-2 h-0.5 rounded-b-full bg-indigo-600" />
                )}
                <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span className="text-[10px] font-semibold leading-none truncate max-w-full">
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
