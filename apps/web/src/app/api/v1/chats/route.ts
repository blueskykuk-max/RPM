import { NextRequest } from 'next/server';
import { createNewUserId, errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 1:1 채팅 목록을 확인할 수 있습니다.', 401);
  }
  return okResponse([]);
}

export async function POST(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => null)) as {
    targetUserId?: string;
    jobPostId?: string;
  } | null;

  return okResponse(
    {
      id: createNewUserId(),
      jobPost: body?.jobPostId ? { id: body.jobPostId, title: '구인 공고 채팅' } : null,
      participants: [
        { userId: user.id, user: { id: user.id, name: user.name } },
        { userId: body?.targetUserId ?? 'demo-employer-001', user: { id: body?.targetUserId ?? 'demo-employer-001', name: '상대방' } },
      ],
      lastMessage: null,
      unreadCount: 0,
    },
    201,
  );
}
