'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { UserRole, WageType } from '@rpm/shared';
import {
  ArrowRight,
  Briefcase,
  ChevronRight,
  FileSignature,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/lib/api-client';

interface PreviewJob {
  id: string;
  title: string;
  workDate: string;
  startTime: string;
  endTime: string;
  wageType: WageType;
  wageAmount: number;
  category: { name: string };
  location: { address: string };
  distanceKm: number;
  mealProvided: boolean;
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

export default function HomePage() {
  const { user, activeRole } = useAuth();
  const [nearbyJobs, setNearbyJobs] = useState<PreviewJob[]>([]);

  useEffect(() => {
    apiRequest<{ items: PreviewJob[] }>(
      '/jobs/nearby?latitude=37.4979&longitude=127.0276&radius=15&size=4',
      { method: 'GET', auth: 'none' },
    )
      .then((res) => setNearbyJobs(res.items))
      .catch(() => undefined);
  }, []);

  return (
    <MobileShell headerTitle="RPM">
      <div className="p-5 space-y-6">
        {/* Flagship Dark Obsidian Hero Card */}
        <section className="rpm-hero-dark rounded-[26px] p-6 text-white relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-44 h-44 rounded-full bg-indigo-500/20 blur-2xl pointer-events-none" />
          <div className="absolute -left-8 -bottom-12 w-36 h-36 rounded-full bg-blue-500/15 blur-2xl pointer-events-none" />

          <div className="relative space-y-4">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-indigo-100">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              중개수수료 0% · 전국 실시간 직거래
            </div>

            <div className="rounded-2xl overflow-hidden border border-white/15 shadow-lg bg-slate-950/40">
              <img
                src="/images/hero-magnet-match.jpg"
                alt="사장님과 일꾼이 자석처럼 딱 붙는 RPM 직거래 매칭"
                className="w-full h-40 object-cover object-center"
              />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-[22px] font-extrabold leading-[1.3] tracking-tight">
                {user ? (
                  <>
                    {user.name}님,
                    <br />
                    오늘의 맞춤 일자리를 확인하세요
                  </>
                ) : (
                  <>
                    내 주변 일용직 매칭,
                    <br />
                    신뢰할 수 있는 직거래로
                  </>
                )}
              </h1>
              <p className="text-[13px] text-slate-300 leading-relaxed">
                GPS 반경 검색부터 불변 전자근로계약, 상호 평가까지
                <br />
                투명하고 안전한 일자리 거래를 시작하세요.
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              {activeRole === UserRole.EMPLOYER ? (
                <Link
                  href="/jobs/new"
                  className="flex-1 h-11 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:bg-slate-100 transition-colors"
                >
                  구인정보 등록하기 <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <Link
                  href="/map"
                  className="flex-1 h-11 rounded-xl bg-white text-slate-900 font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg hover:bg-slate-100 transition-colors"
                >
                  <MapPin className="w-4 h-4 text-indigo-600" /> 내 주변 일자리 지도
                </Link>
              )}
              {!user && (
                <Link
                  href="/auth/login"
                  className="px-4 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-xs flex items-center justify-center transition-colors"
                >
                  로그인
                </Link>
              )}
            </div>
          </div>
        </section>

        {/* Core Trust Pillars */}
        <section className="grid grid-cols-3 gap-2.5">
          {[
            { icon: ShieldCheck, label: '본인인증', sub: '100% 실명 거래', color: 'text-indigo-600 bg-indigo-50' },
            { icon: FileSignature, label: '전자계약', sub: 'SHA-256 PDF', color: 'text-emerald-600 bg-emerald-50' },
            { icon: Wallet, label: '최저임금', sub: '2026 기준 준수', color: 'text-amber-600 bg-amber-50' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rpm-card p-3.5 text-center space-y-1.5">
                <div className={`w-9 h-9 rounded-xl mx-auto flex items-center justify-center ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-slate-900">{item.label}</p>
                <p className="text-[10px] text-slate-500">{item.sub}</p>
              </div>
            );
          })}
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-2 gap-3">
          <Link
            href={user ? '/contracts' : '/auth/register'}
            className="rpm-card p-4 flex items-center justify-between hover:border-indigo-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">
                {user ? '전자계약서' : '빠른 회원가입'}
              </p>
              <p className="text-[11px] text-slate-500">
                {user ? '서명 및 PDF 확인' : '휴대폰 1분 인증'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            href={user ? '/work' : '/admin'}
            className="rpm-card p-4 flex items-center justify-between hover:border-slate-300 transition-all group"
          >
            <div className="space-y-0.5">
              <p className="text-[13px] font-bold text-slate-900">
                {user ? '근무 · 정산' : '관리자 콘솔'}
              </p>
              <p className="text-[11px] text-slate-500">
                {user ? '완료 및 급여 확인' : '운영 관제 웹'}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center group-hover:translate-x-0.5 transition-transform">
              <ChevronRight className="w-4 h-4" />
            </div>
          </Link>
        </section>

        {/* Live Nearby Jobs Showcase */}
        <section className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <div>
              <h2 className="text-[15px] font-extrabold text-slate-900 tracking-tight">
                지금 모집 중인 주변 일자리
              </h2>
              <p className="text-[11px] text-slate-500">실시간 PostGIS 위치 기반 추천</p>
            </div>
            <Link
              href="/map"
              className="text-xs font-bold text-indigo-600 flex items-center gap-0.5 hover:underline"
            >
              전체보기 <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {nearbyJobs.length === 0 ? (
            <div className="rpm-card p-6 text-center space-y-2">
              <Briefcase className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-500">지도에서 원하는 지역의 일자리를 검색해 보세요.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {nearbyJobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="rpm-card block p-4 hover:border-indigo-300 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {job.category.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {job.distanceKm}km
                      </span>
                      {job.mealProvided && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                          식사제공
                        </span>
                      )}
                    </div>
                    <span className="text-[13px] font-extrabold text-slate-900 tabular-nums">
                      {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                    </span>
                  </div>
                  <h3 className="text-[14px] font-bold text-slate-900 leading-snug">{job.title}</h3>
                  <p className="text-[11px] text-slate-500 truncate">
                    {job.workDate} · {job.startTime}~{job.endTime} · {job.location.address}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </MobileShell>
  );
}
