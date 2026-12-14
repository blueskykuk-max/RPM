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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="rpm-card p-5 flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                <p className="text-2xl font-extrabold text-slate-900 mt-2 tabular-nums">{stat.value}</p>
              </div>
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${stat.tint}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      <section className="rpm-card p-6 space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900">최근 관리자 작업 감사 로그 (admin_logs)</h3>
        {!data?.recentLogs.length ? (
          <p className="text-xs text-slate-400 py-4">기록된 관리자 작업 로그가 없습니다.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {data.recentLogs.map((log) => (
              <div key={log.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono font-bold text-slate-800">
                    {log.action}
                  </span>
                  <span className="text-slate-500 ml-2">
                    {log.targetType} {log.targetId ? `#${log.targetId.slice(0, 8)}` : ''}
                  </span>
                  {log.reason && <p className="text-slate-600 mt-1">사유: {log.reason}</p>}
                </div>
                <div className="text-right text-slate-400 shrink-0 tabular-nums">
                  <p className="font-semibold text-slate-700">{log.adminUser.name}</p>
                  <p>{new Date(log.createdAt).toLocaleString('ko-KR')}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
