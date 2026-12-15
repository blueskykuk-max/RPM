'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { JobPostStatus, WageType } from '@rpm/shared';
import {
  Briefcase,
  Calendar,
  Clock,
  MapPin,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface CategoryItem {
  id: string;
  code: string;
  name: string;
}

interface JobListItem {
  id: string;
  title: string;
  description: string;
  workDate: string;
  startTime: string;
  endTime: string;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  beginnerOk: boolean;
  isSameDay: boolean;
  mealProvided: boolean;
  status: JobPostStatus;
  category: { id: string; code: string; name: string };
  location: { address: string; detailAddress?: string | null };
  _count?: { applications: number; selections: number };
}

const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

const STATUS_TABS = [
  { value: 'ALL', label: '전체' },
  { value: JobPostStatus.OPEN, label: '모집중' },
  { value: JobPostStatus.CLOSED, label: '모집마감' },
] as const;

export default function AllJobsListPage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 조회 조건 상태 (항상 화면에 표시)
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [status, setStatus] = useState<string>('ALL');
  const [categoryId, setCategoryId] = useState('');
  const [wageType, setWageType] = useState('');
  const [sort, setSort] = useState<'latest' | 'wage_desc' | 'work_date'>('latest');
  const [beginnerOk, setBeginnerOk] = useState(false);
  const [mealProvided, setMealProvided] = useState(false);
  const [isSameDay, setIsSameDay] = useState(false);

  useEffect(() => {
    apiRequest<CategoryItem[]>('/categories', { method: 'GET', auth: 'none' })
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (status && status !== 'ALL') qs.set('status', status);
      if (categoryId) qs.set('categoryId', categoryId);
      if (wageType) qs.set('wageType', wageType);
      if (appliedKeyword.trim()) qs.set('q', appliedKeyword.trim());
      if (beginnerOk) qs.set('beginnerOk', 'true');
      if (mealProvided) qs.set('mealProvided', 'true');
      if (isSameDay) qs.set('isSameDay', 'true');
      qs.set('sort', sort);

      const res = await apiRequest<{ items: JobListItem[]; total: number }>(
        `/jobs?${qs.toString()}`,
        { method: 'GET', auth: 'none' },
      );
      setJobs(res.items ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '구인 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [status, categoryId, wageType, appliedKeyword, beginnerOk, mealProvided, isSameDay, sort]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedKeyword(keyword);
  };

  const handleReset = () => {
    setKeyword('');
    setAppliedKeyword('');
    setStatus('ALL');
    setCategoryId('');
    setWageType('');
    setSort('latest');
    setBeginnerOk(false);
    setMealProvided(false);
    setIsSameDay(false);
  };

  return (
    <MobileShell headerTitle="구인 목록">
      <div className="p-4 space-y-4">
        {/* 상단 타이틀 & 지도 바로가기 */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">전체 구인 현황</h1>
            <p className="text-[11px] text-slate-500">조건별로 전국 구인 공고를 한눈에 조회하세요</p>
          </div>
          <Link
            href="/map"
            className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold flex items-center gap-1 hover:bg-indigo-100"
          >
            <MapPin className="w-3.5 h-3.5" /> 지도보기
          </Link>
        </div>

        {/* 조회 조건 패널 (항상 표시) */}
        <section className="rpm-card p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
              조회 조건
            </span>
            <button
              type="button"
              onClick={handleReset}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> 초기화
            </button>
          </div>

          {/* 검색어 입력 */}
          <form onSubmit={handleSearchSubmit} className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="공고명, 지역(강남, 가양역 등), 업종 검색"
                className="rpm-input h-9 pl-8 pr-3 text-xs"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 h-9 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0 hover:bg-slate-800"
            >
              조회
            </button>
          </form>

          {/* 모집 상태 탭 */}
          <div className="flex gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatus(tab.value)}
                className={`flex-1 h-8 rounded-lg text-xs font-bold border transition-colors ${
                  status === tab.value
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* 업종 · 급여유형 · 정렬 셀렉트 */}
          <div className="grid grid-cols-3 gap-1.5">
            <select
              aria-label="업종 선택"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
            >
              <option value="">전체 업종</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="급여 유형 선택"
              value={wageType}
              onChange={(e) => setWageType(e.target.value)}
              className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
            >
              <option value="">전체 급여</option>
              <option value={WageType.DAILY}>일급</option>
              <option value={WageType.HOURLY}>시급</option>
              <option value={WageType.PER_TASK}>건별</option>
            </select>

            <select
              aria-label="정렬 기준 선택"
              value={sort}
              onChange={(e) => setSort(e.target.value as 'latest' | 'wage_desc' | 'work_date')}
              className="h-9 px-2 rounded-xl border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
            >
              <option value="latest">최신 등록순</option>
              <option value="wage_desc">급여 높은순</option>
              <option value="work_date">작업일 빠른순</option>
            </select>
          </div>

          {/* 빠른 옵션 토글 */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {[
              { label: '초보가능', active: beginnerOk, toggle: () => setBeginnerOk((v) => !v) },
              { label: '식사제공', active: mealProvided, toggle: () => setMealProvided((v) => !v) },
              { label: '당일작업', active: isSameDay, toggle: () => setIsSameDay((v) => !v) },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={opt.toggle}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                  opt.active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </section>

        {/* 결과 건수 */}
        <div className="flex items-center justify-between px-0.5 text-xs text-slate-500">
          <span>
            조회 결과 <strong className="text-slate-900">{jobs.length}건</strong>
          </span>
          {appliedKeyword && (
            <span className="text-[11px] text-indigo-600 font-semibold">
              검색어: &ldquo;{appliedKeyword}&rdquo;
            </span>
          )}
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* 구인 공고 리스트 */}
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">구인 목록을 불러오는 중...</div>
        ) : jobs.length === 0 ? (
          <div className="rpm-card py-12 px-6 text-center space-y-2.5">
            <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-bold text-slate-800">조건에 맞는 구인 공고가 없습니다</p>
            <button
              type="button"
              onClick={handleReset}
              className="px-4 h-9 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              조회 조건 초기화
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <Link
                key={job.id}
                href={`/jobs/${job.id}`}
                className="rpm-card block p-4 space-y-2.5 hover:border-indigo-300 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {job.category.name}
                    </span>
                    {job.beginnerOk && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-semibold">
                        초보가능
                      </span>
                    )}
                    {job.mealProvided && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        식사제공
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                      job.status === JobPostStatus.OPEN
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {job.status === JobPostStatus.OPEN ? '모집중' : '모집마감'}
                  </span>
                </div>

                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    {job.title}
                  </h2>
                  <span className="text-sm font-extrabold text-blue-600 shrink-0 tabular-nums">
                    {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                  </span>
                </div>

                <div className="text-xs text-slate-600 space-y-1 pt-1.5 border-t border-slate-100">
                  <p className="flex items-center gap-3 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {job.workDate.slice(0, 10)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {job.startTime}~{job.endTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      모집 {job.recruitCount}명
                      {job._count ? ` (지원 ${job._count.applications})` : ''}
                    </span>
                  </p>
                  <p className="flex items-center gap-1 text-[11px] text-slate-500 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    {job.location.address}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
