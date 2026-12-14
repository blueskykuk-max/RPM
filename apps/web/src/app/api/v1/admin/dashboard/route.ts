import { NextRequest, NextResponse } from 'next/server';
import { okResponse } from '@/lib/server-auth';
import { getAdminDashboard, readAdminOverrides, requireAdmin } from '@/lib/server-admin';

export async function GET(req: NextRequest) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const overrides = readAdminOverrides(req);
  return okResponse(getAdminDashboard(req, overrides));
}
