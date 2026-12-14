'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, Shield } from 'lucide-react';
import { AdminProfile, ApiError, apiRequest, tokenStorage } from '@/lib/api-client';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('admin@rpm.local');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await apiRequest<{ admin: AdminProfile; accessToken: string }>(
        '/admin/auth/login',
        {
          method: 'POST',
          auth: 'none',
          body: JSON.stringify({ email, password }),
        },
      );
      tokenStorage.setAdminToken(data.accessToken);
      router.push('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '관리자 로그인에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1120] flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-indigo-600/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -left-24 w-96 h-96 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-[28px] shadow-2xl p-8 space-y-6 relative border border-slate-200/80">
        <div className="text-center space-y-2.5">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-900 to-blue-700 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-900/25">
            <Shield className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">RPM 관리자 로그인</h1>
          <p className="text-xs text-slate-500">
            운영 권한이 부여된 관리자 계정으로 안전하게 접속하세요.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="adminEmail" className="block text-xs font-bold text-slate-700">
              관리자 이메일
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="adminEmail"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rpm-input h-12 pl-10 pr-3.5 text-sm font-medium"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="adminPassword" className="block text-xs font-bold text-slate-700">
              비밀번호
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="adminPassword"
                type="password"
                placeholder="관리자 비밀번호 입력"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rpm-input h-12 pl-10 pr-3.5 text-sm font-medium"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="rpm-btn-dark w-full h-12 rounded-xl text-sm font-bold"
          >
            {loading ? '인증 확인 중...' : '관리자 콘솔 접속'}
          </button>
        </form>
      </div>
    </div>
  );
}
