import { okResponse } from '@/lib/server-auth';
import { VERCEL_CATEGORIES } from '@/lib/vercel-jobs-store';

export async function GET() {
  return okResponse(VERCEL_CATEGORIES);
}
