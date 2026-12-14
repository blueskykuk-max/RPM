import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, JobPostStatus } from '@rpm/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CreateApplicationDto } from './dto/applications.dto';

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  private toMinutes(hhmm: string): number {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  private timeRangesOverlap(
    startA: string,
    endA: string,
    startB: string,
    endB: string,
  ): boolean {
    const aStart = this.toMinutes(startA);
    let aEnd = this.toMinutes(endA);
    if (aEnd <= aStart) aEnd += 24 * 60;

    const bStart = this.toMinutes(startB);
    let bEnd = this.toMinutes(endB);
    if (bEnd <= bStart) bEnd += 24 * 60;

    return aStart < bEnd && bStart < aEnd;
  }

  private maskPhone(phone: string): string {
    if (phone.length < 7) return '***';
    return `${phone.slice(0, 3)}-****-${phone.slice(-4)}`;
  }

  async applyToJob(jobId: string, workerId: string, dto: CreateApplicationDto) {
    const [worker, job] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: workerId } }),
      this.prisma.jobPost.findUnique({ where: { id: jobId } }),
    ]);

    if (!worker || !worker.isVerified) {
      throw new ForbiddenException({
        code: 'VERIFICATION_REQUIRED',
        message: '휴대폰 본인인증 완료 후 구직 신청이 가능합니다.',
      });
    }
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    if (job.employerId === workerId) {
      throw new BadRequestException({
        code: 'CANNOT_APPLY_OWN_JOB',
        message: '본인이 등록한 구인정보에는 지원할 수 없습니다.',
      });
    }
    if (job.status !== JobPostStatus.OPEN) {
      throw new BadRequestException({
        code: 'JOB_NOT_OPEN',
        message: '모집이 마감되었거나 지원할 수 없는 상태의 공고입니다.',
      });
    }

    // 중복 지원 검증
    const existing = await this.prisma.jobApplication.findUnique({
      where: { jobPostId_workerId: { jobPostId: jobId, workerId } },
    });
    if (existing && existing.status !== ApplicationStatus.CANCELED) {
      throw new ConflictException({
        code: 'ALREADY_APPLIED',
        message: '이미 지원한 구인정보입니다.',
      });
    }

    // 근무 시간대 중복 판별: (work_date, start_time, end_time) 겹침 검증 (PMO 규칙 3)
    const sameDateApps = await this.prisma.jobApplication.findMany({
      where: {
        workerId,
        status: {
          in: [
            ApplicationStatus.APPLIED,
            ApplicationStatus.SELECTED,
            ApplicationStatus.CONTRACT_PENDING,
            ApplicationStatus.CONTRACTED,
          ],
        },
        jobPost: {
          workDate: job.workDate,
          id: { not: jobId },
        },
      },
      include: {
        jobPost: { select: { id: true, title: true, startTime: true, endTime: true } },
      },
    });

    const conflicting = sameDateApps.find((app) =>
      this.timeRangesOverlap(
        job.startTime,
        job.endTime,
        app.jobPost.startTime,
        app.jobPost.endTime,
      ),
    );

    if (conflicting) {
      throw new ConflictException({
        code: 'SCHEDULE_CONFLICT',
        message: `동일 시간대에 이미 지원/확정된 공고("${conflicting.jobPost.title}", ${conflicting.jobPost.startTime}~${conflicting.jobPost.endTime})가 있습니다.`,
      });
    }

    const application = existing
      ? await this.prisma.jobApplication.update({
          where: { id: existing.id },
          data: {
            status: ApplicationStatus.APPLIED,
            message: dto.message ?? null,
            canceledAt: null,
          },
          include: { jobPost: { select: { id: true, title: true, workDate: true, startTime: true, endTime: true } } },
        })
      : await this.prisma.jobApplication.create({
          data: {
            jobPostId: jobId,
            workerId,
            message: dto.message,
            status: ApplicationStatus.APPLIED,
          },
          include: { jobPost: { select: { id: true, title: true, workDate: true, startTime: true, endTime: true } } },
        });

    // 구인자에게 신규 지원 알림
    await this.prisma.notification.create({
      data: {
        userId: job.employerId,
        type: 'NEW_APPLICATION',
        title: '새로운 구직 지원자가 있습니다',
        body: `"${job.title}" 공고에 ${worker.name}님이 지원했습니다.`,
        referenceId: application.id,
      },
    });

    return application;
  }

  async listMyApplications(workerId: string, status?: string) {
    return this.prisma.jobApplication.findMany({
      where: {
        workerId,
        ...(status ? { status: status as ApplicationStatus } : {}),
      },
      include: {
        jobPost: {
          include: {
            category: true,
            location: true,
            employer: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listJobApplications(jobId: string, employerId: string) {
    const job = await this.prisma.jobPost.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
    }
    if (job.employerId !== employerId) {
      throw new ForbiddenException({
        code: 'NOT_JOB_OWNER',
        message: '본인이 등록한 공고의 지원자만 조회할 수 있습니다.',
      });
    }

    const apps = await this.prisma.jobApplication.findMany({
      where: { jobPostId: jobId },
      include: {
        worker: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            isVerified: true,
            workerProfile: {
              select: {
                bio: true,
                careerSummary: true,
                skills: true,
                averageRating: true,
                completedCount: true,
                regionName: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // 개인정보 단계적 공개(PMO 규칙 3): SELECTED 이후에만 실연락처 노출, 지원 단계에서는 마스킹
    const disclosedStatuses = new Set<string>([
      ApplicationStatus.SELECTED,
      ApplicationStatus.CONTRACT_PENDING,
      ApplicationStatus.CONTRACTED,
    ]);

    return apps.map((app) => ({
      ...app,
      worker: {
        ...app.worker,
        phoneNumber: disclosedStatuses.has(app.status)
          ? app.worker.phoneNumber
          : this.maskPhone(app.worker.phoneNumber),
      },
    }));
  }

  async cancelApplication(applicationId: string, workerId: string) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: { jobPost: true, selection: true },
    });
    if (!app) {
      throw new NotFoundException({ code: 'APPLICATION_NOT_FOUND', message: '지원 내역을 찾을 수 없습니다.' });
    }
    if (app.workerId !== workerId) {
      throw new ForbiddenException({ code: 'NOT_APPLICATION_OWNER', message: '본인의 지원만 취소할 수 있습니다.' });
    }
    if (app.status === ApplicationStatus.CONTRACTED) {
      throw new BadRequestException({
        code: 'ALREADY_CONTRACTED',
        message: '계약 체결 완료된 건은 계약 취소 절차를 이용해 주세요.',
      });
    }

    const wasSelected = app.status === ApplicationStatus.SELECTED;

    const updated = await this.prisma.$transaction(async (tx) => {
      const canceled = await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: ApplicationStatus.CANCELED, canceledAt: new Date() },
      });

      if (wasSelected && app.selection) {
        await tx.workerSelection.update({
          where: { id: app.selection.id },
          data: { status: 'CANCELED' },
        });
        // 결원 발생 시 자동 마감됐던 공고를 다시 OPEN으로 전환 (TASK-008)
        if (app.jobPost.status === JobPostStatus.CLOSED) {
          await tx.jobPost.update({
            where: { id: app.jobPostId },
            data: { status: JobPostStatus.OPEN },
          });
        }
        await tx.notification.create({
          data: {
            userId: app.jobPost.employerId,
            type: 'SELECTED_WORKER_CANCELED',
            title: '선정된 작업자가 지원을 취소했습니다',
            body: `"${app.jobPost.title}" 공고에 결원이 발생하여 추가 선정이 가능합니다.`,
            referenceId: app.jobPostId,
          },
        });
      }

      return canceled;
    });

    return updated;
  }

  /**
   * 작업자 선정 (PMO 규칙 3 & TASK-008):
   * SELECT ... FOR UPDATE 비관적 락으로 (SELECTED + CONTRACT_PENDING + CONTRACTED) <= recruit_count 보장
   */
  async selectApplication(applicationId: string, employerId: string) {
    const targetApp = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: { jobPost: true },
    });

    if (!targetApp) {
      throw new NotFoundException({ code: 'APPLICATION_NOT_FOUND', message: '지원 내역을 찾을 수 없습니다.' });
    }
    if (targetApp.jobPost.employerId !== employerId) {
      throw new ForbiddenException({
        code: 'NOT_JOB_OWNER',
        message: '본인이 등록한 공고의 지원자만 선정할 수 있습니다.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      // 비관적 락 획득 (동시 선정 경합 차단)
      const lockedJobs = await tx.$queryRaw<
        Array<{ id: string; recruit_count: number; status: string; title: string }>
      >`
        SELECT id, recruit_count, status, title
        FROM "job_posts"
        WHERE id = ${targetApp.jobPostId}
        FOR UPDATE
      `;

      const lockedJob = lockedJobs[0];
      if (!lockedJob) {
        throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: '구인정보를 찾을 수 없습니다.' });
      }

      const freshApp = await tx.jobApplication.findUnique({ where: { id: applicationId } });
      if (!freshApp || freshApp.status !== ApplicationStatus.APPLIED) {
        throw new BadRequestException({
          code: 'INVALID_APPLICATION_STATUS',
          message: '지원 대기(APPLIED) 상태의 지원자만 선정할 수 있습니다.',
        });
      }

      const activeSelectedCount = await tx.jobApplication.count({
        where: {
          jobPostId: lockedJob.id,
          status: {
            in: [
              ApplicationStatus.SELECTED,
              ApplicationStatus.CONTRACT_PENDING,
              ApplicationStatus.CONTRACTED,
            ],
          },
        },
      });

      if (activeSelectedCount >= lockedJob.recruit_count) {
        throw new ConflictException({
          code: 'RECRUIT_COUNT_EXCEEDED',
          message: `모집 인원(${lockedJob.recruit_count}명)을 초과하여 추가 선정할 수 없습니다.`,
        });
      }

      const updatedApp = await tx.jobApplication.update({
        where: { id: applicationId },
        data: { status: ApplicationStatus.SELECTED },
      });

      await tx.workerSelection.upsert({
        where: { applicationId },
        update: { status: 'SELECTED', selectedAt: new Date() },
        create: {
          jobPostId: lockedJob.id,
          applicationId,
          workerId: freshApp.workerId,
          status: 'SELECTED',
        },
      });

      // 모집 인원 충족 시 공고 자동 마감(CLOSED)
      const nextCount = activeSelectedCount + 1;
      const autoClosed = nextCount >= lockedJob.recruit_count;
      if (autoClosed) {
        await tx.jobPost.update({
          where: { id: lockedJob.id },
          data: { status: JobPostStatus.CLOSED },
        });
      }

      // 개인정보 열람 권한 부여 감사 로그 기록 (PMO 규칙 3)
      await tx.auditLog.create({
        data: {
          actorId: employerId,
          actorType: 'USER',
          action: 'WORKER_SELECTED_PII_UNLOCKED',
          resourceType: 'JOB_APPLICATION',
          resourceId: applicationId,
          metadata: { jobPostId: lockedJob.id, workerId: freshApp.workerId },
        },
      });

      await tx.notification.create({
        data: {
          userId: freshApp.workerId,
          type: 'WORKER_SELECTED',
          title: '작업자로 선정되었습니다',
          body: `"${lockedJob.title}" 공고의 작업자로 선정되었습니다. 전자근로계약서를 확인해 주세요.`,
          referenceId: applicationId,
        },
      });

      return {
        application: updatedApp,
        selectedCount: nextCount,
        recruitCount: lockedJob.recruit_count,
        jobAutoClosed: autoClosed,
      };
    });
  }

  async rejectApplication(applicationId: string, employerId: string) {
    const app = await this.prisma.jobApplication.findUnique({
      where: { id: applicationId },
      include: { jobPost: true },
    });
    if (!app) {
      throw new NotFoundException({ code: 'APPLICATION_NOT_FOUND', message: '지원 내역을 찾을 수 없습니다.' });
    }
    if (app.jobPost.employerId !== employerId) {
      throw new ForbiddenException({
        code: 'NOT_JOB_OWNER',
        message: '본인이 등록한 공고의 지원자만 미선정 처리할 수 있습니다.',
      });
    }
    if (app.status !== ApplicationStatus.APPLIED) {
      throw new BadRequestException({
        code: 'INVALID_APPLICATION_STATUS',
        message: '지원 대기 상태의 지원자만 미선정 처리할 수 있습니다.',
      });
    }

    return this.prisma.jobApplication.update({
      where: { id: applicationId },
      data: { status: ApplicationStatus.REJECTED },
    });
  }
}
