import { NextRequest } from 'next/server';
import { UserRole } from '@rpm/shared';
import { dbFindUserById, dbUpsertUser, isCloudDbEnabled } from '@/lib/vercel-db';
import {
  errorResponse,
  getAuthenticatedUser,
  okResponse,
  readUsersFromRequest,
  sanitizeUser,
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
    addRole?: UserRole;
    activeRole?: UserRole;
  } | null;

  const users = readUsersFromRequest(req);
  const idx = users.findIndex((u) => u.id === user.id || u.phoneNumber === user.phoneNumber);
  const target = idx >= 0 ? { ...users[idx] } : { ...user };

  if (body?.name && body.name.trim().length >= 2) {
    target.name = body.name.trim();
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
