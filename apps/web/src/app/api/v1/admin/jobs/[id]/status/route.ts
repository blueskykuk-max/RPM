import { NextRequest, NextResponse } from 'next/server';
import { JobPostStatus } from '@rpm/shared';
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
    status?: JobPostStatus;
    reason?: string;
  } | null;

  if (!body?.status) {
    return errorResponse('INVALID_STATUS', '변경할 공고 상태를 입력해 주세요.', 400);
  }

  let overrides = readAdminOverrides(req);
  overrides = {
    ...overrides,
    jobStatuses: { ...overrides.jobStatuses, [id]: body.status },
  };
  overrides = appendAdminLog(overrides, admin, {
    action: 'JOB_STATUS_CHANGE',
    targetType: 'JobPost',
    targetId: id,
    reason: body.reason ?? `공고 상태 변경: ${body.status}`,
  });

  const res = okResponse({ id, status: body.status });
  writeAdminOverrides(res, overrides, req);
  return res;
}
