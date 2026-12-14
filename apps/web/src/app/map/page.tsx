'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { WageType } from '@rpm/shared';
import { Compass, List, Map as MapIcon, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { MapClusterMarker, NaverMapView } from '@/components/map/NaverMapView';
import { ApiError, apiRequest } from '@/lib/api-client';

interface CategoryItem {
  id: string;
  code: string;
  name: string;
}

interface NearbyJobItem {
  id: string;
  title: string;
  workDate: string;
  startTime: string;
  endTime: string;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  beginnerOk: boolean;
  isSameDay: boolean;
  mealProvided: boolean;
  category: { id: string; code: string; name: string };
  location: { address: string; latitude: number; longitude: number };
  distanceKm: number;
}

const RADIUS_OPTIONS = [1, 3, 5, 10, 20, 30];
const WAGE_LABELS: Record<WageType, string> = {
  HOURLY: '시급',
  DAILY: '일급',
  PER_TASK: '건별',
};

const DEFAULT_FALLBACK_CENTER = {
  latitude: 37.4979,
  longitude: 127.0276,
  label: '서울 강남역',
};

export default function MapSearchPage() {
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [showFilters, setShowFilters] = useState(false);
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  const [center, setCenter] = useState(DEFAULT_FALLBACK_CENTER);
  const [locating, setLocating] = useState(true);
  const [addressQuery, setAddressQuery] = useState('');
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [radius, setRadius] = useState(5);
  const [categoryId, setCategoryId] = useState('');
  const [beginnerOk, setBeginnerOk] = useState(false);
  const [mealProvided, setMealProvided] = useState(false);
  const [sort, setSort] = useState<'distance' | 'latest' | 'wage_desc' | 'start_time'>('distance');

  const [jobs, setJobs] = useState<NearbyJobItem[]>([]);
  const [clusters, setClusters] = useState<MapClusterMarker[]>([]);
  const [selectedJob, setSelectedJob] = useState<NearbyJobItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const activeFilterCount =
    (categoryId ? 1 : 0) + (beginnerOk ? 1 : 0) + (mealProvided ? 1 : 0) + (sort !== 'distance' ? 1 : 0);

  const requestCurrentLocation = useCallback((isInitial = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocating(false);
      if (!isInitial) {
        setNotice('브라우저 위치 정보를 지원하지 않습니다. 상단 검색창을 이용해 주세요.');
      }
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: '현재 위치 (GPS)',
        });
        setNotice(null);
        setLocating(false);
      },
      () => {
        setLocating(false);
        if (!isInitial) {
          setNotice('현재 위치 권한을 확인할 수 없어 기본 위치(강남역)로 표시합니다.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  }, []);

  useEffect(() => {
    requestCurrentLocation(true);
  }, [requestCurrentLocation]);

  useEffect(() => {
    apiRequest<CategoryItem[]>('/categories', { method: 'GET', auth: 'none' })
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  const fetchResults = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        latitude: String(center.latitude),
        longitude: String(center.longitude),
        radius: String(radius),
        sort,
        ...(categoryId ? { categoryId } : {}),
        ...(beginnerOk ? { beginnerOk: 'true' } : {}),
        ...(mealProvided ? { mealProvided: 'true' } : {}),
      });

      const [nearbyRes, mapRes] = await Promise.all([
        apiRequest<{ items: NearbyJobItem[] }>(`/jobs/nearby?${qs.toString()}`, {
          method: 'GET',
          auth: 'none',
        }),
        apiRequest<{ clusters: MapClusterMarker[] }>(`/jobs/map?${qs.toString()}`, {
          method: 'GET',
          auth: 'none',
        }),
      ]);

      setJobs(nearbyRes.items);
      setClusters(mapRes.clusters);
      setSelectedJob((prev) =>
        prev && nearbyRes.items.some((j) => j.id === prev.id) ? prev : null,
      );
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : '주변 일자리 검색 중 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  }, [center.latitude, center.longitude, radius, categoryId, beginnerOk, mealProvided, sort]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const handleGeocodeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = addressQuery.trim();
    if (!trimmed) return;

    setSearchingAddress(true);
    setNotice(null);
    try {
      const geo = await apiRequest<{ address: string; latitude: number; longitude: number }>(
        `/locations/geocode?query=${encodeURIComponent(trimmed)}`,
        { method: 'GET', auth: 'none' },
      );
      setCenter({ latitude: geo.latitude, longitude: geo.longitude, label: geo.address });
    } catch (err) {
      setNotice(
        err instanceof ApiError
          ? err.message
          : '지역·지하철역 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.',
      );
    } finally {
      setSearchingAddress(false);
    }
  };

  const handleSelectJobById = useCallback(
    (jobId: string) => {
      const found = jobs.find((j) => j.id === jobId);
      if (found) setSelectedJob(found);
    },
    [jobs],
  );

  return (
    <MobileShell headerTitle="주변 일자리 지도">
      <div className="px-3.5 pt-2.5 pb-4 space-y-2.5">
        {/* Compact Search + GPS Bar */}
        <form onSubmit={handleGeocodeSearch} className="flex gap-1.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              placeholder="지역·지하철역 검색 (예: 강남역, 판교역, 수원역)"
              className="rpm-input h-10 pl-9 pr-3 text-xs font-medium bg-white shadow-xs"
            />
          </div>
          <button
            type="submit"
            disabled={searchingAddress}
            className="rpm-btn-primary px-3.5 h-10 rounded-xl text-xs font-bold shrink-0"
          >
            {searchingAddress ? '...' : '검색'}
          </button>
          <button
            type="button"
            onClick={() => requestCurrentLocation(false)}
            title="내 현재 위치로 이동"
            className="w-10 h-10 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-indigo-600 hover:bg-indigo-50 transition-colors shrink-0"
          >
            <Compass className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
          </button>
        </form>

        {/* Minimized 1-Row Control Strip (Radius + Collapsible Filter + Map/List Toggle) */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <select
              aria-label="검색 반경 선택"
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="h-8 px-2.5 rounded-lg bg-slate-900 text-white text-[11px] font-bold shadow-xs cursor-pointer"
            >
              {RADIUS_OPTIONS.map((km) => (
                <option key={km} value={km}>
                  반경 {km}km
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all shrink-0 ${
                showFilters || activeFilterCount > 0
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>필터</span>
              {activeFilterCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <span className="text-[11px] text-slate-500 truncate flex items-center gap-1 pl-0.5">
              <MapPin className="w-3 h-3 text-indigo-600 shrink-0" />
              <span className="truncate max-w-[115px] font-semibold text-slate-700">{center.label}</span>
              <strong className="text-indigo-700 shrink-0 tabular-nums">{jobs.length}건</strong>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
            className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 shadow-xs text-slate-800 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-50 shrink-0"
          >
            {viewMode === 'map' ? (
              <>
                <List className="w-3.5 h-3.5 text-indigo-600" /> 목록
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5 text-indigo-600" /> 지도
              </>
            )}
          </button>
        </div>

        {/* Collapsible Filter Panel (hidden by default so map stays huge) */}
        {showFilters && (
          <div className="rpm-card p-3 space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <option value="">전체 업종</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="h-9 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
              >
                <option value="distance">거리순</option>
                <option value="latest">최신순</option>
                <option value="wage_desc">급여순</option>
                <option value="start_time">시작시간순</option>
              </select>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setBeginnerOk((v) => !v)}
                  className={`px-3 h-8 rounded-lg border text-[11px] font-bold transition-all ${
                    beginnerOk
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  초보가능
                </button>
                <button
                  type="button"
                  onClick={() => setMealProvided((v) => !v)}
                  className={`px-3 h-8 rounded-lg border text-[11px] font-bold transition-all ${
                    mealProvided
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  식사제공
                </button>
              </div>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCategoryId('');
                    setSort('distance');
                    setBeginnerOk(false);
                    setMealProvided(false);
                  }}
                  className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
                >
                  초기화
                </button>
              )}
            </div>
          </div>
        )}

        {notice && (
          <div className="px-3 py-2 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[11px] font-medium text-amber-900 flex items-center justify-between gap-2">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="알림 닫기"
              className="text-amber-700 hover:text-amber-900 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Map or Synced List View */}
        {viewMode === 'map' ? (
          <div className="space-y-2.5">
            <div className="rounded-2xl overflow-hidden shadow-md border border-slate-200/80">
              <NaverMapView
                center={center}
                radiusKm={radius}
                jobs={jobs}
                clusters={clusters}
                selectedJobId={selectedJob?.id ?? null}
                onSelectJob={handleSelectJobById}
                loading={loading}
              />
            </div>

            {selectedJob ? (
              <div className="rpm-card p-3.5 space-y-2.5 border-indigo-200/80 relative">
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  aria-label="선택 공고 닫기"
                  className="absolute right-3 top-3 w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <div className="flex items-center justify-between gap-2 pr-7">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {selectedJob.category.name}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                      {selectedJob.distanceKm}km
                    </span>
                  </div>
                  <span className="text-[15px] font-extrabold text-indigo-700 tabular-nums">
                    {WAGE_LABELS[selectedJob.wageType]} {selectedJob.wageAmount.toLocaleString()}원
                  </span>
                </div>
                <div>
                  <h2 className="text-[14px] font-extrabold text-slate-900 leading-snug">
                    {selectedJob.title}
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {selectedJob.workDate} · {selectedJob.startTime}~{selectedJob.endTime} ·{' '}
                    {selectedJob.location.address}
                  </p>
                </div>
                <Link
                  href={`/jobs/${selectedJob.id}`}
                  className="rpm-btn-primary block w-full text-center py-2.5 rounded-xl text-xs font-bold"
                >
                  상세 보기 및 지원하기
                </Link>
              </div>
            ) : jobs.length === 0 && !loading ? (
              <div className="px-3.5 py-2.5 rounded-xl bg-white border border-slate-200/80 text-center text-[11px] text-slate-500">
                현재 반경({radius}km) 내 모집 중인 일자리가 없습니다. 반경을 넓혀 보세요.
              </div>
            ) : null}
          </div>
        ) : (
          <div className="space-y-2.5">
            {jobs.length === 0 ? (
              <div className="rpm-card py-12 text-center text-xs text-slate-500">
                조건에 맞는 일자리가 없습니다.
              </div>
            ) : (
              jobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="rpm-card block p-4 space-y-2 hover:border-indigo-300 transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                        {job.category.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                        {job.distanceKm}km
                      </span>
                    </div>
                    <span className="text-[15px] font-extrabold text-indigo-700 tabular-nums">
                      {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                    </span>
                  </div>
                  <h2 className="text-[15px] font-bold text-slate-900 leading-snug">{job.title}</h2>
                  <p className="text-xs text-slate-500">
                    {job.workDate} · {job.startTime}~{job.endTime} · {job.location.address}
                  </p>
                </Link>
              ))
            )}
          </div>
        )}
      </div>
    </MobileShell>
  );
}
