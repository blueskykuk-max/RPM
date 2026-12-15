import { NextRequest } from 'next/server';
import { createNewUserId, errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import {
  dbCreateOrGetChatRoom,
  dbFindUserById,
  dbGetJobById,
  dbListChatRoomsForUser,
  isCloudDbEnabled,
} from '@/lib/vercel-db';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 1:1 채팅 목록을 확인할 수 있습니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const rooms = await dbListChatRoomsForUser(user.id);
    return okResponse(rooms);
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
    targetUserName?: string;
    jobPostId?: string;
  } | null;

  const targetUserId = body?.targetUserId;
  if (!targetUserId) {
    return errorResponse('INVALID_TARGET', '채팅 상대방 정보가 필요합니다.', 400);
  }

  if (isCloudDbEnabled()) {
    const job = body?.jobPostId ? await dbGetJobById(body.jobPostId) : null;
    const targetUser = await dbFindUserById(targetUserId);
    const targetName = targetUser?.name ?? body?.targetUserName ?? (job && job.employerId === targetUserId ? job.employerName : '상대방');

    const isCurrentEmployer = job ? job.employerId === user.id : user.activeRole === 'EMPLOYER';
    const room = await dbCreateOrGetChatRoom({
      jobPostId: job?.id ?? body?.jobPostId ?? null,
      jobTitle: job?.title ?? null,
      employerId: isCurrentEmployer ? user.id : targetUserId,
      employerName: isCurrentEmployer ? user.name : targetName,
      workerId: isCurrentEmployer ? targetUserId : user.id,
      workerName: isCurrentEmployer ? targetName : user.name,
    });
    return okResponse(room, 201);
  }

  return okResponse(
    {
      id: createNewUserId(),
      jobPost: body?.jobPostId ? { id: body.jobPostId, title: '구인 공고 채팅' } : null,
      participants: [
        { userId: user.id, user: { id: user.id, name: user.name } },
        { userId: targetUserId, user: { id: targetUserId, name: body?.targetUserName ?? '상대방' } },
      ],
      lastMessage: null,
      unreadCount: 0,
    },
    201,
  );
}
