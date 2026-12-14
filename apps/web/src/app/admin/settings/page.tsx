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
      <h2 className="text-xl font-bold text-slate-900">운영 정책 (최저임금 / 계약서 템플릿)</h2>
      {notice && <div className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs">{notice}</div>}
      <div className="space-y-3">
        {settings.map((s) => (
          <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono font-bold text-slate-900">{s.key}</p>
                {s.description && <p className="text-slate-500">{s.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => editSetting(s)}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-semibold"
              >
                수정
              </button>
            </div>
            <pre className="bg-slate-50 p-3 rounded-lg overflow-x-auto text-[11px]">
              {JSON.stringify(s.value, null, 2)}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}
