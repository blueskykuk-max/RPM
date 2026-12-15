'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserRole } from '@rpm/shared';
import { Building2, CheckCircle2, ChevronRight, HardHat, Lock, Phone, Save, User } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest } from '@/lib/api-client';

export default function AccountProfilePage() {
  const router = useRouter();
  const { user, activeRole, isLoading, refreshUser, switchRole } = useAuth();

  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name ?? '');
      setPhoneNumber(user.phoneNumber ?? '');
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (name.trim().length < 2) {
      setError('이름은 2자 이상 입력해 주세요.');
      return;
    }
    if (newPassword && newPassword.length < 8) {
      setError('새 비밀번호는 8자 이상 입력해 주세요.');
      return;
    }
    if (newPassword && newPassword !== confirmPassword) {
      setError('새 비밀번호와 확인 비밀번호가 일치하지 않습니다.');
      return;
    }

    setSaving(true);
    try {
      await apiRequest('/users/me', {
        method: 'PATCH',
        auth: 'user',
        body: JSON.stringify({
          name: name.trim(),
          phoneNumber: phoneNumber.replace(/[^0-9]/g, ''),
          ...(newPassword
            ? {
                currentPassword: currentPassword || undefined,
                newPassword,
              }
            : {}),
        }),
      });
      await refreshUser();
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('등록된 회원 정보가 저장되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '정보 변경에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchMode = async (role: UserRole) => {
    if (role === activeRole) return;
    setError(null);
    setNotice(null);
    setSwitchingRole(true);
    try {
      await switchRole(role);
      setNotice(
        role === UserRole.EMPLOYER
          ? '구인자 모드로 전환되었습니다.'
          : '구직자 모드로 전환되었습니다.',
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '모드 전환에 실패했습니다.');
    } finally {
      setSwitchingRole(false);
    }
  };

  return (
    <MobileShell headerTitle="내 정보 변경">
      <div className="p-5 space-y-5">
        {isLoading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : !user ? (
          <div className="rpm-card p-6 text-center space-y-3">
            <p className="text-sm font-bold text-slate-900">로그인이 필요합니다</p>
            <button
              type="button"
              onClick={() => router.push('/auth/login')}
              className="rpm-btn-primary px-5 h-10 rounded-xl text-xs font-bold"
            >
              로그인하러 가기
            </button>
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">내 등록 정보 변경</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                이름, 휴대폰 번호, 비밀번호 및 서비스 모드를 관리할 수 있습니다.
              </p>
            </div>

            {error && (
              <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
              </div>
            )}

            {/* 서비스 모드 전환 */}
            <section className="rpm-card p-4 space-y-3">
              <h2 className="text-xs font-bold text-slate-900">서비스 모드 전환</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={switchingRole}
                  onClick={() => handleSwitchMode(UserRole.WORKER)}
                  className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    activeRole === UserRole.WORKER
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <HardHat className="w-4 h-4" /> 구직자 모드
                </button>
                <button
                  type="button"
                  disabled={switchingRole}
                  onClick={() => handleSwitchMode(UserRole.EMPLOYER)}
                  className={`h-11 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    activeRole === UserRole.EMPLOYER
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Building2 className="w-4 h-4" /> 구인자 모드
                </button>
              </div>
            </section>

            {/* 기본 등록 정보 수정 폼 */}
            <form onSubmit={handleSave} className="rpm-card p-4 space-y-4">
              <h2 className="text-xs font-bold text-slate-900">기본 회원 정보</h2>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" /> 이름 (사용자명)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="이름을 입력해 주세요"
                  required
                  className="rpm-input h-11 px-3.5 text-sm font-medium"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" /> 휴대폰 번호
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="01012345678"
                  required
                  className="rpm-input h-11 px-3.5 text-sm font-medium tabular-nums"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" /> 비밀번호 변경 (선택)
                </p>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="현재 비밀번호 (소셜 회원은 비워두셔도 됩니다)"
                  className="rpm-input h-10 px-3.5 text-xs"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="새 비밀번호 (8자 이상)"
                  className="rpm-input h-10 px-3.5 text-xs"
                />
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="새 비밀번호 확인"
                  className="rpm-input h-10 px-3.5 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="rpm-btn-primary w-full h-11 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Save className="w-4 h-4" /> {saving ? '저장 중...' : '변경 내용 저장'}
              </button>
            </form>

            {/* 역할별 상세 프로필 바로가기 */}
            <section className="rpm-card divide-y divide-slate-100 overflow-hidden">
              <Link
                href="/profile/worker"
                className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <HardHat className="w-4 h-4 text-indigo-600" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">구직자 프로필 수정</p>
                    <p className="text-[11px] text-slate-500">경력, 희망 업종, 활동 반경, 자기소개</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </Link>
              <Link
                href="/profile/employer"
                className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  <div>
                    <p className="text-xs font-bold text-slate-900">구인자(사업장) 정보 수정</p>
                    <p className="text-[11px] text-slate-500">상호명, 사업자 정보, 기본 작업장소</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </Link>
            </section>
          </>
        )}
      </div>
    </MobileShell>
  );
}
