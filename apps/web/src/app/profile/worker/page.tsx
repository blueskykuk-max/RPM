'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { WageType, WorkerStatus } from '@rpm/shared';
import { MapPin, Save } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface CategoryItem {
  id: string;
  code: string;
  name: string;
}

interface WorkerProfileData {
  id: string;
  bio: string | null;
  regionName: string | null;
  desiredWageType: WageType | null;
  desiredWage: number | null;
  radiusKm: number;
  beginnerOk: boolean;
  careerSummary: string | null;
  skills: string | null;
  status: WorkerStatus;
  categories: Array<{ categoryId: string; category: CategoryItem }>;
  availabilities: Array<{ dayOfWeek: number; startTime: string; endTime: string }>;
  locations: Array<{ id: string; label: string | null; address: string; latitude: number; longitude: number; isPrimary: boolean }>;
}

const RADIUS_PRESETS = [1, 3, 5, 10, 20, 30];
const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];
const QUICK_LOCATIONS = [
  { label: '서울 강남역', address: '서울특별시 강남구 역삼동 강남역', latitude: 37.4979, longitude: 127.0276 },
  { label: '서울 홍대입구', address: '서울특별시 마포구 동교동 홍대입구역', latitude: 37.5572, longitude: 126.9245 },
  { label: '부산 서면', address: '부산광역시 부산진구 부전동 서면역', latitude: 35.1578, longitude: 129.0598 },
];

