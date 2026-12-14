import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JobPostStatus, WageType } from '@rpm/shared';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateJobPostDto, UpdateJobPostDto } from './dto/jobs.dto';
import { GEOCODING_PROVIDER, GeocodingProvider } from './providers/geocoding.provider';

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(GEOCODING_PROVIDER) private readonly geocodingProvider: GeocodingProvider,
    private readonly notificationsService: NotificationsService,
  ) {}

  private parseTimeToMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  /**
   * 실근무시간(분) 계산 및 시급 환산 (PRD 6.2 & TASK-006)
   */
  calculateEffectiveHourlyWage(
    startTime: string,
    endTime: string,
    breakMinutes: number,
    wageType: WageType,
    wageAmount: number,
  ): { netWorkMinutes: number; hourlyWage: number } {
    let startMin = this.parseTimeToMinutes(startTime);
    let endMin = this.parseTimeToMinutes(endTime);
    if (endMin <= startMin) {
      // 야간 근무 등 자정 넘김 보정
      endMin += 24 * 60;
    }
    const netWorkMinutes = endMin - startMin - breakMinutes;
    if (netWorkMinutes <= 0) {
      throw new BadRequestException({
        code: 'INVALID_WORK_HOURS',
        message: '실제 근무시간(종료시간 - 시작시간 - 휴게시간)은 0분보다 커야 합니다.',
      });
    }

    const hourlyWage =
      wageType === WageType.HOURLY
        ? wageAmount
        : Math.floor(wageAmount / (netWorkMinutes / 60));

    return { netWorkMinutes, hourlyWage };
  }

  /**
   * system_settings의 연도별 최저임금 기준 검증 (고정값 금지)
   */
  async assertMinimumWage(
    startTime: string,
    endTime: string,
    breakMinutes: number,
    wageType: WageType,
    wageAmount: number,
  ) {
    const { netWorkMinutes, hourlyWage } = this.calculateEffectiveHourlyWage(
      startTime,
      endTime,
      breakMinutes,
      wageType,
      wageAmount,
    );

    const setting = await this.prisma.systemSetting.findFirst({
      where: { key: { startsWith: 'minimum_wage_' } },
      orderBy: { key: 'desc' },
    });

    const minWageConfig = (setting?.value as {
      year?: number;
      hourlyWageKrw?: number;
      enforcementMode?: string;
    } | null) ?? { year: 2026, hourlyWageKrw: 10320, enforcementMode: 'BLOCK' };

    const minimumHourly = minWageConfig.hourlyWageKrw ?? 10320;
    if (hourlyWage < minimumHourly) {
      throw new BadRequestException({
        code: 'BELOW_MINIMUM_WAGE',
        message: `${minWageConfig.year ?? 2026}년 법정 최저임금(시급 ${minimumHourly.toLocaleString()}원) 미만입니다. (환산 시급: ${hourlyWage.toLocaleString()}원)`,
        details: {
          minimumHourly,
          calculatedHourly: hourlyWage,
          netWorkMinutes,
        },
      });
    }

    return { netWorkMinutes, hourlyWage, minimumHourly };
  }

  async geocodeAddress(query: string) {
    return this.geocodingProvider.geocode(query);
  }

  async createJob(employerId: string, dto: CreateJobPostDto) {
    const targetStatus = dto.status === JobPostStatus.DRAFT ? JobPostStatus.DRAFT : JobPostStatus.OPEN;

    if (targetStatus !== JobPostStatus.DRAFT) {
      await this.assertMinimumWage(
        dto.startTime,
        dto.endTime,
        dto.breakMinutes,
        dto.wageType,
        dto.wageAmount,
      );
    }

    let lat = dto.location.latitude;
    let lng = dto.location.longitude;
    let sido = dto.location.sido;
    let sigungu = dto.location.sigungu;

    if (lat === undefined || lng === undefined) {
      const geo = await this.geocodingProvider.geocode(dto.location.address);
      lat = geo.latitude;
      lng = geo.longitude;
      sido = sido ?? geo.sido;
      sigungu = sigungu ?? geo.sigungu;
    }

    const workDateObj = new Date(`${dto.workDate.slice(0, 10)}T00:00:00.000Z`);
    const todayStr = new Date().toISOString().slice(0, 10);
    const isSameDay = dto.isSameDay ?? dto.workDate.slice(0, 10) === todayStr;

    const job = await this.prisma.jobPost.create({
      data: {
        employerId,
        categoryId: dto.categoryId,
        title: dto.title,
        description: dto.description,
        workDate: workDateObj,
        startTime: dto.startTime,
        endTime: dto.endTime,
        breakMinutes: dto.breakMinutes,
        recruitCount: dto.recruitCount,
        wageType: dto.wageType,
        wageAmount: dto.wageAmount,
        payDayRule: dto.payDayRule,
        payMethod: dto.payMethod,
        beginnerOk: dto.beginnerOk ?? true,
        isSameDay,
        mealProvided: dto.mealProvided ?? false,
        transportSupport: dto.transportSupport ?? false,
        lodgingProvided: dto.lodgingProvided ?? false,
        uniformProvided: dto.uniformProvided ?? false,
        safetyGearProvided: dto.safetyGearProvided ?? false,
        status: targetStatus,
        location: {
          create: {
            address: dto.location.address,
            detailAddress: dto.location.detailAddress,
            sido,
            sigungu,
            latitude: lat,
            longitude: lng,
          },
        },
        ...(dto.requirements && dto.requirements.length > 0
          ? {
              requirements: {
                create: dto.requirements.map((r) => ({
                  requirementType: r.requirementType,
                  content: r.content,
                })),
              },
            }
          : {}),
      },
      include: {
        category: { include: { parent: true } },
        location: true,
        requirements: true,
      },
    });

    if (job.location) {
      await this.prisma.$executeRaw`
        UPDATE "job_locations"
        SET "location" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        WHERE "id" = ${job.location.id}
      `;
    }

    if (targetStatus === JobPostStatus.OPEN) {
      await this.prisma.employerProfile.upsert({
        where: { userId: employerId },
        update: { postedCount: { increment: 1 } },
        create: { userId: employerId, postedCount: 1 },
      });
      await this.notificationsService.notifyMatchingWorkersForJob(job.id).catch(() => undefined);
    }

    return job;
  }

  async listJobs(params: {
    employerId?: string;
    status?: string;
    categoryId?: string;
    page?: number;
    size?: number;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const size = Math.min(50, Math.max(1, params.size ?? 20));
    const where: Record<string, unknown> = {};

    if (params.employerId) {
      where.employerId = params.employerId;
    } else if (!params.status) {
      where.status = JobPostStatus.OPEN;
    }

    if (params.status) {
      where.status = params.status;
    }
    if (params.categoryId) {
      where.categoryId = params.categoryId;
    }

    const [items, total] = await Promise.all([
      this.prisma.jobPost.findMany({
        where,
        include: {
          category: true,
          location: true,
          employer: { select: { id: true, name: true } },
          _count: { select: { applications: true, selections: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * size,
        take: size,
      }),
      this.prisma.jobPost.count({ where }),
    ]);

    return { items, total, page, size };
  }

  async getJobById(jobId: string) {
    const job = await this.prisma.jobPost.findUnique({
      where: { id: jobId },
      include: {
        category: true,
        location: true,
        requirements: true,
        images: true,
        employer: {
          select: {
            id: true,
            name: true,
            employerProfile: {
              select: {
                employerType: true,
                businessName: true,
                averageRating: true,
                paymentConfirmRate: true,
              },
            },
          },
        },
        _count: { select: { applications: true, selections: true } },
      },
    });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    return job;
  }

  async updateJob(jobId: string, employerId: string, dto: UpdateJobPostDto) {
    const existing = await this.prisma.jobPost.findUnique({
      where: { id: jobId },
      include: {
        location: true,
        contracts: { select: { id: true, status: true } },
        applications: {
          where: { status: { in: ['APPLIED', 'SELECTED', 'CONTRACT_PENDING'] } },
          select: { workerId: true },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    if (existing.employerId !== employerId) {
      throw new ForbiddenException({ code: 'NOT_JOB_OWNER', message: '본인이 등록한 구인정보만 수정할 수 있습니다.' });
    }

    const hasSignedContract = existing.contracts.some((c) => c.status === 'SIGNED');
    if (hasSignedContract) {
      throw new BadRequestException({
        code: 'CONTRACTED_JOB_IMMUTABLE',
        message: '계약이 체결된 구인정보는 직접 수정할 수 없습니다. 변경계약 절차를 이용해 주세요.',
      });
    }

    const nextStart = dto.startTime ?? existing.startTime;
    const nextEnd = dto.endTime ?? existing.endTime;
    const nextBreak = dto.breakMinutes ?? existing.breakMinutes;
    const nextWageType = (dto.wageType ?? existing.wageType) as WageType;
    const nextWageAmount = dto.wageAmount ?? existing.wageAmount;
    const nextStatus = (dto.status ?? existing.status) as JobPostStatus;

    if (nextStatus !== JobPostStatus.DRAFT) {
      await this.assertMinimumWage(nextStart, nextEnd, nextBreak, nextWageType, nextWageAmount);
    }

    if (dto.location) {
      let lat = dto.location.latitude;
      let lng = dto.location.longitude;
      let resolvedAddress = dto.location.address;

      if (lat === undefined || lng === undefined) {
        const geo = await this.geocodingProvider.geocode(dto.location.address);
        lat = geo.latitude;
        lng = geo.longitude;
        resolvedAddress = geo.address;
      }

      await this.prisma.jobLocation.upsert({
        where: { jobPostId: jobId },
        create: {
          jobPostId: jobId,
          address: resolvedAddress,
          detailAddress: dto.location.detailAddress ?? null,
          latitude: lat,
          longitude: lng,
        },
        update: {
          address: resolvedAddress,
          detailAddress: dto.location.detailAddress ?? null,
          latitude: lat,
          longitude: lng,
        },
      });

      await this.prisma.$executeRaw`
        UPDATE "job_locations"
        SET "location" = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        WHERE "job_post_id" = ${jobId}
      `;
    }

    const updated = await this.prisma.jobPost.update({
      where: { id: jobId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.workDate !== undefined ? { workDate: new Date(`${dto.workDate.slice(0, 10)}T00:00:00.000Z`) } : {}),
        ...(dto.startTime !== undefined ? { startTime: dto.startTime } : {}),
        ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
        ...(dto.breakMinutes !== undefined ? { breakMinutes: dto.breakMinutes } : {}),
        ...(dto.recruitCount !== undefined ? { recruitCount: dto.recruitCount } : {}),
        ...(dto.wageType !== undefined ? { wageType: dto.wageType } : {}),
        ...(dto.wageAmount !== undefined ? { wageAmount: dto.wageAmount } : {}),
        ...(dto.payDayRule !== undefined ? { payDayRule: dto.payDayRule } : {}),
        ...(dto.payMethod !== undefined ? { payMethod: dto.payMethod } : {}),
        ...(dto.beginnerOk !== undefined ? { beginnerOk: dto.beginnerOk } : {}),
        ...(dto.mealProvided !== undefined ? { mealProvided: dto.mealProvided } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: { category: true, location: true, requirements: true },
    });

    // 중요 조건 변경 시 기존 지원자에게 알림 발송 (PRD 6.4)
    const importantChanged =
      dto.workDate !== undefined ||
      dto.startTime !== undefined ||
      dto.endTime !== undefined ||
      dto.wageAmount !== undefined ||
      dto.location !== undefined;

    if (importantChanged && existing.applications.length > 0) {
      await this.prisma.notification.createMany({
        data: existing.applications.map((app) => ({
          userId: app.workerId,
          type: 'JOB_CONDITION_CHANGED',
          title: '지원한 공고의 조건이 변경되었습니다',
          body: `"${updated.title}" 공고의 근무 조건이 수정되었습니다. 상세 내용을 확인해 주세요.`,
          referenceId: jobId,
        })),
      });
    }

    return updated;
  }

  async closeJob(jobId: string, employerId: string) {
    const existing = await this.prisma.jobPost.findUnique({ where: { id: jobId } });
    if (!existing) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    if (existing.employerId !== employerId) {
      throw new ForbiddenException({ code: 'NOT_JOB_OWNER', message: '본인의 공고만 마감할 수 있습니다.' });
    }
    return this.prisma.jobPost.update({
      where: { id: jobId },
      data: { status: JobPostStatus.CLOSED },
    });
  }

  async deleteJob(jobId: string, employerId: string) {
    const existing = await this.prisma.jobPost.findUnique({
      where: { id: jobId },
      include: { contracts: { select: { status: true } } },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    if (existing.employerId !== employerId) {
      throw new ForbiddenException({ code: 'NOT_JOB_OWNER', message: '본인의 공고만 삭제(취소)할 수 있습니다.' });
    }
    if (existing.contracts.some((c) => c.status === 'SIGNED')) {
      throw new BadRequestException({
        code: 'CONTRACTED_JOB_CANNOT_DELETE',
        message: '계약이 체결된 공고는 삭제할 수 없습니다.',
      });
    }
    return this.prisma.jobPost.update({
      where: { id: jobId },
      data: { status: JobPostStatus.CANCELED },
    });
  }

  /**
   * TASK-007: PostGIS ST_DWithin & ST_Distance 기반 반경 내 일자리 공간 검색
   */
  async searchNearby(params: {
    latitude: number;
    longitude: number;
    radiusKm?: number;
    categoryId?: string;
    workDate?: string;
    minWage?: number;
    maxWage?: number;
    beginnerOk?: boolean;
    isSameDay?: boolean;
    mealProvided?: boolean;
    sort?: 'distance' | 'latest' | 'wage_desc' | 'start_time';
    page?: number;
    size?: number;
  }) {
    const radiusMeters = Math.max(0.5, Math.min(200, params.radiusKm ?? 5)) * 1000;
    const page = Math.max(1, params.page ?? 1);
    const size = Math.min(100, Math.max(1, params.size ?? 20));
    const offset = (page - 1) * size;

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        title: string;
        description: string;
        work_date: Date;
        start_time: string;
        end_time: string;
        break_minutes: number;
        recruit_count: number;
        wage_type: string;
        wage_amount: number;
        beginner_ok: boolean;
        is_same_day: boolean;
        meal_provided: boolean;
        status: string;
        created_at: Date;
        category_id: string;
        category_code: string;
        category_name: string;
        category_icon: string | null;
        address: string;
        latitude: number;
        longitude: number;
        distance_meters: number;
      }>
    >`
      SELECT
        jp.id,
        jp.title,
        jp.description,
        jp.work_date,
        jp.start_time,
        jp.end_time,
        jp.break_minutes,
        jp.recruit_count,
        jp.wage_type,
        jp.wage_amount,
        jp.beginner_ok,
        jp.is_same_day,
        jp.meal_provided,
        jp.status,
        jp.created_at,
        jc.id AS category_id,
        jc.code AS category_code,
        jc.name AS category_name,
        jc.icon AS category_icon,
        jl.address,
        jl.latitude,
        jl.longitude,
        ST_Distance(
          jl.location,
          ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography
        ) AS distance_meters
      FROM "job_posts" jp
      INNER JOIN "job_locations" jl ON jl.job_post_id = jp.id
      INNER JOIN "job_categories" jc ON jc.id = jp.category_id
      WHERE jp.status = 'OPEN'
        AND jl.location IS NOT NULL
        AND ST_DWithin(
          jl.location,
          ST_SetSRID(ST_MakePoint(${params.longitude}, ${params.latitude}), 4326)::geography,
          ${radiusMeters}
        )
        AND (${params.categoryId ?? null}::text IS NULL OR jp.category_id = ${params.categoryId ?? null} OR jc.parent_id = ${params.categoryId ?? null})
        AND (${params.workDate ?? null}::text IS NULL OR jp.work_date = ${params.workDate ?? null}::date)
        AND (${params.minWage ?? null}::int IS NULL OR jp.wage_amount >= ${params.minWage ?? null}::int)
        AND (${params.maxWage ?? null}::int IS NULL OR jp.wage_amount <= ${params.maxWage ?? null}::int)
        AND (${params.beginnerOk ?? null}::boolean IS NULL OR jp.beginner_ok = ${params.beginnerOk ?? null}::boolean)
        AND (${params.isSameDay ?? null}::boolean IS NULL OR jp.is_same_day = ${params.isSameDay ?? null}::boolean)
        AND (${params.mealProvided ?? null}::boolean IS NULL OR jp.meal_provided = ${params.mealProvided ?? null}::boolean)
      ORDER BY
        CASE WHEN ${params.sort ?? 'distance'} = 'wage_desc' THEN -jp.wage_amount ELSE 0 END ASC,
        CASE WHEN ${params.sort ?? 'distance'} = 'start_time' THEN jp.start_time ELSE '' END ASC,
        CASE WHEN ${params.sort ?? 'distance'} = 'latest' THEN -EXTRACT(EPOCH FROM jp.created_at) ELSE 0 END ASC,
        distance_meters ASC
      LIMIT ${size} OFFSET ${offset}
    `;

    const items = rows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      workDate: r.work_date instanceof Date ? r.work_date.toISOString().slice(0, 10) : String(r.work_date),
      startTime: r.start_time,
      endTime: r.end_time,
      breakMinutes: r.break_minutes,
      recruitCount: r.recruit_count,
      wageType: r.wage_type,
      wageAmount: r.wage_amount,
      beginnerOk: r.beginner_ok,
      isSameDay: r.is_same_day,
      mealProvided: r.meal_provided,
      status: r.status,
      category: {
        id: r.category_id,
        code: r.category_code,
        name: r.category_name,
        icon: r.category_icon,
      },
      location: {
        address: r.address,
        latitude: r.latitude,
        longitude: r.longitude,
      },
      distanceKm: Math.round((Number(r.distance_meters) / 1000) * 100) / 100,
    }));

    return {
      center: { latitude: params.latitude, longitude: params.longitude },
      radiusKm: params.radiusKm ?? 5,
      total: items.length,
      page,
      size,
      items,
    };
  }

  /**
   * TASK-007: 지도 마커 및 근접 클러스터링 결과 반환
   */
  async getMapMarkers(params: {
    latitude: number;
    longitude: number;
    radiusKm?: number;
    categoryId?: string;
    workDate?: string;
    minWage?: number;
    maxWage?: number;
    beginnerOk?: boolean;
    isSameDay?: boolean;
    mealProvided?: boolean;
  }) {
    const nearby = await this.searchNearby({
      ...params,
      sort: 'distance',
      page: 1,
      size: 100,
    });

    // 근접 좌표(~500m 그리드) 클러스터링
    const clusterMap = new Map<
      string,
      {
        clusterId: string;
        latitude: number;
        longitude: number;
        count: number;
        jobIds: string[];
        sampleCategory: string;
      }
    >();

    for (const item of nearby.items) {
      const gridLat = Math.round(item.location.latitude * 200) / 200;
      const gridLng = Math.round(item.location.longitude * 200) / 200;
      const key = `${gridLat}:${gridLng}`;
      const existing = clusterMap.get(key);
      if (existing) {
        existing.count += 1;
        existing.jobIds.push(item.id);
      } else {
        clusterMap.set(key, {
          clusterId: key,
          latitude: item.location.latitude,
          longitude: item.location.longitude,
          count: 1,
          jobIds: [item.id],
          sampleCategory: item.category.name,
        });
      }
    }

    return {
      center: nearby.center,
      radiusKm: nearby.radiusKm,
      total: nearby.total,
      markers: nearby.items,
      clusters: Array.from(clusterMap.values()),
    };
  }
}
