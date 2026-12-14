'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api-client';

interface SettingRow {
  id: string;
  key: string;
  value: Record<string, unknown>;
  description: string | null;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SettingRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await apiRequest<SettingRow[]>('/admin/settings', { method: 'GET', auth: 'admin' });
    setSettings(data);
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  const editSetting = async (row: SettingRow) => {
    const raw = window.prompt(`[${row.key}] JSON 값 수정`, JSON.stringify(row.value));
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      await apiRequest(`/admin/settings/${row.key}`, {
        method: 'PATCH',
        auth: 'admin',
        body: JSON.stringify({ value: parsed, description: row.description ?? undefined }),
      });
      setNotice(`${row.key} 설정이 저장되었습니다.`);
      await load();
    } catch {
      window.alert('올바른 JSON 형식으로 입력해 주세요.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">운영 정책 (최저임금 / 계약서 템플릿)</h2>
        <span className="text-[11px] text-slate-400 md:hidden shrink-0">← 좌우 스크롤 →</span>
      </div>
      {notice && <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs">{notice}</div>}
      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-xs text-left whitespace-nowrap">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">정책 키</th>
              <th className="p-3">설명</th>
              <th className="p-3">설정 값 (JSON)</th>
              <th className="p-3">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {settings.map((s) => (
              <tr key={s.id}>
                <td className="p-3 font-mono font-bold text-slate-900">{s.key}</td>
                <td className="p-3 text-slate-600">{s.description ?? '-'}</td>
                <td className="p-3 font-mono text-[11px] text-slate-700">
                  {JSON.stringify(s.value)}
                </td>
                <td className="p-3">
                  <button
                    type="button"
                    onClick={() => editSetting(s)}
                    className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold"
                  >
                    수정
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
