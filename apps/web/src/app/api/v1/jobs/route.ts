import { NextRequest } from 'next/server';
import { JobPostStatus, WageType } from '@rpm/shared';
import {
  createNewUserId,
  errorResponse,
  getAuthenticatedUser,
  okResponse,
} from '@/lib/server-auth';
import {
  dbCreateJob,
  dbListAllJobs,
  isCloudDbEnabled,
} from '@/lib/vercel-db';
import {
  findVercelCategory,
  getAllVercelJobs,
  readCustomJobsFromRequest,
  StoredVercelJob,
  writeCustomJobsToResponse,
} from '@/lib/vercel-jobs-store';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const status = sp.get('status') || '';
  const categoryId = sp.get('categoryId') || '';
  const wageType = sp.get('wageType') || '';
  const q = sp.get('q') || '';
  const beginnerOk = sp.get('beginnerOk') === 'true';
  const mealProvided = sp.get('mealProvided') === 'true';
  const isSameDay = sp.get('isSameDay') === 'true';
  const sort = sp.get('sort') || 'latest';

  if (isCloudDbEnabled()) {
    const items = await dbListAllJobs({
      status: status || undefined,
      categoryId: categoryId || undefined,
      wageType: wageType || undefined,
      q: q || undefined,
      beginnerOk,
      mealProvided,
      isSameDay,
      sort,
    });
    return okResponse({ items, total: items.length, page: 1, size: items.length });
  }

  let items = getAllVercelJobs(req);
  if (status && status !== 'ALL') items = items.filter((j) => j.status === status);
  if (categoryId) {
    items = items.filter((j) => j.category.id === categoryId || j.category.parentId === categoryId);
  }
  if (wageType) items = items.filter((j) => j.wageType === wageType);
  if (beginnerOk) items = items.filter((j) => j.beginnerOk);
  if (mealProvided) items = items.filter((j) => j.mealProvided);
  if (isSameDay) items = items.filter((j) => j.isSameDay);
  if (q.trim()) {
    const kw = q.trim().toLowerCase();
    items = items.filter(
      (j) =>
        j.title.toLowerCase().includes(kw) ||
        j.location.address.toLowerCase().includes(kw) ||
        j.category.name.toLowerCase().includes(kw),
    );
  }
  if (sort === 'wage_desc') items.sort((a, b) => b.wageAmount - a.wageAmount);
  else if (sort === 'work_date') items.sort((a, b) => a.workDate.localeCompare(b.workDate));

  return okResponse({ items, total: items.length, page: 1, size: items.length });
}

export async function POST(req: NextRequest) {
  const user = getAuthenticatedUser(req);
  if (!user) {
    return errorResponse('UNAUTHORIZED', '로그인 후 구인정보를 등록할 수 있습니다.', 401);
  }

  const body = (await req.json().catch(() => null)) as {
    title?: string;
    categoryId?: string;
    description?: string;
    workDate?: string;
    startTime?: string;
    endTime?: string;
    breakMinutes?: number;
    recruitCount?: number;
    wageType?: WageType;
    wageAmount?: number;
    payDayRule?: string;
    payMethod?: string;
    beginnerOk?: boolean;
    mealProvided?: boolean;
    transportSupport?: boolean;
    status?: JobPostStatus;
    location?: { address?: string; detailAddress?: string; latitude?: number; longitude?: number };
  } | null;

  const title = (body?.title ?? '').trim();
  const description = (body?.description ?? '').trim();
  if (title.length < 2) {
    return errorResponse('INVALID_TITLE', '구인 제목을 2자 이상 입력해 주세요.', 400);
  }
  if (!body?.location?.address?.trim()) {
    return errorResponse('INVALID_LOCATION', '작업 장소 주소를 입력해 주세요.', 400);
  }

  const startTime = body?.startTime || '09:00';
  const endTime = body?.endTime || '18:00';
  const breakMinutes = Number(body?.breakMinutes ?? 60);
  const wageType = body?.wageType ?? WageType.DAILY;
  const wageAmount = Number(body?.wageAmount ?? 0);

  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  let endMin = eh * 60 + em;
  const startMin = sh * 60 + sm;
  if (endMin <= startMin) endMin += 24 * 60;
  const netHours = (endMin - startMin - breakMinutes) / 60;
  if (netHours <= 0) {
    return errorResponse('INVALID_WORK_HOURS', '근무시간(휴게시간 제외)은 0보다 커야 합니다.', 400);
  }
  const hourly = wageType === WageType.HOURLY ? wageAmount : Math.floor(wageAmount / netHours);
  if (hourly < 10320) {
    return errorResponse(
      'BELOW_MINIMUM_WAGE',
      `환산 시급(${hourly.toLocaleString()}원)이 2026년 최저임금(10,320원) 미만입니다.`,
      400,
    );
  }

  const category = findVercelCategory(body?.categoryId || '');
  const workDate = (body?.workDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const created: StoredVercelJob = {
    id: createNewUserId(),
    employerId: user.id,
    employerName: user.name,
    title,
    categoryId: category.id,
    description: description || title,
    workDate,
    startTime,
    endTime,
    breakMinutes,
    recruitCount: Number(body?.recruitCount ?? 1),
    wageType,
    wageAmount,
    payDayRule: body?.payDayRule || '당일 지급',
    payMethod: body?.payMethod || '계좌이체',
    beginnerOk: Boolean(body?.beginnerOk ?? true),
    isSameDay: workDate === new Date().toISOString().slice(0, 10),
    mealProvided: Boolean(body?.mealProvided ?? false),
    transportSupport: Boolean(body?.transportSupport ?? false),
    status: body?.status ?? JobPostStatus.OPEN,
    category,
    location: {
      address: body.location.address.trim(),
      detailAddress: body.location.detailAddress ?? null,
      latitude: body.location.latitude ?? 37.4979,
      longitude: body.location.longitude ?? 127.0276,
    },
    createdAt: new Date().toISOString(),
  };

  if (isCloudDbEnabled()) {
    const saved = await dbCreateJob(created);
    return okResponse(saved, 201);
  }

  const existing = readCustomJobsFromRequest(req);
  existing.unshift(created);
  const res = okResponse(created, 201);
  writeCustomJobsToResponse(res, existing, req);
  return res;
}
