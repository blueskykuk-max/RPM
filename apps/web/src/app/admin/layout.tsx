'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  FileText,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Star,
  Users,
} from 'lucide-react';
import { AdminProfile, apiRequest, tokenStorage } from '@/lib/api-client';

const ADMIN_MENUS = [
  { href: '/admin', label: '대시보드', icon: LayoutDashboard },
  { href: '/admin/users', label: '회원 관리', icon: Users },
  { href: '/admin/jobs', label: '구인정보 관리', icon: Briefcase },
  { href: '/admin/contracts', label: '계약 관리', icon: FileText },
  { href: '/admin/disputes', label: '신고 및 분쟁', icon: ShieldAlert },
  { href: '/admin/reviews', label: '후기 관리', icon: Star },
  { href: '/admin/settings', label: '운영 정책', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLoginPage = pathname === '/admin/login';

  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [checking, setChecking] = useState(!isLoginPage);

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

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex">
      <aside className="w-64 bg-[#0B1120] text-slate-200 flex flex-col shrink-0 border-r border-slate-800/80">
        <div className="h-18 px-6 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-black text-xs flex items-center justify-center shadow-lg shadow-indigo-900/50">
            RPM
          </div>
          <div>
            <Link href="/admin" className="font-bold text-base tracking-tight text-white block leading-tight">
              RPM Console
            </Link>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-indigo-400">
              Operations Suite
            </span>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1.5">
          {ADMIN_MENUS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] transition-all ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-semibold shadow-md shadow-indigo-950/60'
                    : 'text-slate-400 hover:bg-slate-800/70 hover:text-white font-medium'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
          <Link
            href="/"
            className="flex items-center justify-center py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors"
          >
            ← 모바일 앱으로 이동
          </Link>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-18 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-8 flex items-center justify-between sticky top-0 z-20">
          <div>
            <h1 className="text-base font-bold text-slate-900 tracking-tight">RPM 운영 관리자 콘솔</h1>
            <p className="text-[11px] text-slate-500">실시간 거래·계약·신고 통합 관제 시스템</p>
          </div>
          <div className="flex items-center gap-4">
            {admin && (
              <div className="text-right">
                <p className="text-xs font-bold text-slate-900">{admin.name}</p>
                <p className="text-[10px] font-semibold text-indigo-600">{admin.role}</p>
              </div>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> 로그아웃
            </button>
          </div>
        </header>
        <main className="flex-1 p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
