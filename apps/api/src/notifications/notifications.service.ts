import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async listMyNotifications(userId: string) {
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);
    return { items, unreadCount };
  }

  async markRead(userId: string, notificationIds?: string[]) {
    const now = new Date();
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        isRead: false,
        ...(notificationIds && notificationIds.length > 0
          ? { id: { in: notificationIds } }
          : {}),
      },
      data: { isRead: true, readAt: now },
    });
    return { updatedCount: result.count };
  }

  async getSettings(userId: string) {
    return this.prisma.notificationSetting.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async updateSettings(
    userId: string,
    dto: {
      jobMatchEnabled?: boolean;
      chatEnabled?: boolean;
      contractEnabled?: boolean;
      marketingEnabled?: boolean;
    },
  ) {
    return this.prisma.notificationSetting.upsert({
      where: { userId },
      update: {
        ...(dto.jobMatchEnabled !== undefined ? { jobMatchEnabled: dto.jobMatchEnabled } : {}),
        ...(dto.chatEnabled !== undefined ? { chatEnabled: dto.chatEnabled } : {}),
        ...(dto.contractEnabled !== undefined ? { contractEnabled: dto.contractEnabled } : {}),
        ...(dto.marketingEnabled !== undefined ? { marketingEnabled: dto.marketingEnabled } : {}),
      },
      create: {
        userId,
        jobMatchEnabled: dto.jobMatchEnabled ?? true,
        chatEnabled: dto.chatEnabled ?? true,
        contractEnabled: dto.contractEnabled ?? true,
        marketingEnabled: dto.marketingEnabled ?? false,
      },
    });
  }

  /**
   * TASK-013: 신규 공고 등록 시 활동 중(ACTIVE) + PostGIS 반경 내 + 희망 카테고리 일치 구직자 매칭
   * dedupeKey("JOB_MATCH:{jobId}:{workerId}") + skipDuplicates로 동일 공고 중복 알림 원천 차단
   */
  async notifyMatchingWorkersForJob(jobPostId: string): Promise<{ notifiedCount: number }> {
    const job = await this.prisma.jobPost.findUnique({
      where: { id: jobPostId },
      include: { location: true, category: true },
    });
    if (!job || !job.location || job.status !== 'OPEN') {
      return { notifiedCount: 0 };
    }

    const matchedWorkers = await this.prisma.$queryRaw<Array<{ user_id: string }>>`
      SELECT DISTINCT wp.user_id
      FROM "worker_profiles" wp
      INNER JOIN "worker_locations" wl ON wl.worker_profile_id = wp.id AND wl.is_primary = true
      INNER JOIN "worker_categories" wc ON wc.worker_profile_id = wp.id
      LEFT JOIN "notification_settings" ns ON ns.user_id = wp.user_id
      WHERE wp.status = 'ACTIVE'
        AND wp.user_id <> ${job.employerId}
        AND wc.category_id = ${job.categoryId}
        AND COALESCE(ns.job_match_enabled, true) = true
        AND wl.location IS NOT NULL
        AND ST_DWithin(
          wl.location,
          ST_SetSRID(ST_MakePoint(${job.location.longitude}, ${job.location.latitude}), 4326)::geography,
          wp.radius_km * 1000
        )
    `;

    if (matchedWorkers.length === 0) {
      return { notifiedCount: 0 };
    }

    const created = await this.prisma.notification.createMany({
      data: matchedWorkers.map((w) => ({
        userId: w.user_id,
        type: 'JOB_MATCH',
        title: `[맞춤 일자리] ${job.category.name} 신규 공고`,
        body: `"${job.title}" (${job.wageAmount.toLocaleString()}원) 공고가 활동 반경 내에 등록되었습니다.`,
        referenceId: job.id,
        dedupeKey: `JOB_MATCH:${job.id}:${w.user_id}`,
      })),
      skipDuplicates: true,
    });

    return { notifiedCount: created.count };
  }
}
