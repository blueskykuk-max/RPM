import { NextRequest, NextResponse } from 'next/server';
import { okResponse } from '@/lib/server-auth';
import { getAdminContracts, requireAdmin } from '@/lib/server-admin';

export async function GET(req: NextRequest) {
  const admin = requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  return okResponse(getAdminContracts());
}
