import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, okResponse } from '@/lib/server-auth';
import {
  appendAdminLog,
  getAdminContracts,
  readAdminOverrides,
  requireAdmin,
  writeAdminOverrides,
} from '@/lib/server-admin';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;

  const { id } = await context.params;
  const reason = (req.nextUrl.searchParams.get('reason') ?? '').trim();
  if (!reason) {
    return errorResponse('REASON_REQUIRED', '계약서 열람 사유를 입력해 주세요.', 400);
  }

  const contract = getAdminContracts().find((c) => c.id === id);
  if (!contract) {
    return errorResponse('CONTRACT_NOT_FOUND', '계약서를 찾을 수 없습니다.', 404);
  }

  let overrides = readAdminOverrides(req);
  overrides = appendAdminLog(overrides, admin, {
    action: 'CONTRACT_INSPECT',
    targetType: 'Contract',
    targetId: id,
    reason,
  });

  const res = okResponse({
    ...contract,
    auditReason: reason,
    inspectedBy: admin.email,
    inspectedAt: new Date().toISOString(),
  });
  writeAdminOverrides(res, overrides, req);
  return res;
}
