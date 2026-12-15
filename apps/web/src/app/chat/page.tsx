'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { io } from 'socket.io-client';
import { ArrowLeft, Bell, MessageCircle, Send } from 'lucide-react';
import { MobileShell } from '@/components/layout/MobileShell';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, apiRequest, getApiBaseUrl } from '@/lib/api-client';

interface ChatRoomItem {
  id: string;
  jobPost?: { id: string; title: string } | null;
  participants: Array<{ userId: string; user: { id: string; name: string } }>;
  lastMessage?: { content: string | null; createdAt: string } | null;
  unreadCount: number;
}

interface ChatMessageItem {
  id: string;
  senderId: string;
  messageType: string;
  content: string | null;
  createdAt: string;
  sender: { id: string; name: string };
}

function ChatPageContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const initialRoomId = searchParams.get('roomId');
  const [rooms, setRooms] = useState<ChatRoomItem[]>([]);
  const [activeRoom, setActiveRoom] = useState<ChatRoomItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<ChatRoomItem[]>('/chats', { method: 'GET', auth: 'user' });
      setRooms(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '로그인 후 채팅 목록을 확인할 수 있습니다.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const openRoom = useCallback(async (room: ChatRoomItem) => {
    setActiveRoom(room);
    setError(null);
    try {
      const msgs = await apiRequest<ChatMessageItem[]>(`/chats/${room.id}/messages`, {
        method: 'GET',
        auth: 'user',
      });
      setMessages(msgs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '메시지를 불러오지 못했습니다.');
    }
  }, []);

  useEffect(() => {
    if (!initialRoomId || activeRoom || rooms.length === 0) return;
    const target = rooms.find((r) => r.id === initialRoomId);
    if (target) {
      openRoom(target);
    }
  }, [initialRoomId, activeRoom, rooms, openRoom]);

  useEffect(() => {
    if (!activeRoom) return;
    const apiBase = getApiBaseUrl();
    if (apiBase.startsWith('/')) {
      const pollId = window.setInterval(async () => {
        try {
          const msgs = await apiRequest<ChatMessageItem[]>(`/chats/${activeRoom.id}/messages`, {
            method: 'GET',
            auth: 'user',
          });
          setMessages(msgs);
        } catch {
          // ignore transient poll error
        }
      }, 3000);
      return () => window.clearInterval(pollId);
    }

    const wsBase = apiBase.replace(/\/api\/v1$/, '');
    const socket = io(`${wsBase}/ws/chat`, { transports: ['websocket', 'polling'] });
    socket.emit('joinRoom', { chatRoomId: activeRoom.id });
    socket.on('newMessage', (msg: ChatMessageItem) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    return () => {
      socket.disconnect();
    };
  }, [activeRoom]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoom || !text.trim()) return;
    const content = text.trim();
    setText('');
    try {
      const sent = await apiRequest<ChatMessageItem>(`/chats/${activeRoom.id}/messages`, {
        method: 'POST',
        auth: 'user',
        body: JSON.stringify({ messageType: 'TEXT', content }),
      });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '메시지 전송에 실패했습니다.');
    }
  };

  return (
    <MobileShell headerTitle="채팅">
      <div className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-extrabold text-slate-900 tracking-tight">1:1 실시간 채팅</h1>
            <p className="text-[11px] text-slate-500">개인정보 노출 없이 안전하게 대화하세요</p>
          </div>
          <Link
            href="/notifications"
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1 hover:bg-slate-50"
          >
            <Bell className="w-3.5 h-3.5 text-indigo-600" /> 알림함
          </Link>
        </div>

        {error && (
          <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        {activeRoom ? (
          <div className="rpm-card p-4 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoom(null);
                    loadRooms();
                  }}
                  className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-slate-200"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {activeRoom.participants.find((p) => p.userId !== user?.id)?.user.name ?? '대화 상대'}
                  </p>
                  {activeRoom.jobPost && (
                    <p className="text-[11px] text-slate-500 truncate max-w-[240px]">
                      {activeRoom.jobPost.title}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="h-80 overflow-y-auto space-y-2.5 p-3 rounded-2xl bg-slate-50/90 border border-slate-100">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-14">첫 메시지를 보내 대화를 시작해 보세요.</p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === user?.id;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                          mine
                            ? 'bg-gradient-to-br from-indigo-600 to-blue-600 text-white rounded-br-md'
                            : 'bg-white border border-slate-200/80 text-slate-800 rounded-bl-md'
                        }`}
                      >
                        <p>{m.content}</p>
                        <p className={`text-[10px] mt-1 tabular-nums ${mine ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {new Date(m.createdAt).toLocaleTimeString('ko-KR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={handleSend} className="flex gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="메시지를 입력하세요..."
                className="rpm-input flex-1 h-11 px-3.5 text-xs font-medium"
              />
              <button
                type="submit"
                className="rpm-btn-primary px-4 h-11 rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <Send className="w-3.5 h-3.5" /> 전송
              </button>
            </form>
          </div>
        ) : loading ? (
          <div className="py-12 text-center text-sm text-slate-400">불러오는 중...</div>
        ) : rooms.length === 0 ? (
          <div className="rpm-card py-12 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mx-auto">
              <MessageCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">진행 중인 채팅이 없습니다</p>
              <p className="text-xs text-slate-500">일자리에 지원하면 구인자와 1:1 채팅을 시작할 수 있습니다.</p>
            </div>
            <Link
              href="/map"
              className="rpm-btn-primary inline-flex items-center justify-center px-5 h-10 rounded-xl text-xs font-bold"
            >
              주변 일자리 둘러보기
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rooms.map((room) => {
              const peer = room.participants.find((p) => p.userId !== user?.id);
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => openRoom(room)}
                  className="rpm-card w-full text-left p-4 hover:border-indigo-300 flex items-center justify-between gap-3 transition-all"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {(peer?.user.name ?? 'U').slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">{peer?.user.name ?? '대화 상대'}</p>
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {room.lastMessage?.content ?? '새로운 대화를 시작하세요.'}
                      </p>
                    </div>
                  </div>
                  {room.unreadCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold tabular-nums shrink-0">
                      {room.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </MobileShell>
  );
}

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <MobileShell headerTitle="채팅">
          <div className="p-6 text-center text-xs text-slate-400">채팅방을 불러오는 중...</div>
        </MobileShell>
      }
    >
      <ChatPageContent />
    </Suspense>
  );
}