export default function WorkerProfilePage() {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [status, setStatus] = useState<WorkerStatus>(WorkerStatus.ACTIVE);
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [regionName, setRegionName] = useState('');
  const [address, setAddress] = useState('서울특별시 강남구 역삼동');
  const [latitude, setLatitude] = useState<number>(37.4979);
  const [longitude, setLongitude] = useState<number>(127.0276);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [availableDays, setAvailableDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('18:00');
  const [desiredWageType, setDesiredWageType] = useState<WageType>(WageType.DAILY);
  const [desiredWage, setDesiredWage] = useState<string>('120000');
  const [beginnerOk, setBeginnerOk] = useState(true);
  const [bio, setBio] = useState('');
  const [careerSummary, setCareerSummary] = useState('');
  const [skills, setSkills] = useState('');

  useEffect(() => {
    Promise.all([
      apiRequest<CategoryItem[]>('/categories', { method: 'GET', auth: 'none' }),
      apiRequest<WorkerProfileData>('/workers/me', { method: 'GET', auth: 'user' }),
    ])
      .then(([cats, profile]) => {
        setCategories(cats);
        setStatus(profile.status);
        setRadiusKm(profile.radiusKm ?? 5);
        setRegionName(profile.regionName ?? '');
        setBio(profile.bio ?? '');
        setCareerSummary(profile.careerSummary ?? '');
        setSkills(profile.skills ?? '');
        setBeginnerOk(profile.beginnerOk);
        if (profile.desiredWageType) setDesiredWageType(profile.desiredWageType);
        if (profile.desiredWage != null) setDesiredWage(String(profile.desiredWage));
        setSelectedCategoryIds(profile.categories.map((c) => c.categoryId));
        if (profile.availabilities.length > 0) {
          setAvailableDays(Array.from(new Set(profile.availabilities.map((a) => a.dayOfWeek))));
          setStartTime(profile.availabilities[0].startTime);
          setEndTime(profile.availabilities[0].endTime);
        }
        const primary = profile.locations.find((l) => l.isPrimary) ?? profile.locations[0];
        if (primary) {
          setAddress(primary.address);
          setLatitude(primary.latitude);
          setLongitude(primary.longitude);
        }
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : '프로필을 불러오지 못했습니다. 로그인 상태를 확인해 주세요.');
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleCategory = (id: string) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleDay = (day: number) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort(),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await apiRequest<WorkerProfileData>('/workers/me', {
        method: 'PATCH',
        auth: 'user',
        body: JSON.stringify({
          status,
          radiusKm: Number(radiusKm),
          regionName: regionName || address,
          desiredWageType,
          desiredWage: desiredWage ? Number(desiredWage) : undefined,
          beginnerOk,
          bio,
          careerSummary,
          skills,
          categoryIds: selectedCategoryIds,
          availabilities: availableDays.map((dayOfWeek) => ({
            dayOfWeek,
            startTime,
            endTime,
          })),
          primaryLocation: {
            label: '거주지',
            address,
            latitude: Number(latitude),
            longitude: Number(longitude),
          },
        }),
      });
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('gongsoorae_radius_km', String(Number(radiusKm)));
      }
      setSavedMsg('구직자 프로필 및 활동 반경이 저장되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '프로필 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MobileShell headerTitle="구직자 프로필">
      <div className="p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900">구직자 프로필 및 활동 반경</h1>
          <Link href="/mypage" className="text-xs text-slate-500 hover:underline">
            마이페이지
          </Link>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            {error && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {savedMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700">
                {savedMsg}
              </div>
            )}

            {/* 구직 상태 */}
            <section className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">구직 상태 (활동 중일 때만 맞춤형 알림 수신)</p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: WorkerStatus.ACTIVE, label: '구직 활동 중' },
                    { value: WorkerStatus.PAUSED, label: '일시 중지' },
                    { value: WorkerStatus.CLOSED, label: '구직 종료' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setStatus(item.value)}
                    className={`py-2 rounded-lg text-xs font-semibold border ${
                      status === item.value
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 활동 반경 설정 */}
            <section className="p-4 rounded-xl border border-slate-200 space-y-3 bg-slate-50/50">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 flex items-center gap-1">
                  <MapPin className="w-4 h-4 text-blue-600" /> 활동 반경 설정
                </span>
                <span className="text-xs font-bold text-blue-600">{radiusKm}km</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {RADIUS_PRESETS.map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRadiusKm(km)}
                    className={`py-1.5 rounded-lg text-xs font-semibold border ${
                      radiusKm === km
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {km}km
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="customRadius" className="text-xs text-slate-600 shrink-0">
                  직접 입력(km):
                </label>
                <input
                  id="customRadius"
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={radiusKm}
                  onChange={(e) => setRadiusKm(Number(e.target.value))}
                  className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-700">기준 거주지 / 활동 위치</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_LOCATIONS.map((loc) => (
                    <button
                      key={loc.label}
                      type="button"
                      onClick={() => {
                        setAddress(loc.address);
                        setRegionName(loc.label);
                        setLatitude(loc.latitude);
                        setLongitude(loc.longitude);
                      }}
                      className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] text-slate-600 hover:border-blue-400"
                    >
                      {loc.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="기준 주소 입력"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    step="0.0001"
                    value={latitude}
                    onChange={(e) => setLatitude(Number(e.target.value))}
                    placeholder="위도"
                    className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                  <input
                    type="number"
                    step="0.0001"
                    value={longitude}
                    onChange={(e) => setLongitude(Number(e.target.value))}
                    placeholder="경도"
                    className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
              </div>
            </section>

            {/* 희망 업무 카테고리 */}
            <section className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">희망 업무 카테고리</p>
              <div className="grid grid-cols-2 gap-2">
                {categories.map((cat) => {
                  const active = selectedCategoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      className={`py-2 px-3 rounded-lg text-xs font-medium border text-left ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700 font-semibold'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 근무 가능 요일/시간 */}
            <section className="space-y-2">
              <p className="text-xs font-semibold text-slate-700">근무 가능 요일 및 시간</p>
              <div className="grid grid-cols-7 gap-1">
                {DAY_LABELS.map((label, idx) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`py-2 rounded-lg text-xs font-semibold border ${
                      availableDays.includes(idx)
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="h-9 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </section>

            {/* 희망 급여 및 자기소개 */}
            <section className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={desiredWageType}
                  onChange={(e) => setDesiredWageType(e.target.value as WageType)}
                  className="h-10 px-2.5 rounded-lg border border-slate-300 text-xs"
                >
                  <option value={WageType.HOURLY}>시급</option>
                  <option value={WageType.DAILY}>일급</option>
                  <option value={WageType.PER_TASK}>건별</option>
                </select>
                <input
                  type="number"
                  value={desiredWage}
                  onChange={(e) => setDesiredWage(e.target.value)}
                  placeholder="희망 금액(원)"
                  className="col-span-2 h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={beginnerOk}
                  onChange={(e) => setBeginnerOk(e.target.checked)}
                  className="w-4 h-4 accent-blue-600"
                />
                초보 가능 업무 희망
              </label>

              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="자기소개 (구인자에게 표시됩니다)"
                className="w-full p-3 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={careerSummary}
                onChange={(e) => setCareerSummary(e.target.value)}
                placeholder="주요 경력 요약 (예: 카페 홀서빙 1년, 물류 상하차)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
              <input
                type="text"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="보유 기술 / 자격증 (예: 운전면허 1종, POS 사용)"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
              />
            </section>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:bg-slate-300"
            >
              <Save className="w-4 h-4" /> {saving ? '저장 중...' : '구직자 프로필 저장'}
            </button>
          </form>
        )}
      </div>
    </MobileShell>
  );
}
