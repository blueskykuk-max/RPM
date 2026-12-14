import { NextRequest } from 'next/server';
import { okResponse } from '@/lib/server-auth';
import { dbListOpenJobs, isCloudDbEnabled } from '@/lib/vercel-db';
import { getAllVercelJobs, haversineKm } from '@/lib/vercel-jobs-store';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const latitude = Number(sp.get('latitude') ?? 37.4979);
  const longitude = Number(sp.get('longitude') ?? 127.0276);
  const radius = Number(sp.get('radius') ?? 5);
  const categoryId = sp.get('categoryId') || '';
  const beginnerOk = sp.get('beginnerOk') === 'true';
  const mealProvided = sp.get('mealProvided') === 'true';
  const sort = sp.get('sort') || 'distance';

  const sourceJobs = isCloudDbEnabled() ? await dbListOpenJobs() : getAllVercelJobs(req);
  let items = sourceJobs.map((job) => ({
    ...job,
    distanceKm: haversineKm(latitude, longitude, job.location.latitude, job.location.longitude),
  })).filter((job) => job.distanceKm <= radius);

  if (categoryId) {
    items = items.filter(
      (j) => j.category.id === categoryId || j.category.parentId === categoryId,
    );
  }
  if (beginnerOk) items = items.filter((j) => j.beginnerOk);
  if (mealProvided) items = items.filter((j) => j.mealProvided);

  if (sort === 'wage_desc') {
    items.sort((a, b) => b.wageAmount - a.wageAmount);
  } else {
    items.sort((a, b) => a.distanceKm - b.distanceKm);
  }

  return okResponse({
    center: { latitude, longitude },
    radiusKm: radius,
    total: items.length,
    page: 1,
    size: 20,
    items,
  });
}
