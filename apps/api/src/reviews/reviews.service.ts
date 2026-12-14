import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContractStatus } from '@rpm/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateDisputeDto,
  CreateReviewDto,
  CreateViolationDto,
  SubmitAppealDto,
  SubmitExplanationDto,
} from './dto/reviews.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async createReview(authorId: string, dto: CreateReviewDto) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: dto.contractId },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약 이력을 찾을 수 없습니다.' });
    }
    if (contract.employerId !== authorId && contract.workerId !== authorId) {
      throw new ForbiddenException({
        code: 'NO_CONTRACT_HISTORY',
        message: '실제 계약·근무 이력이 있는 당사자만 평가할 수 있습니다.',
      });
    }
    if (contract.status !== ContractStatus.SIGNED) {
      throw new BadRequestException({
        code: 'CONTRACT_NOT_SIGNED',
        message: '체결된 계약에 대해서만 상호 평가가 가능합니다.',
      });
    }

    const existing = await this.prisma.review.findUnique({
      where: { contractId_authorId: { contractId: dto.contractId, authorId } },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ALREADY_REVIEWED',
        message: '해당 계약에 대한 평가를 이미 작성했습니다.',
      });
    }

    const authorRole = contract.employerId === authorId ? 'EMPLOYER' : 'WORKER';
    const targetId = authorRole === 'EMPLOYER' ? contract.workerId : contract.employerId;
    const avgScore =
      Math.round((dto.items.reduce((sum, it) => sum + it.score, 0) / dto.items.length) * 100) / 100;

    return this.prisma.$transaction(async (tx) => {
      const review = await tx.review.create({
        data: {
          contractId: dto.contractId,
          authorId,
          targetId,
          authorRole,
          rating: avgScore,
          comment: dto.comment,
          items: {
            create: dto.items.map((it) => ({ itemCode: it.itemCode, score: it.score })),
          },
        },
        include: { items: true },
      });

      // 유효 평가(isHidden: false) 기준 상대방 평균 평점 실시간 갱신
      const agg = await tx.review.aggregate({
        where: { targetId, isHidden: false },
        _avg: { rating: true },
      });
      const nextAvg = Math.round((agg._avg.rating ?? 0) * 100) / 100;

      if (authorRole === 'EMPLOYER') {
        await tx.workerProfile.upsert({
          where: { userId: targetId },
          update: { averageRating: nextAvg },
          create: { userId: targetId, averageRating: nextAvg },
        });
      } else {
        await tx.employerProfile.upsert({
          where: { userId: targetId },
          update: { averageRating: nextAvg },
          create: { userId: targetId, averageRating: nextAvg },
        });
      }

      return review;
    });
  }

  async getUserReviews(targetUserId: string) {
    const reviews = await this.prisma.review.findMany({
      where: { targetId: targetUserId, isHidden: false },
      include: {
        author: { select: { id: true, name: true } },
        items: true,
        contract: { select: { id: true, contractNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const avg =
      reviews.length > 0
        ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 100) / 100
        : 0;

    return {
      userId: targetUserId,
      totalCount: reviews.length,
      averageRating: avg,
      items: reviews,
    };
  }

  /**
   * 계약불이행 신고 접수 (PRD 14.7 & TASK-012):
   * 신고만으로 자동 제재/평점 차감 금지 -> RECEIVED(관리자 검토 대기) 상태로만 접수
   */
  async createViolation(reporterId: string, dto: CreateViolationDto) {
    if (dto.targetId === reporterId) {
      throw new BadRequestException({ code: 'CANNOT_REPORT_SELF', message: '본인을 신고할 수 없습니다.' });
    }

    const report = await this.prisma.violationReport.create({
      data: {
        contractId: dto.contractId,
        reporterId,
        targetId: dto.targetId,
        violationType: dto.violationType,
        description: dto.description,
        status: 'RECEIVED',
        ...(dto.evidences && dto.evidences.length > 0
          ? {
              evidences: {
                create: dto.evidences.map((ev) => ({
                  fileUrl: ev.fileUrl,
                  mimeType: ev.mimeType ?? 'application/octet-stream',
                  uploadedBy: reporterId,
                })),
              },
            }
          : {}),
      },
      include: { evidences: true },
    });

    return report;
  }

  async listMyViolations(userId: string) {
    return this.prisma.violationReport.findMany({
      where: {
        OR: [{ reporterId: userId }, { targetId: userId }],
      },
      include: {
        reporter: { select: { id: true, name: true } },
        target: { select: { id: true, name: true } },
        evidences: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async submitExplanation(violationId: string, userId: string, dto: SubmitExplanationDto) {
    const report = await this.prisma.violationReport.findUnique({ where: { id: violationId } });
    if (!report) {
      throw new NotFoundException({ code: 'VIOLATION_NOT_FOUND', message: '신고 내역을 찾을 수 없습니다.' });
    }
    if (report.targetId !== userId) {
      throw new ForbiddenException({ code: 'ONLY_TARGET_CAN_EXPLAIN', message: '피신고 당사자만 소명을 제출할 수 있습니다.' });
    }

    return this.prisma.violationReport.update({
      where: { id: violationId },
      data: {
        explanation: dto.explanation,
        status: 'REVIEWING',
      },
    });
  }

  async submitAppeal(violationId: string, userId: string, dto: SubmitAppealDto) {
    const report = await this.prisma.violationReport.findUnique({ where: { id: violationId } });
    if (!report) {
      throw new NotFoundException({ code: 'VIOLATION_NOT_FOUND', message: '신고 내역을 찾을 수 없습니다.' });
    }
    if (report.targetId !== userId && report.reporterId !== userId) {
      throw new ForbiddenException({ code: 'NOT_VIOLATION_PARTY', message: '당사자만 이의제기를 제출할 수 있습니다.' });
    }

    return this.prisma.violationReport.update({
      where: { id: violationId },
      data: {
        appealContent: dto.appealContent,
        status: 'APPEALED',
      },
    });
  }

  async createDispute(dto: CreateDisputeDto) {
    return this.prisma.disputeCase.create({
      data: {
        contractId: dto.contractId,
        violationReportId: dto.violationReportId,
        category: dto.category,
        summary: dto.summary,
        status: 'OPEN',
      },
    });
  }
}
