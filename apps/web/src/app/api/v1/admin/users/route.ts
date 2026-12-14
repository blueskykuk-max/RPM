import { NextRequest, NextResponse } from 'next/server';
import { okResponse } from '@/lib/server-auth';
import { getAdminUsers, readAdminOverrides, requireAdmin } from '@/lib/server-admin';

export async function GET(req: NextRequest) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const query = req.nextUrl.searchParams.get('q') ?? undefined;
  const overrides = readAdminOverrides(req);
  return okResponse(getAdminUsers(req, overrides, query));
}
