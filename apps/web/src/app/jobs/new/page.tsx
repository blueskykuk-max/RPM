'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { JobPostStatus, WageType } from '@rpm/shared';
import { Check, ChevronRight, Copy, Layers, MapPin, Save, Send } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface SubCategoryItem {
  id: string;
  code: string;
  name: string;
  level: number;
  parentId: string | null;
}

interface ParentCategoryItem {
  id: string;
  code: string;
  name: string;
  icon?: string | null;
  children: SubCategoryItem[];
}

interface PreviousJobItem {
  id: string;
  title: string;
  categoryId: string;
  description: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  recruitCount: number;
  wageType: WageType;
  wageAmount: number;
  payDayRule: string;
  payMethod: string;
  beginnerOk: boolean;
  mealProvided: boolean;
  location?: { address: string; detailAddress?: string | null; latitude: number; longitude: number } | null;
}

function NewJobPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editJobId = searchParams.get('edit');
  const isEditMode = Boolean(editJobId);

  const [categories, setCategories] = useState<ParentCategoryItem[]>([]);
  const [previousJobs, setPreviousJobs] = useState<PreviousJobItem[]>([]);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editJobId));

  const [selectedParentId, setSelectedParentId] = useState('');
  const [categoryId, setCategoryId] = useState('');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [recruitCount, setRecruitCount] = useState(1);
  const [wageType, setWageType] = useState<WageType>(WageType.DAILY);
  const [wageAmount, setWageAmount] = useState(130000);
  const [payDayRule, setPayDayRule] = useState('당일 지급');
  const [payMethod, setPayMethod] = useState('계좌이체');
  const [beginnerOk, setBeginnerOk] = useState(true);
  const [mealProvided, setMealProvided] = useState(false);
  const [transportSupport, setTransportSupport] = useState(false);

  const [address, setAddress] = useState('');
  const [detailAddress, setDetailAddress] = useState('');
  const [latitude, setLatitude] = useState<number | undefined>(undefined);
  const [longitude, setLongitude] = useState<number | undefined>(undefined);

  const [error, setError] = useState<string | null>(null);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<ParentCategoryItem[]>('/categories', { method: 'GET', auth: 'none' })
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0 && !editJobId) {
          setSelectedParentId(cats[0].id);
          setCategoryId(cats[0].children?.[0]?.id ?? cats[0].id);
        }
      })
      .catch(() => undefined);

    if (!editJobId) {
      apiRequest<{ items: PreviousJobItem[] }>('/jobs/mine?size=5', { method: 'GET', auth: 'user' })
        .then((res) => setPreviousJobs(res.items))
        .catch(() => undefined);
    }
  }, [editJobId]);

  useEffect(() => {
    if (!editJobId) return;
    setLoadingEdit(true);
    apiRequest<PreviousJobItem & { workDate: string }>(`/jobs/${editJobId}`, {
      method: 'GET',
      auth: 'user',
    })
      .then((job) => {
        setTitle(job.title);
        setCategoryId(job.categoryId);
        setDescription(job.description);
        setWorkDate(job.workDate.slice(0, 10));
        setStartTime(job.startTime);
        setEndTime(job.endTime);
        setBreakMinutes(job.breakMinutes);
        setRecruitCount(job.recruitCount);
        setWageType(job.wageType);
        setWageAmount(job.wageAmount);
        setPayDayRule(job.payDayRule);
        setPayMethod(job.payMethod);
        setBeginnerOk(job.beginnerOk);
        setMealProvided(job.mealProvided);
        if (job.location) {
          setAddress(job.location.address);
          setDetailAddress(job.location.detailAddress ?? '');
          setLatitude(job.location.latitude);
          setLongitude(job.location.longitude);
        }
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : '수정할 구인정보를 불러오지 못했습니다.');
      })
      .finally(() => setLoadingEdit(false));
  }, [editJobId]);

  useEffect(() => {
    if (!categoryId || categories.length === 0) return;
    const matchedParent = categories.find(
      (p) => p.id === categoryId || p.children.some((sub) => sub.id === categoryId),
    );
    if (matchedParent) {
      setSelectedParentId(matchedParent.id);
    }
  }, [categoryId, categories]);

  const activeParent = useMemo(
    () => categories.find((c) => c.id === selectedParentId) ?? categories[0] ?? null,
    [categories, selectedParentId],
  );

  const activeSubTask = useMemo(
    () => activeParent?.children?.find((sub) => sub.id === categoryId) ?? null,
    [activeParent, categoryId],
  );

  const handleSelectParent = (parent: ParentCategoryItem) => {
    setSelectedParentId(parent.id);
    if (parent.children && parent.children.length > 0) {
      setCategoryId(parent.children[0].id);
    } else {
      setCategoryId(parent.id);
    }
  };

  const hourlyEstimate = useMemo(() => {
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    let endMin = eh * 60 + em;
    const startMin = sh * 60 + sm;
    if (endMin <= startMin) endMin += 24 * 60;
    const netMin = endMin - startMin - breakMinutes;
    if (netMin <= 0) return 0;
    return wageType === WageType.HOURLY ? wageAmount : Math.floor(wageAmount / (netMin / 60));
  }, [startTime, endTime, breakMinutes, wageType, wageAmount]);

  const handleGeocode = async () => {
    setError(null);
    setGeoMsg(null);
    setGeoError(null);
    const trimmed = address.trim();
    if (!trimmed) {
      setGeoError('주소 또는 지하철역/건물명을 먼저 입력해 주세요.');
      return;
    }
    setGeoLoading(true);
    try {
      const geo = await apiRequest<{
        address: string;
        latitude: number;
        longitude: number;
      }>(`/locations/geocode?query=${encodeURIComponent(trimmed)}`, {
        method: 'GET',
        auth: 'none',
      });
      setAddress(geo.address);
      setLatitude(geo.latitude);
      setLongitude(geo.longitude);
      setGeoMsg(`좌표 확인 완료 (위도 ${geo.latitude.toFixed(4)}, 경도 ${geo.longitude.toFixed(4)})`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : '주소 좌표 변환에 실패했습니다.';
      setGeoError(msg);
      setError(msg);
    } finally {
      setGeoLoading(false);
    }
  };

  const handleUseCurrentGps = () => {
    setGeoMsg(null);
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError('이 브라우저에서는 GPS 현재 위치를 지원하지 않습니다.');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lng);
        if (!address.trim()) {
          setAddress(`현재 위치 (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
        }
        setGeoMsg(`현재 GPS 좌표 적용 완료 (위도 ${lat.toFixed(4)}, 경도 ${lng.toFixed(4)})`);
        setGeoLoading(false);
      },
      () => {
        setGeoError('위치 권한이 거부되었거나 GPS를 확인할 수 없습니다. 주소를 직접 입력해 주세요.');
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleCopyPrevious = (job: PreviousJobItem) => {
    setTitle(`${job.title} (복사)`);
    // 이전 공고의 categoryId가 2단계인 경우 해당 1단계 부모를 자동 선택
    const matchedParent = categories.find(
      (p) => p.id === job.categoryId || p.children.some((sub) => sub.id === job.categoryId),
    );
    if (matchedParent) {
      setSelectedParentId(matchedParent.id);
    }
    setCategoryId(job.categoryId);
    setDescription(job.description);
    setStartTime(job.startTime);
    setEndTime(job.endTime);
    setBreakMinutes(job.breakMinutes);
    setRecruitCount(job.recruitCount);
    setWageType(job.wageType);
    setWageAmount(job.wageAmount);
    setPayDayRule(job.payDayRule);
    setPayMethod(job.payMethod);
    setBeginnerOk(job.beginnerOk);
    setMealProvided(job.mealProvided);
    if (job.location) {
      setAddress(job.location.address);
      setDetailAddress(job.location.detailAddress ?? '');
      setLatitude(job.location.latitude);
      setLongitude(job.location.longitude);
    }
  };

  const submitJob = async (status: JobPostStatus) => {
    setError(null);
    if (!categoryId) {
      setError('1단계 업종과 2단계 구체적인 수행 업무를 선택해 주세요.');
      return;
    }
    setSubmitting(true);
    try {
      if (isEditMode && editJobId) {
        await apiRequest(`/jobs/${editJobId}`, {
          method: 'PATCH',
          auth: 'user',
          body: JSON.stringify({
            title,
            categoryId,
            description,
            workDate,
            startTime,
            endTime,
            breakMinutes: Number(breakMinutes),
            recruitCount: Number(recruitCount),
            wageType,
            wageAmount: Number(wageAmount),
            payDayRule,
            payMethod,
            beginnerOk,
            mealProvided,
            status,
            location: {
              address,
              detailAddress: detailAddress || undefined,
              latitude,
              longitude,
            },
          }),
        });
      } else {
        await apiRequest('/jobs', {
          method: 'POST',
          auth: 'user',
          body: JSON.stringify({
            title,
            categoryId,
            description,
            workDate,
            startTime,
            endTime,
            breakMinutes: Number(breakMinutes),
            recruitCount: Number(recruitCount),
            wageType,
            wageAmount: Number(wageAmount),
            payDayRule,
            payMethod,
            beginnerOk,
            mealProvided,
            transportSupport,
            status,
            location: {
              address,
              detailAddress: detailAddress || undefined,
              latitude,
              longitude,
            },
          }),
        });
      }
      router.push('/jobs/manage');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : isEditMode
            ? '구인정보 수정에 실패했습니다.'
            : '구인정보 등록에 실패했습니다.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell headerTitle={isEditMode ? '구인정보 수정' : '구인등록'}>
      <div className="p-5 space-y-5">
        <div className="space-y-1 px-0.5">
          <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
            {isEditMode ? '구인정보 수정' : '새 구인정보 등록'}
          </h1>
          <p className="text-xs text-slate-500">
            {isEditMode
              ? '근무 조건·업무·작업 장소를 수정하고 저장할 수 있습니다. (중요 조건 변경 시 지원자에게 자동 알림)'
              : '실제 수행할 업무를 2단계로 정확히 선택하고, 2026년 최저임금(시급 10,320원) 이상으로 등록하세요.'}
          </p>
        </div>

        {loadingEdit && (
          <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 text-xs font-semibold text-indigo-700">
            수정할 구인정보를 불러오는 중입니다...
          </div>
        )}

        {previousJobs.length > 0 && (
          <section className="rpm-card-soft p-3.5 space-y-2">
            <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <Copy className="w-3.5 h-3.5 text-indigo-600" /> 이전 구인 빠르게 불러오기
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {previousJobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => handleCopyPrevious(job)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-400 transition-colors"
                >
                  {job.title}
                </button>
              ))}
            </div>
          </section>
        )}

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitJob(JobPostStatus.OPEN);
          }}
          className="space-y-4"
        >
          {/* 2단계 수행 업무 카테고리 선택 */}
          <section className="rpm-card p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-indigo-600" />
                수행 업무 분류 (2단계 선택) *
              </span>
              {activeParent && activeSubTask && (
                <span className="inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                  {activeParent.name}
                  <ChevronRight className="w-3 h-3" />
                  {activeSubTask.name}
                </span>
              )}
            </div>

            {/* 1단계: 대분류 */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-500">1단계 · 업종 대분류</p>
              <div className="grid grid-cols-3 gap-2">
                {categories.map((parent) => {
                  const isSelected = parent.id === selectedParentId;
                  return (
                    <button
                      key={parent.id}
                      type="button"
                      onClick={() => handleSelectParent(parent)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {parent.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2단계: 구체적인 수행 업무 */}
            {activeParent && activeParent.children.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold text-indigo-700">
                  2단계 · 실제 수행 업무 선택 ({activeParent.name})
                </p>
                <div className="flex flex-wrap gap-2">
                  {activeParent.children.map((sub) => {
                    const isSelected = sub.id === categoryId;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setCategoryId(sub.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 transition-all ${
                          isSelected
                            ? 'border-indigo-600 bg-indigo-50 text-indigo-800 shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 text-indigo-600" />}
                        {sub.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* 기본 공고 정보 */}
          <section className="rpm-card p-4 space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">구인 제목 *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 강남역 브런치 카페 주말 홀서빙 일용직 모집"
                className="rpm-input h-11 px-3.5 text-xs font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">상세 업무내용 *</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="현장에서 수행할 구체적인 작업, 복장, 준비물 등을 입력해 주세요."
                className="rpm-input p-3.5 text-xs font-medium"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5">작업 날짜 *</label>
                <input
                  type="date"
                  required
                  value={workDate}
                  onChange={(e) => setWorkDate(e.target.value)}
                  className="rpm-input h-10 px-3 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">모집 인원 *</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={recruitCount}
                  onChange={(e) => setRecruitCount(Number(e.target.value))}
                  className="rpm-input h-10 px-3 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">시작 시간 *</label>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="rpm-input h-10 px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">종료 시간 *</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="rpm-input h-10 px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">휴게(분) *</label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={breakMinutes}
                  onChange={(e) => setBreakMinutes(Number(e.target.value))}
                  className="rpm-input h-10 px-2.5 text-xs tabular-nums"
                />
              </div>
            </div>
          </section>

          {/* 급여 및 최저임금 검증 카드 */}
          <section className="rpm-card p-4 space-y-3 border-indigo-200/70">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900">급여 조건</span>
              <span
                className={`text-xs font-extrabold tabular-nums ${
                  hourlyEstimate >= 10320 ? 'text-indigo-700' : 'text-rose-600'
                }`}
              >
                환산 시급 {hourlyEstimate.toLocaleString()}원
                {hourlyEstimate < 10320 && ' (최저임금 미달)'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={wageType}
                onChange={(e) => setWageType(e.target.value as WageType)}
                className="rpm-input h-11 px-2.5 text-xs font-bold"
              >
                <option value={WageType.HOURLY}>시급</option>
                <option value={WageType.DAILY}>일급</option>
                <option value={WageType.PER_TASK}>건별</option>
              </select>
              <input
                type="number"
                min={1}
                value={wageAmount}
                onChange={(e) => setWageAmount(Number(e.target.value))}
                className="rpm-input col-span-2 h-11 px-3.5 text-sm font-bold tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={payDayRule}
                onChange={(e) => setPayDayRule(e.target.value)}
                placeholder="지급일 (예: 당일 지급)"
                className="rpm-input h-10 px-3 text-xs"
              />
              <input
                type="text"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                placeholder="지급방식 (계좌이체)"
                className="rpm-input h-10 px-3 text-xs"
              />
            </div>
          </section>

          {/* 작업 장소 및 복지 조건 */}
          <section className="rpm-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-extrabold text-slate-900">작업 장소 *</label>
              <button
                type="button"
                onClick={handleUseCurrentGps}
                disabled={geoLoading}
                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 disabled:opacity-50"
              >
                내 현재 위치 좌표 쓰기
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleGeocode();
                  }
                }}
                placeholder="주소·지하철역 입력 (예: 강남역, 판교역, 서울 강남구 역삼동)"
                className="rpm-input flex-1 h-11 px-3.5 text-xs font-medium"
              />
              <button
                type="button"
                disabled={geoLoading}
                onClick={handleGeocode}
                className="rpm-btn-dark px-3.5 h-11 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 disabled:opacity-50"
              >
                <MapPin className="w-3.5 h-3.5" /> {geoLoading ? '조회 중...' : '좌표찾기'}
              </button>
            </div>
            {geoMsg && (
              <p className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-3 py-2 rounded-xl">
                {geoMsg}
              </p>
            )}
            {geoError && (
              <p className="text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200/70 px-3 py-2 rounded-xl">
                {geoError}
              </p>
            )}
            <input
              type="text"
              value={detailAddress}
              onChange={(e) => setDetailAddress(e.target.value)}
              placeholder="상세 주소 (예: 2층 201호)"
              className="rpm-input h-10 px-3.5 text-xs"
            />

            <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100 text-xs font-medium text-slate-700">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={beginnerOk}
                  onChange={(e) => setBeginnerOk(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                초보 가능
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mealProvided}
                  onChange={(e) => setMealProvided(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                식사 제공
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transportSupport}
                  onChange={(e) => setTransportSupport(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                교통비 지원
              </label>
            </div>
          </section>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {isEditMode ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => router.push('/jobs/manage')}
                className="h-12 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold flex items-center justify-center hover:bg-slate-50"
              >
                취소
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitJob(JobPostStatus.DRAFT)}
                className="h-12 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50"
              >
                <Save className="w-4 h-4" /> 임시저장
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || loadingEdit}
              className="rpm-btn-primary col-span-2 h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Send className="w-4 h-4" />{' '}
              {submitting
                ? isEditMode
                  ? '수정 저장 중...'
                  : '등록 중...'
                : isEditMode
                  ? '수정 내용 저장'
                  : '구인정보 등록하기'}
            </button>
          </div>
        </form>
      </div>
    </MobileShell>
  );
}

export default function NewJobPage() {
  return (
    <Suspense
      fallback={
        <MobileShell headerTitle="구인정보">
          <div className="p-6 text-center text-xs text-slate-400">화면을 불러오는 중...</div>
        </MobileShell>
      }
    >
      <NewJobPageContent />
    </Suspense>
  );
}
