'use client';

import { useEffect, useState } from 'react';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  FileSignature,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiRequest } from '@/lib/api-client';

interface DashboardData {
  totalUsers: number;
  workerCount: number;
  employerCount: number;
  openJobs: number;
  signedContracts: number;
  completedWorks: number;
  openViolations: number;
  openDisputes: number;
  recentLogs: Array<{
    id: string;
    action: string;
    targetType: string;
    targetId: string | null;
    reason: string | null;
    createdAt: string;
    adminUser: { name: string; email: string };
  }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    apiRequest<DashboardData>('/admin/dashboard', { method: 'GET', auth: 'admin' })
      .then(setData)
      .catch(() => undefined);
  }, []);

  const cards = [
    { label: '전체 회원', value: data?.totalUsers ?? '-', icon: Users, tint: 'bg-indigo-50 text-indigo-600' },
    { label: '구직자 역할', value: data?.workerCount ?? '-', icon: UserCheck, tint: 'bg-blue-50 text-blue-600' },
    { label: '구인자 역할', value: data?.employerCount ?? '-', icon: Briefcase, tint: 'bg-emerald-50 text-emerald-600' },
    { label: '모집 중 공고', value: data?.openJobs ?? '-', icon: Activity, tint: 'bg-sky-50 text-sky-600' },
    { label: '체결 계약 건수', value: data?.signedContracts ?? '-', icon: FileSignature, tint: 'bg-violet-50 text-violet-600' },
    { label: '근무 완료 건수', value: data?.completedWorks ?? '-', icon: CheckCircle2, tint: 'bg-teal-50 text-teal-600' },
    { label: '미처리 신고', value: data?.openViolations ?? '-', icon: ShieldAlert, tint: 'bg-amber-50 text-amber-600' },
    { label: '진행 중 분쟁', value: data?.openDisputes ?? '-', icon: ShieldAlert, tint: 'bg-rose-50 text-rose-600' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">운영 대시보드</h2>
        <p className="text-sm text-slate-500 mt-1">
          RPM 플랫폼 실시간 거래 지표 및 관리자 감사 로그 현황입니다.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {cards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rpm-card p-3.5 sm:p-5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] sm:text-xs font-semibold text-slate-500 truncate">{stat.label}</p>
                <p className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-1.5 sm:mt-2 tabular-nums">{stat.value}</p>
              </div>
              <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 ${stat.tint}`}>
                <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <section className="rpm-card p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">최근 관리자 작업 감사 로그 (admin_logs)</h3>
          <span className="text-[11px] text-slate-400 md:hidden">← 좌우 스크롤 →</span>
        </div>
        {!data?.recentLogs.length ? (
          <p className="text-xs text-slate-400 py-4">기록된 관리자 작업 로그가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0 px-4 sm:px-0">
            <table className="w-full text-xs text-left whitespace-nowrap">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-3">작업</th>
                  <th className="py-2.5 px-3">대상</th>
                  <th className="py-2.5 px-3">사유</th>
                  <th className="py-2.5 px-3">관리자</th>
                  <th className="py-2.5 px-3">일시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono font-bold text-slate-800">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {log.targetType} {log.targetId ? `#${log.targetId.slice(0, 8)}` : ''}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{log.reason ?? '-'}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">{log.adminUser.name}</td>
                    <td className="py-2.5 px-3 text-slate-400 tabular-nums">
                      {new Date(log.createdAt).toLocaleString('ko-KR')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
