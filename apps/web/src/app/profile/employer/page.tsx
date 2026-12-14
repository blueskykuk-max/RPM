'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { EmployerType } from '@rpm/shared';
import { Building2, Save } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface EmployerProfileData {
  id: string;
  employerType: EmployerType;
  businessName: string | null;
  businessNumber: string | null;
  businessAddress: string | null;
  businessPhone: string | null;
  isBusinessVerified: boolean;
  averageRating: number;
  postedCount: number;
  contractedCount: number;
  completedCount: number;
  paymentConfirmRate: number;
}

export default function EmployerProfilePage() {
  const [profile, setProfile] = useState<EmployerProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [employerType, setEmployerType] = useState<EmployerType>(EmployerType.INDIVIDUAL);
  const [businessName, setBusinessName] = useState('');
  const [businessNumber, setBusinessNumber] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');

  useEffect(() => {
    apiRequest<EmployerProfileData>('/employers/me', { method: 'GET', auth: 'user' })
      .then((data) => {
        setProfile(data);
        setEmployerType(data.employerType);
        setBusinessName(data.businessName ?? '');
        setBusinessNumber(data.businessNumber ?? '');
        setBusinessAddress(data.businessAddress ?? '');
        setBusinessPhone(data.businessPhone ?? '');
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : '구인자 프로필을 불러오지 못했습니다.');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      const updated = await apiRequest<EmployerProfileData>('/employers/me', {
        method: 'PATCH',
        auth: 'user',
        body: JSON.stringify({
          employerType,
          businessName: businessName || undefined,
          businessNumber: businessNumber || undefined,
          businessAddress: businessAddress || undefined,
          businessPhone: businessPhone || undefined,
        }),
      });
      setProfile(updated);
      setSavedMsg('구인자 프로필이 저장되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <MobileShell headerTitle="구인자 프로필">
      <div className="p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900">구인자 프로필 및 사업장 관리</h1>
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

            {/* 신뢰도 지표 */}
            {profile && (
              <section className="grid grid-cols-3 gap-2 p-4 rounded-xl bg-slate-50 border border-slate-200 text-center">
                <div>
                  <p className="text-[11px] text-slate-500">등록 구인</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5">{profile.postedCount}건</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">임금 지급 확인율</p>
                  <p className="text-base font-bold text-emerald-600 mt-0.5">{profile.paymentConfirmRate}%</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">평균 평점</p>
                  <p className="text-base font-bold text-blue-600 mt-0.5">{profile.averageRating.toFixed(1)}</p>
                </div>
              </section>
            )}

            {/* 구인자 유형 */}
            <section className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                <Building2 className="w-4 h-4 text-emerald-600" /> 구인자 유형
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: EmployerType.INDIVIDUAL, label: '개인' },
                    { value: EmployerType.SOLE_PROPRIETOR, label: '개인사업자' },
                    { value: EmployerType.CORPORATE, label: '법인사업자' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setEmployerType(item.value)}
                    className={`py-2.5 rounded-lg text-xs font-semibold border ${
                      employerType === item.value
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 사업장 정보 */}
            <section className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  사업자명 / 상호 {employerType === EmployerType.INDIVIDUAL && '(선택)'}
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="예: 강남 브런치 카페"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  사업자등록번호 {employerType === EmployerType.INDIVIDUAL && '(선택)'}
                </label>
                <input
                  type="text"
                  value={businessNumber}
                  onChange={(e) => setBusinessNumber(e.target.value)}
                  placeholder="예: 123-45-67890"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">사업장 주소</label>
                <input
                  type="text"
                  value={businessAddress}
                  onChange={(e) => setBusinessAddress(e.target.value)}
                  placeholder="예: 서울특별시 강남구 테헤란로 123"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">사업장 연락처</label>
                <input
                  type="tel"
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder="예: 02-555-1234"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </section>

            <button
              type="submit"
              disabled={saving}
              className="w-full h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-1.5 disabled:bg-slate-300"
            >
              <Save className="w-4 h-4" /> {saving ? '저장 중...' : '구인자 프로필 저장'}
            </button>
          </form>
        )}
      </div>
    </MobileShell>
  );
}
