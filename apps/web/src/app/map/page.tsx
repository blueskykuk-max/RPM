'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { WageType } from '@rpm/shared';
import { Compass, List, Map as MapIcon, MapPin, Search, SlidersHorizontal } from 'lucide-react';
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
  label: '서울 강남역 (기본 위치)',
};

export default function MapSearchPage() {
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  const [center, setCenter] = useState(DEFAULT_FALLBACK_CENTER);
  const [locating, setLocating] = useState(true);
  const [addressQuery, setAddressQuery] = useState('');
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

  const requestCurrentLocation = useCallback((isInitial = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocating(false);
      if (!isInitial) {
        setNotice('브라우저 위치 정보를 지원하지 않습니다. 상단 주소 검색을 이용해 주세요.');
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
        setNotice(
          '현재 위치 권한이 거부되었거나 확인할 수 없어 기본 위치(강남역)로 표시합니다. 상단 주소 검색을 이용해 주세요.',
        );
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
        prev && nearbyRes.items.some((j) => j.id === prev.id) ? prev : nearbyRes.items[0] ?? null,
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
    if (!addressQuery.trim()) return;
    try {
      const geo = await apiRequest<{ address: string; latitude: number; longitude: number }>(
        `/locations/geocode?query=${encodeURIComponent(addressQuery)}`,
        { method: 'GET', auth: 'none' },
      );
      setCenter({ latitude: geo.latitude, longitude: geo.longitude, label: geo.address });
      setNotice(null);
    } catch {
      setNotice('주소 검색에 실패했습니다.');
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
      <div className="p-4 space-y-3.5">
        {/* Elevated Search + GPS Bar */}
        <form onSubmit={handleGeocodeSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              placeholder="지역·지하철역 검색 (예: 강남역, 홍대)"
              className="rpm-input h-11 pl-10 pr-3 text-xs font-medium bg-white shadow-xs"
            />
          </div>
          <button type="submit" className="rpm-btn-primary px-4 h-11 rounded-xl text-xs font-bold shrink-0">
            검색
          </button>
          <button
            type="button"
            onClick={() => requestCurrentLocation(false)}
            title="내 현재 위치로 이동"
            className="w-11 h-11 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-indigo-600 hover:bg-indigo-50 transition-colors shrink-0"
          >
            <Compass className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
          </button>
        </form>

        {notice && (
          <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200/80 text-[11px] font-medium text-amber-900">
            {notice}
          </div>
        )}

        {/* Radius Pills + Map/List Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadius(km)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition-all shrink-0 tabular-nums ${
                  radius === km
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                }`}
              >
                {km}km
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-xs text-slate-800 text-[11px] font-bold flex items-center gap-1.5 hover:bg-slate-50 shrink-0"
          >
            {viewMode === 'map' ? (
              <>
                <List className="w-3.5 h-3.5 text-indigo-600" /> 목록보기
              </>
            ) : (
              <>
                <MapIcon className="w-3.5 h-3.5 text-indigo-600" /> 지도보기
              </>
            )}
          </button>
        </div>

        {/* Refined Filter Ribbon */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </div>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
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
            className="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-700"
          >
            <option value="distance">거리순</option>
            <option value="latest">최신순</option>
            <option value="wage_desc">급여순</option>
            <option value="start_time">시작시간순</option>
          </select>
          <button
            type="button"
            onClick={() => setBeginnerOk((v) => !v)}
            className={`px-2.5 h-8 rounded-lg border text-[11px] font-semibold transition-all shrink-0 ${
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
            className={`px-2.5 h-8 rounded-lg border text-[11px] font-semibold transition-all shrink-0 ${
              mealProvided
                ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            식사제공
          </button>
        </div>

        {/* Active Center Summary Strip with Radar Dog Mascot */}
        <div className="rpm-card-soft px-3.5 py-2.5 flex items-center gap-3">
          <img
            src="/images/map-radar-dog.jpg"
            alt="우리 동네 꿀알바 레이더 강아지"
            className="w-12 h-12 rounded-xl object-cover border border-slate-200/80 shadow-xs shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold text-indigo-700">
              킁킁! 내 주변 꿀알바 레이더 가동 중
            </p>
            <p className="flex items-center gap-1 text-[11px] text-slate-600 truncate mt-0.5">
              <MapPin className="w-3 h-3 text-indigo-600 shrink-0" />
              <strong className="text-slate-900 truncate">{center.label}</strong>
              <span className="shrink-0 tabular-nums text-slate-500">
                · 반경 {radius}km ({jobs.length}건)
              </span>
            </p>
          </div>
        </div>

        {/* Map or Synced List View */}
        {viewMode === 'map' ? (
          <div className="space-y-3.5">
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
              <div className="rpm-card p-4 space-y-3 border-indigo-200/80">
                <div className="flex items-center justify-between gap-2">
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
                  <h2 className="text-[15px] font-extrabold text-slate-900 leading-snug">
                    {selectedJob.title}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    {selectedJob.workDate} · {selectedJob.startTime}~{selectedJob.endTime} ·{' '}
                    {selectedJob.location.address}
                  </p>
                </div>
                <Link
                  href={`/jobs/${selectedJob.id}`}
                  className="rpm-btn-primary block w-full text-center py-3 rounded-xl text-xs font-bold"
                >
                  상세 보기 및 지원하기
                </Link>
              </div>
            ) : (
              <div className="rpm-card p-5 text-center space-y-2.5">
                <img
                  src="/images/map-radar-dog.jpg"
                  alt="주변 일자리 탐색 강아지"
                  className="w-24 h-20 object-cover rounded-2xl mx-auto border border-slate-200/70"
                />
                <p className="text-xs font-semibold text-slate-700">
                  현재 반경({radius}km) 내에 모집 중인 일자리가 없습니다.
                </p>
                <p className="text-[11px] text-slate-500">
                  상단 반경을 넓히거나 다른 지역을 검색해 보세요!
                </p>
              </div>
            )}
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
                  className="rpm-card block p-4 hover:border-indigo-300 transition-all space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {job.category.name} · {job.distanceKm}km
                    </span>
                    <span className="text-[14px] font-extrabold text-slate-900 tabular-nums">
                      {WAGE_LABELS[job.wageType]} {job.wageAmount.toLocaleString()}원
                    </span>
                  </div>
                  <h2 className="text-[14px] font-bold text-slate-900">{job.title}</h2>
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
