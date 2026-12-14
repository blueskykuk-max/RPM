'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { JobPostStatus, WageType } from '@rpm/shared';
import { Copy, MapPin, Save, Send } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface CategoryItem {
  id: string;
  code: string;
  name: string;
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

export default function NewJobPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [previousJobs, setPreviousJobs] = useState<PreviousJobItem[]>([]);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [recruitCount, setRecruitCount] = useState(1);
  const [wageType, setWageType] = useState<WageType>(WageType.DAILY);
  const [wageAmount, setWageAmount] = useState(120000);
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
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<CategoryItem[]>('/categories', { method: 'GET', auth: 'none' })
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) setCategoryId(cats[0].id);
      })
      .catch(() => undefined);

    apiRequest<{ items: PreviousJobItem[] }>('/jobs/mine?size=5', { method: 'GET', auth: 'user' })
      .then((res) => setPreviousJobs(res.items))
      .catch(() => undefined);
  }, []);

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
    if (!address.trim()) {
      setError('주소를 먼저 입력해 주세요.');
      return;
    }
    try {
      const geo = await apiRequest<{
        address: string;
        latitude: number;
        longitude: number;
      }>(`/locations/geocode?query=${encodeURIComponent(address)}`, {
        method: 'GET',
        auth: 'none',
      });
      setAddress(geo.address);
      setLatitude(geo.latitude);
      setLongitude(geo.longitude);
      setGeoMsg(`좌표 확인 완료 (${geo.latitude.toFixed(4)}, ${geo.longitude.toFixed(4)})`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '주소 좌표 변환에 실패했습니다.');
    }
  };

  const handleCopyPrevious = (job: PreviousJobItem) => {
    setTitle(`${job.title} (복사)`);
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
    setSubmitting(true);
    try {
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
      router.push('/jobs/manage');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '구인정보 등록에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MobileShell headerTitle="구인등록">
      <div className="p-5 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-slate-900">새 구인정보 등록</h1>
          <p className="text-xs text-slate-500">
            법정 최저임금(2026년 시급 10,320원) 이상 조건만 모집 등록이 가능합니다.
          </p>
        </div>

        {previousJobs.length > 0 && (
          <section className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
              <Copy className="w-3.5 h-3.5" /> 이전 구인 복사
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {previousJobs.map((job) => (
                <button
                  key={job.id}
                  type="button"
                  onClick={() => handleCopyPrevious(job)}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 whitespace-nowrap hover:border-blue-400"
                >
                  {job.title}
                </button>
              ))}
            </div>
          </section>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">구인 제목 *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 강남역 카페 주말 홀서빙 일용직 모집"
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">업무 카테고리 *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg border border-slate-300 text-xs"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">모집 인원 *</label>
              <input
                type="number"
                min={1}
                max={100}
                value={recruitCount}
                onChange={(e) => setRecruitCount(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">상세 업무내용 *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="주요 업무, 복장, 준비물 등을 상세히 입력해 주세요."
              className="w-full p-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">작업 날짜 *</label>
              <input
                type="date"
                required
                value={workDate}
                onChange={(e) => setWorkDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">휴게시간(분) *</label>
              <input
                type="number"
                min={0}
                max={480}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">시작 시간 *</label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">종료 시간 *</label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          {/* 급여 및 환산 시급 */}
          <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2.5">
            <div className="grid grid-cols-3 gap-2">
              <select
                value={wageType}
                onChange={(e) => setWageType(e.target.value as WageType)}
                className="h-10 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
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
                className="col-span-2 h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-600">환산 시급</span>
              <span
                className={`font-bold ${
                  hourlyEstimate >= 10320 ? 'text-blue-700' : 'text-red-600'
                }`}
              >
                {hourlyEstimate.toLocaleString()}원 / 시간
                {hourlyEstimate < 10320 && ' (최저임금 미달)'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={payDayRule}
                onChange={(e) => setPayDayRule(e.target.value)}
                placeholder="지급일 (예: 당일 지급)"
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
              <input
                type="text"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
                placeholder="지급방식 (계좌이체)"
                className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
          </div>

          {/* 작업 장소 */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">작업 장소 *</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="예: 서울 강남구 역삼동"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
              <button
                type="button"
                onClick={handleGeocode}
                className="px-3 h-10 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
              >
                <MapPin className="w-3.5 h-3.5" /> 좌표찾기
              </button>
            </div>
            {geoMsg && <p className="text-[11px] text-emerald-600">{geoMsg}</p>}
            <input
              type="text"
              value={detailAddress}
              onChange={(e) => setDetailAddress(e.target.value)}
              placeholder="상세 주소 (예: 2층 201호)"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs"
            />
          </div>

          {/* 선택 조건 */}
          <div className="flex flex-wrap gap-4 text-xs text-slate-700">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={beginnerOk} onChange={(e) => setBeginnerOk(e.target.checked)} />
              초보 가능
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={mealProvided} onChange={(e) => setMealProvided(e.target.checked)} />
              식사 제공
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={transportSupport}
                onChange={(e) => setTransportSupport(e.target.checked)}
              />
              교통비 지원
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitJob(JobPostStatus.DRAFT)}
              className="h-12 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Save className="w-4 h-4" /> 임시저장
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="col-span-2 h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:bg-slate-300"
            >
              <Send className="w-4 h-4" /> {submitting ? '등록 중...' : '구인정보 등록하기'}
            </button>
          </div>
        </form>
      </div>
    </MobileShell>
  );
}
