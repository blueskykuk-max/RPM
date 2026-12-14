import { NextRequest } from 'next/server';
import { okResponse } from '@/lib/server-auth';
import { getAllVercelJobs, haversineKm } from '@/lib/vercel-jobs-store';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const latitude = Number(sp.get('latitude') ?? 37.4979);
  const longitude = Number(sp.get('longitude') ?? 127.0276);
  const radius = Number(sp.get('radius') ?? 5);

  const items = getAllVercelJobs(req).map((job) => ({
    ...job,
    distanceKm: haversineKm(latitude, longitude, job.location.latitude, job.location.longitude),
  })).filter((job) => job.distanceKm <= radius);

  const clusters = items.map((job) => ({
    clusterId: `${job.location.latitude.toFixed(3)}:${job.location.longitude.toFixed(3)}`,
    latitude: job.location.latitude,
    longitude: job.location.longitude,
    count: 1,
    jobIds: [job.id],
    sampleCategory: job.category.name,
  }));

  return okResponse({
    center: { latitude, longitude },
    radiusKm: radius,
    total: items.length,
    items,
    clusters,
  });
}
