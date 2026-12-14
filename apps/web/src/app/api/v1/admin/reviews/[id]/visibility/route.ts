import { NextRequest, NextResponse } from 'next/server';
import { okResponse } from '@/lib/server-auth';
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
    isHidden?: boolean;
    reason?: string;
  } | null;

  const isHidden = Boolean(body?.isHidden);
  let overrides = readAdminOverrides(req);
  overrides = {
    ...overrides,
    reviewHidden: { ...overrides.reviewHidden, [id]: isHidden },
  };
  overrides = appendAdminLog(overrides, admin, {
    action: isHidden ? 'REVIEW_HIDE' : 'REVIEW_RESTORE',
    targetType: 'Review',
    targetId: id,
    reason: body?.reason ?? '관리자 후기 검토',
  });

  const res = okResponse({ id, isHidden });
  writeAdminOverrides(res, overrides, req);
  return res;
}
