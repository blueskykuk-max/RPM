import { NextRequest } from 'next/server';
import {
  errorResponse,
  issueAuthTokens,
  okResponse,
  readUsersFromRequest,
  verifyPayload,
} from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { refreshToken?: string } | null;
  const payload = verifyPayload<{ type: string; sub: string; phoneNumber: string }>(
    body?.refreshToken ?? '',
  );

  if (!payload || payload.type !== 'refresh') {
    return errorResponse('INVALID_REFRESH_TOKEN', '세션이 만료되었습니다. 다시 로그인해 주세요.', 401);
  }

  const users = readUsersFromRequest(req);
  const user = users.find((u) => u.id === payload.sub || u.phoneNumber === payload.phoneNumber);
  if (!user) {
    return errorResponse('USER_NOT_FOUND', '회원 정보를 찾을 수 없습니다.', 401);
  }

  const tokens = issueAuthTokens(user);
  return okResponse(tokens);
}
