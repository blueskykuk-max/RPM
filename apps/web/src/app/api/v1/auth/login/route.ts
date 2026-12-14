import { NextRequest } from 'next/server';
import { dbFindUserByPhone, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  errorResponse,
  issueAuthTokens,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
  verifyPassword,
} from '@/lib/server-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    phoneNumber?: string;
    password?: string;
  } | null;

  const phoneNumber = (body?.phoneNumber ?? '').replace(/[^0-9]/g, '');
  const password = body?.password ?? '';

  const users = readUsersFromRequest(req);
  let user = users.find((u) => u.phoneNumber === phoneNumber);
  if (!user && isCloudDbEnabled()) {
    user = (await dbFindUserByPhone(phoneNumber)) ?? undefined;
  }

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return errorResponse(
      'INVALID_CREDENTIALS',
      '휴대폰 번호 또는 비밀번호가 올바르지 않습니다.',
      401,
    );
  }

  const tokens = issueAuthTokens(user);
  return okResponse({
    user: sanitizeUser(user),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
}
