'use client';

import { useCallback, useEffect, useState } from 'react';
import { UserStatus } from '@rpm/shared';
import { apiRequest } from '@/lib/api-client';

interface AdminUserRow {
  id: string;
  name: string;
  phoneNumber: string;
  status: UserStatus;
  isVerified: boolean;
  roles: Array<{ role: string }>;
  createdAt: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    const qs = query ? `?q=${encodeURIComponent(query)}` : '';
    const data = await apiRequest<AdminUserRow[]>(`/admin/users${qs}`, {
      method: 'GET',
      auth: 'admin',
    });
    setUsers(data);
  }, [query]);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const changeStatus = async (userId: string, status: UserStatus) => {
    const reason =
      status === UserStatus.SUSPENDED
        ? window.prompt('이용정지 사유를 입력해 주세요.', '운영정책 위반') ?? '운영정책 위반'
        : '이용정지 해제';
    await apiRequest(`/admin/users/${userId}/status`, {
      method: 'PATCH',
      auth: 'admin',
      body: JSON.stringify({ status, reason }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">회원 관리</h2>
          <span className="text-[11px] text-slate-400 md:hidden">← 좌우 스크롤 →</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름 또는 휴대폰 검색"
            className="flex-1 sm:flex-none h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs"
          />
          <button
            type="button"
            onClick={() => load()}
            className="px-3 h-9 rounded-lg bg-slate-900 text-white text-xs font-semibold shrink-0"
          >
            검색
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">이름</th>
              <th className="p-3">휴대폰</th>
              <th className="p-3">역할</th>
              <th className="p-3">상태</th>
              <th className="p-3">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="p-3 font-semibold text-slate-900">{u.name}</td>
                <td className="p-3 text-slate-600">{u.phoneNumber}</td>
                <td className="p-3 text-slate-600">{u.roles.map((r) => r.role).join(', ')}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      u.status === UserStatus.ACTIVE
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {u.status}
                  </span>
                </td>
                <td className="p-3 flex gap-2">
                  {u.status === UserStatus.ACTIVE ? (
                    <button
                      type="button"
                      onClick={() => changeStatus(u.id, UserStatus.SUSPENDED)}
                      className="px-2.5 py-1 rounded-md border border-red-200 text-red-600 font-semibold hover:bg-red-50"
                    >
                      이용정지
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => changeStatus(u.id, UserStatus.ACTIVE)}
                      className="px-2.5 py-1 rounded-md border border-emerald-200 text-emerald-700 font-semibold hover:bg-emerald-50"
                    >
                      정지해제
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
