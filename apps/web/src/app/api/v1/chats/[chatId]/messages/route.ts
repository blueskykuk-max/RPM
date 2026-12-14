import { NextRequest } from 'next/server';
import { createNewUserId, errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  return okResponse([]);
}

export async function POST(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const body = (await req.json().catch(() => null)) as { content?: string } | null;
  return okResponse(
    {
      id: createNewUserId(),
      senderId: user.id,
      messageType: 'TEXT',
      content: body?.content ?? '',
      createdAt: new Date().toISOString(),
      sender: { id: user.id, name: user.name },
    },
    201,
  );
}
