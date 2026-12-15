import { NextRequest } from 'next/server';
import { UserRole } from '@rpm/shared';
import {
  dbFindUserById,
  dbFindUserByPhone,
  dbUpsertUser,
  isCloudDbEnabled,
} from '@/lib/vercel-db';
import {
  errorResponse,
  getAuthenticatedUser,
  hashPassword,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
  verifyPassword,
  writeUsersToResponse,
} from '@/lib/server-auth';

export async function GET(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }
  if (isCloudDbEnabled()) {
    const dbUser = await dbFindUserById(user.id);
    if (dbUser) return okResponse(sanitizeUser(dbUser));
  }
  return okResponse(sanitizeUser(user));
}

export async function PATCH(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인이 필요합니다.', 401);
  }

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    phoneNumber?: string;
    currentPassword?: string;
    newPassword?: string;
    addRole?: UserRole;
    activeRole?: UserRole;
  } | null;

  const users = readUsersFromRequest(req);
  const idx = users.findIndex((u) => u.id === user.id || u.phoneNumber === user.phoneNumber);
  const existingDbUser = isCloudDbEnabled() ? await dbFindUserById(user.id) : null;
  const target = existingDbUser
    ? { ...existingDbUser }
    : idx >= 0
      ? { ...users[idx] }
      : { ...user };

  if (typeof body?.name === 'string') {
    const trimmed = body.name.trim();
    if (trimmed.length < 2) {
      return errorResponse('INVALID_NAME', '이름은 2자 이상 입력해 주세요.', 400);
    }
    target.name = trimmed;
  }

  if (typeof body?.phoneNumber === 'string') {
    const normalizedPhone = body.phoneNumber.replace(/[^0-9]/g, '');
    if (normalizedPhone.length < 10 || normalizedPhone.length > 11) {
      return errorResponse('INVALID_PHONE', '올바른 휴대폰 번호(10~11자리)를 입력해 주세요.', 400);
    }
    if (normalizedPhone !== target.phoneNumber) {
      if (isCloudDbEnabled()) {
        const dup = await dbFindUserByPhone(normalizedPhone);
        if (dup && dup.id !== target.id) {
          return errorResponse('DUPLICATE_PHONE', '이미 사용 중인 휴대폰 번호입니다.', 409);
        }
      } else {
        const dup = users.find((u) => u.phoneNumber === normalizedPhone && u.id !== target.id);
        if (dup) {
          return errorResponse('DUPLICATE_PHONE', '이미 사용 중인 휴대폰 번호입니다.', 409);
        }
      }
      target.phoneNumber = normalizedPhone;
    }
  }

  if (typeof body?.newPassword === 'string' && body.newPassword.length > 0) {
    if (body.newPassword.length < 8) {
      return errorResponse('INVALID_PASSWORD', '새 비밀번호는 8자 이상 입력해 주세요.', 400);
    }
    if (target.passwordHash && body.currentPassword !== undefined) {
      if (!verifyPassword(body.currentPassword, target.passwordHash)) {
        return errorResponse('INVALID_CURRENT_PASSWORD', '현재 비밀번호가 일치하지 않습니다.', 400);
      }
    }
    target.passwordHash = hashPassword(body.newPassword);
  }

  const roleSet = new Set<UserRole>(target.roles);
  if (body?.addRole) roleSet.add(body.addRole);
  if (body?.activeRole) {
    roleSet.add(body.activeRole);
    target.activeRole = body.activeRole;
  }
  target.roles = Array.from(roleSet);

  if (idx >= 0) {
    users[idx] = target;
  } else {
    users.push(target);
  }

  if (isCloudDbEnabled()) {
    const saved = await dbUpsertUser(target);
    return okResponse(sanitizeUser(saved));
  }

  const res = okResponse(sanitizeUser(target));
  writeUsersToResponse(res, users, req);
  return res;
}
