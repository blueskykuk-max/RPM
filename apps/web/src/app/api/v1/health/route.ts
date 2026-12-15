import { okResponse } from '@/lib/server-auth';
import { ensureCloudSchema, isCloudDbEnabled } from '@/lib/vercel-db';

export async function GET() {
  const cloudDb = isCloudDbEnabled();
  if (cloudDb) {
    try {
      await ensureCloudSchema();
      return okResponse({
        status: 'ok',
        storage: 'cloud-postgresql',
        connected: true,
      });
    } catch (err) {
      return okResponse({
        status: 'degraded',
        storage: 'cloud-postgresql',
        connected: false,
        error: err instanceof Error ? err.message : 'DB connection error',
      });
    }
  }

  return okResponse({
    status: 'ok',
    storage: 'cookie-fallback',
    connected: false,
  });
}
