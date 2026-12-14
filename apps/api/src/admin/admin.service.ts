import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { JobPostStatus, UserStatus } from '@rpm/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  private async logAction(params: {
    adminUserId: string;
    action: string;
    targetType: string;
    targetId?: string;
    reason?: string;
    metadata?: Record<string, unknown>;
    ipAddress?: string;
  }) {
    await this.prisma.adminLog.create({
      data: {
        adminUserId: params.adminUserId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        reason: params.reason,
        metadata: params.metadata as object | undefined,
        ipAddress: params.ipAddress,
      },
    });
  }

  async getDashboard() {
    const [
      totalUsers,
      workerCount,
      employerCount,
      openJobs,
      signedContracts,
      completedWorks,
      openViolations,
      openDisputes,
      recentLogs,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.userRole.count({ where: { role: 'WORKER' } }),
      this.prisma.userRole.count({ where: { role: 'EMPLOYER' } }),
      this.prisma.jobPost.count({ where: { status: JobPostStatus.OPEN } }),
      this.prisma.contract.count({ where: { status: 'SIGNED' } }),
      this.prisma.workRecord.count({ where: { status: 'COMPLETED' } }),
      this.prisma.violationReport.count({ where: { status: { not: 'RESOLVED' } } }),
      this.prisma.disputeCase.count({ where: { status: 'OPEN' } }),
      this.prisma.adminLog.findMany({
        include: { adminUser: { select: { name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    return {
      totalUsers,
      workerCount,
      employerCount,
      openJobs,
      signedContracts,
      completedWorks,
      openViolations,
      openDisputes,
      recentLogs,
    };
  }

  async listUsers(query?: string, status?: string) {
    return this.prisma.user.findMany({
      where: {
        ...(status ? { status: status as UserStatus } : {}),
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: 'insensitive' } },
                { phoneNumber: { contains: query } },
              ],
            }
          : {}),
      },
      include: { roles: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async updateUserStatus(
    adminId: string,
    userId: string,
    status: UserStatus,
    reason?: string,
    ipAddress?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: '회원을 찾을 수 없습니다.' });
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status,
        suspendedAt: status === UserStatus.SUSPENDED ? new Date() : null,
        suspendReason: status === UserStatus.SUSPENDED ? reason ?? '관리자 정지 처리' : null,
      },
    });

    await this.logAction({
      adminUserId: adminId,
      action: `USER_STATUS_${status}`,
      targetType: 'USER',
      targetId: userId,
      reason,
      ipAddress,
    });

    return updated;
  }

  async listJobs(status?: string) {
    return this.prisma.jobPost.findMany({
      where: status ? { status: status as JobPostStatus } : {},
      include: {
        category: true,
        employer: { select: { id: true, name: true, phoneNumber: true } },
        location: true,
        _count: { select: { applications: true, selections: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async updateJobStatus(
    adminId: string,
    jobId: string,
    status: JobPostStatus,
    reason?: string,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.jobPost.update({
      where: { id: jobId },
      data: { status },
    });

    await this.logAction({
      adminUserId: adminId,
      action: `JOB_STATUS_${status}`,
      targetType: 'JOB_POST',
      targetId: jobId,
      reason,
      ipAddress,
    });

    return updated;
  }

  async listContracts() {
    return this.prisma.contract.findMany({
      include: {
        jobPost: { select: { id: true, title: true } },
        employer: { select: { id: true, name: true } },
        worker: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * PRD 17.4 & TASK-014:
   * 관리자 계약서 상세 열람 시 열람 사유(reason) 필수 입력 및 admin_logs 필수 기록
   */
  async inspectContract(adminId: string, contractId: string, reason: string, ipAddress?: string) {
    if (!reason || reason.trim().length < 2) {
      throw new BadRequestException({
        code: 'REASON_REQUIRED',
        message: '계약서 열람 사유를 2자 이상 입력해야 합니다.',
      });
    }

    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: {
        jobPost: true,
        employer: { select: { id: true, name: true, phoneNumber: true } },
        worker: { select: { id: true, name: true, phoneNumber: true } },
        versions: { orderBy: { version: 'desc' } },
        signatures: { orderBy: { signedAt: 'asc' } },
        documents: true,
        events: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }

    await this.logAction({
      adminUserId: adminId,
      action: 'CONTRACT_VIEWED',
      targetType: 'CONTRACT',
      targetId: contractId,
      reason: reason.trim(),
      ipAddress,
    });

    return contract;
  }

  async listViolationsAndDisputes() {
    const [violations, disputes] = await Promise.all([
      this.prisma.violationReport.findMany({
        include: {
          reporter: { select: { id: true, name: true } },
          target: { select: { id: true, name: true, status: true } },
          evidences: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.disputeCase.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    return { violations, disputes };
  }

  async resolveViolation(
    adminId: string,
    violationId: string,
    dto: { status: string; adminDecision: string; suspendTarget?: boolean },
    ipAddress?: string,
  ) {
    const report = await this.prisma.violationReport.update({
      where: { id: violationId },
      data: {
        status: dto.status,
        adminDecision: dto.adminDecision,
      },
    });

    if (dto.suspendTarget) {
      await this.prisma.user.update({
        where: { id: report.targetId },
        data: {
          status: UserStatus.SUSPENDED,
          suspendedAt: new Date(),
          suspendReason: dto.adminDecision,
        },
      });
    }

    await this.logAction({
      adminUserId: adminId,
      action: `VIOLATION_${dto.status}`,
      targetType: 'VIOLATION_REPORT',
      targetId: violationId,
      reason: dto.adminDecision,
      metadata: { suspendTarget: Boolean(dto.suspendTarget) },
      ipAddress,
    });

    return report;
  }

  async listReviews() {
    return this.prisma.review.findMany({
      include: {
        author: { select: { id: true, name: true } },
        target: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async setReviewVisibility(
    adminId: string,
    reviewId: string,
    isHidden: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.review.update({
      where: { id: reviewId },
      data: { isHidden },
    });

    await this.logAction({
      adminUserId: adminId,
      action: isHidden ? 'REVIEW_HIDDEN' : 'REVIEW_RESTORED',
      targetType: 'REVIEW',
      targetId: reviewId,
      reason,
      ipAddress,
    });

    return updated;
  }

  async listSettings() {
    return this.prisma.systemSetting.findMany({ orderBy: { key: 'asc' } });
  }

  async updateSetting(
    adminId: string,
    key: string,
    value: Record<string, unknown>,
    description?: string,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.systemSetting.upsert({
      where: { key },
      update: { value: value as object, description, updatedBy: adminId },
      create: { key, value: value as object, description, updatedBy: adminId },
    });

    await this.logAction({
      adminUserId: adminId,
      action: 'SYSTEM_SETTING_UPDATED',
      targetType: 'SYSTEM_SETTING',
      targetId: key,
      ipAddress,
    });

    return updated;
  }
}
