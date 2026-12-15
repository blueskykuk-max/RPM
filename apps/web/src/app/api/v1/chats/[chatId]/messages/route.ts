import { NextRequest } from 'next/server';
import { createNewUserId, errorResponse, getAuthenticatedUser, okResponse } from '@/lib/server-auth';
import { dbCreateChatMessage, dbListChatMessages, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ chatId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { chatId } = await context.params;
  if (isCloudDbEnabled()) {
    const msgs = await dbListChatMessages(chatId);
    return okResponse(msgs);
  }
  return okResponse([]);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ chatId: string }> },
) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  const { chatId } = await context.params;
  const body = (await req.json().catch(() => null)) as { content?: string } | null;
  const content = (body?.content ?? '').trim();
  if (!content) {
    return errorResponse('EMPTY_MESSAGE', '메시지를 입력해 주세요.', 400);
  }

  if (isCloudDbEnabled()) {
    const created = await dbCreateChatMessage({
      roomId: chatId,
      senderId: user.id,
      senderName: user.name,
      content,
    });
    return okResponse(created, 201);
  }

  return okResponse(
    {
      id: createNewUserId(),
      senderId: user.id,
      messageType: 'TEXT',
      content,
      createdAt: new Date().toISOString(),
      sender: { id: user.id, name: user.name },
    },
    201,
  );
}
