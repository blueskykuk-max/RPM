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
    status?: string;
    adminDecision?: string;
    suspendTarget?: boolean;
  } | null;

  if (!body?.status) {
    return errorResponse('INVALID_STATUS', '처리 상태를 입력해 주세요.', 400);
  }

  let overrides = readAdminOverrides(req);
  overrides = {
    ...overrides,
    violationStatuses: {
      ...overrides.violationStatuses,
      [id]: { status: body.status, adminDecision: body.adminDecision },
    },
    ...(body.suspendTarget
      ? {
          userStatuses: {
            ...overrides.userStatuses,
            'demo-worker-001': UserStatus.SUSPENDED,
          },
        }
      : {}),
  };
  overrides = appendAdminLog(overrides, admin, {
    action: body.suspendTarget ? 'VIOLATION_RESOLVE_SUSPEND' : 'VIOLATION_RESOLVE',
    targetType: 'ViolationReport',
    targetId: id,
    reason: body.adminDecision ?? `신고 처리: ${body.status}`,
  });

  const res = okResponse({ id, status: body.status });
  writeAdminOverrides(res, overrides, req);
  return res;
}
