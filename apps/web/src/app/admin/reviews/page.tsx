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
      <h2 className="text-xl font-bold text-slate-900">후기 관리</h2>
      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
        {reviews.map((r) => (
          <div key={r.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <p className="font-bold text-slate-900">
                {r.author.name} → {r.target.name} (평점 {r.rating}) {r.isHidden && '[게시 제한됨]'}
              </p>
              <p className="text-slate-600 mt-0.5">{r.comment ?? '(코멘트 없음)'}</p>
            </div>
            <button
              type="button"
              onClick={() => toggleHide(r)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold shrink-0"
            >
              {r.isHidden ? '게시 복원' : '게시 제한'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
