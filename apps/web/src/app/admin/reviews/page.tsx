'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api-client';

interface AdminReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  isHidden: boolean;
  author: { name: string };
  target: { name: string };
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReviewRow[]>([]);

  const load = useCallback(async () => {
    const data = await apiRequest<AdminReviewRow[]>('/admin/reviews', { method: 'GET', auth: 'admin' });
    setReviews(data);
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const toggleHide = async (r: AdminReviewRow) => {
    await apiRequest(`/admin/reviews/${r.id}/visibility`, {
      method: 'PATCH',
      auth: 'admin',
      body: JSON.stringify({ isHidden: !r.isHidden, reason: '관리자 후기 검토' }),
    });
    await load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-slate-900">후기 관리</h2>
        <span className="text-[11px] text-slate-400 md:hidden">← 좌우 스크롤 →</span>
      </div>
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">작성자 → 대상자</th>
              <th className="p-3">평점</th>
              <th className="p-3">상태</th>
              <th className="p-3">코멘트</th>
              <th className="p-3">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {reviews.map((r) => (
              <tr key={r.id}>
                <td className="p-3 font-semibold text-slate-900">
                  {r.author.name} → {r.target.name}
                </td>
                <td className="p-3 font-bold text-amber-600">★ {r.rating}</td>
                <td className="p-3">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      r.isHidden ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {r.isHidden ? '게시 제한됨' : '정상 게시'}
                  </span>
                </td>
                <td className="p-3 text-slate-600">{r.comment ?? '(코멘트 없음)'}</td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => toggleHide(r)}
                    className="px-3 py-1 rounded-lg border border-slate-300 font-semibold"
                  >
                    {r.isHidden ? '게시 복원' : '게시 제한'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
