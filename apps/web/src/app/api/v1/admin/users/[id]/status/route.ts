import { NextRequest, NextResponse } from 'next/server';
import { UserStatus } from '@rpm/shared';
import { errorResponse, okResponse } from '@/lib/server-auth';
import {
  appendAdminLog,
  readAdminOverrides,
  requireAdmin,
  writeAdminOverrides,
} from '@/lib/server-admin';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;

  const { id } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    status?: UserStatus;
    reason?: string;
  } | null;

  if (!body?.status) {
    return errorResponse('INVALID_STATUS', '변경할 회원 상태를 입력해 주세요.', 400);
  }

  let overrides = readAdminOverrides(req);
  overrides = {
    ...overrides,
    userStatuses: { ...overrides.userStatuses, [id]: body.status },
  };
  overrides = appendAdminLog(overrides, admin, {
    action: 'USER_STATUS_CHANGE',
    targetType: 'User',
    targetId: id,
    reason: body.reason ?? `상태 변경: ${body.status}`,
  });

  const res = okResponse({ id, status: body.status });
  writeAdminOverrides(res, overrides, req);
  return res;
}
