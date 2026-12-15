'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, ChevronDown, ChevronRight, ChevronUp, Save, Settings2 } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { ApiError, apiRequest } from '@/lib/api-client';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationSettings {
  jobMatchEnabled: boolean;
  chatEnabled: boolean;
  contractEnabled: boolean;
  marketingEnabled: boolean;
  hasSaved?: boolean;
}

function getNotificationHref(n: NotificationItem): { href: string; cta: string } | null {
  if (!n.referenceId) return null;
  if (n.type === 'CONTRACT_SENT') {
    return { href: `/contracts/${n.referenceId}`, cta: '전자계약서 검토 및 서명하기' };
  }
  if (n.type === 'CONTRACT_SIGNED' || n.type === 'CONTRACT_REJECTED') {
    return { href: `/contracts/${n.referenceId}`, cta: '전자계약서 확인하기' };
  }
  if (n.type === 'APPLICATION_SELECTED') {
    return { href: `/jobs/${n.referenceId}`, cta: '공고 및 진행상태 확인' };
  }
  return null;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [settingsCollapsed, setSettingsCollapsed] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [listRes, settingRes] = await Promise.all([
        apiRequest<{ items: NotificationItem[]; unreadCount: number }>('/notifications', {
          method: 'GET',
          auth: 'user',
        }),
        apiRequest<NotificationSettings>('/notification-settings', { method: 'GET', auth: 'user' }),
      ]);
      setItems(listRes.items);
      setUnreadCount(listRes.unreadCount);
      setSettings(settingRes);
      if (settingRes.hasSaved) {
        setSettingsCollapsed(true);
      }
    } catch {
      // ignore if logged out
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    await apiRequest('/notifications/read', { method: 'POST', auth: 'user', body: JSON.stringify({}) });
    await load();
  };

  const toggleSetting = (
    key: 'jobMatchEnabled' | 'chatEnabled' | 'contractEnabled' | 'marketingEnabled',
  ) => {
    if (!settings) return;
    setSettings({ ...settings, [key]: !settings[key] });
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setSavingSettings(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiRequest<NotificationSettings>('/notification-settings', {
        method: 'PATCH',
        auth: 'user',
        body: JSON.stringify({
          jobMatchEnabled: settings.jobMatchEnabled,
          chatEnabled: settings.chatEnabled,
          contractEnabled: settings.contractEnabled,
          marketingEnabled: settings.marketingEnabled,
        }),
      });
      setSettings(updated);
      setSettingsCollapsed(true);
      setNotice('맞춤 알림 수신 설정이 저장되었습니다.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '알림 설정 저장에 실패했습니다.');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <MobileShell headerTitle="알림함">
      <div className="p-5 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-1.5">
            <Bell className="w-5 h-5 text-blue-600" /> 알림함 ({unreadCount})
          </h1>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-semibold text-blue-600 flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" /> 모두 읽음
            </button>
          )}
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}
        {notice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-700 font-semibold">
            {notice}
          </div>
        )}

        {settings && (
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {settingsCollapsed ? (
              <button
                type="button"
                onClick={() => {
                  setSettingsCollapsed(false);
                  setNotice(null);
                }}
                className="w-full px-4 py-3 flex items-center justify-between text-xs hover:bg-slate-50 transition-colors"
              >
                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                  <Settings2 className="w-3.5 h-3.5 text-indigo-600" />
                  맞춤 알림 수신 설정 (숨김)
                </span>
                <span className="text-[11px] font-semibold text-indigo-600 flex items-center gap-0.5">
                  펼쳐서 수정 <ChevronDown className="w-3.5 h-3.5" />
                </span>
              </button>
            ) : (
              <div className="p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Settings2 className="w-3.5 h-3.5 text-indigo-600" /> 맞춤 알림 수신 설정
                  </h2>
                  {settings.hasSaved && (
                    <button
                      type="button"
                      onClick={() => setSettingsCollapsed(true)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 flex items-center gap-0.5"
                    >
                      숨기기 <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {(
                    [
                      ['jobMatchEnabled', '반경 내 맞춤형 신규 구인 알림'],
                      ['chatEnabled', '채팅 메시지 알림'],
                      ['contractEnabled', '계약·근무·급여 알림'],
                      ['marketingEnabled', '마케팅 및 이벤트 알림'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center justify-between cursor-pointer">
                      <span className="text-slate-700">{label}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(settings[key])}
                        onChange={() => toggleSetting(key)}
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={handleSaveSettings}
                  className="w-full h-10 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSettings ? '저장 중...' : '알림 설정 저장'}
                </button>
              </div>
            )}
          </section>
        )}

        <section className="space-y-2">
          {items.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">수신된 알림이 없습니다.</p>
          ) : (
            items.map((n) => {
              const target = getNotificationHref(n);
              const card = (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 transition-colors ${
                    n.isRead ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/40'
                  } ${target ? 'hover:border-blue-400' : ''}`}
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-bold text-slate-900">{n.title}</span>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {new Date(n.createdAt).toLocaleDateString('ko-KR')}
                    </span>
                  </div>
                  <p className="text-slate-600">{n.body}</p>
                  {target && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-blue-600 pt-0.5">
                      {target.cta} <ChevronRight className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              );
              return target ? (
                <Link key={n.id} href={target.href} className="block">
                  {card}
                </Link>
              ) : (
                <div key={n.id}>{card}</div>
              );
            })
          )}
        </section>
      </div>
    </MobileShell>
  );
}
