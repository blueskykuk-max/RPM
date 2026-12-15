'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { apiRequest } from '@/lib/api-client';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  referenceId?: string | null;
  isRead: boolean;
  createdAt: string;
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

interface NotificationSettings {
  jobMatchEnabled: boolean;
  chatEnabled: boolean;
  contractEnabled: boolean;
  marketingEnabled: boolean;
}

export default function NotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [settings, setSettings] = useState<NotificationSettings | null>(null);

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

  const toggleSetting = async (key: keyof NotificationSettings) => {
    if (!settings) return;
    const updated = await apiRequest<NotificationSettings>('/notification-settings', {
      method: 'PATCH',
      auth: 'user',
      body: JSON.stringify({ [key]: !settings[key] }),
    });
    setSettings(updated);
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

        {settings && (
          <section className="p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
            <h2 className="font-bold text-slate-800">맞춤 알림 수신 설정</h2>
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
                  checked={settings[key]}
                  onChange={() => toggleSetting(key)}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            ))}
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
