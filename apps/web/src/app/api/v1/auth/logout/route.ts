import { okResponse } from '@/lib/server-auth';

export async function POST() {
  return okResponse({ loggedOut: true });
}
