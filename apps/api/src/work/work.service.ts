import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContractStatus, WorkRecordStatus } from '@rpm/shared';
import { PrismaService } from '../prisma/prisma.service';
import { ConfirmWorkDto, CreateWorkRecordDto } from './dto/work.dto';

@Injectable()
export class WorkService {
  constructor(private readonly prisma: PrismaService) {}

  async createWorkRecord(actorId: string, dto: CreateWorkRecordDto) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: dto.contractId },
      include: { jobPost: true, workRecord: true },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    if (contract.employerId !== actorId && contract.workerId !== actorId) {
      throw new ForbiddenException({ code: 'CONTRACT_ACCESS_DENIED', message: '계약 당사자만 접근할 수 있습니다.' });
    }
    if (contract.status !== ContractStatus.SIGNED) {
      throw new BadRequestException({
        code: 'CONTRACT_NOT_SIGNED',
        message: '체결 완료된 계약만 근무 일정을 생성할 수 있습니다.',
      });
    }

    if (contract.workRecord) {
      return contract.workRecord;
    }

    return this.prisma.workRecord.create({
      data: {
        contractId: contract.id,
        workerId: contract.workerId,
        employerId: contract.employerId,
        workDate: contract.jobPost.workDate,
        scheduledStart: contract.jobPost.startTime,
        scheduledEnd: contract.jobPost.endTime,
        status: WorkRecordStatus.SCHEDULED,
      },
      include: { confirmations: true },
    });
  }

  async listMyWorkRecords(userId: string, status?: string) {
    return this.prisma.workRecord.findMany({
      where: {
        OR: [{ workerId: userId }, { employerId: userId }],
        ...(status ? { status: status as WorkRecordStatus } : {}),
      },
      include: {
        contract: {
          select: {
            id: true,
            contractNumber: true,
            jobPost: { select: { id: true, title: true, wageType: true, wageAmount: true } },
          },
        },
        employer: { select: { id: true, name: true } },
        worker: { select: { id: true, name: true } },
        confirmations: true,
      },
      orderBy: [{ workDate: 'asc' }, { createdAt: 'desc' }],
    });
  }

  /**
   * 양측 교차 근무 완료 확인:
   * - 한쪽만 확인 시 CONFIRM_PENDING
   * - 양측 일치 시 COMPLETED
   * - 실근무시간/추가근무/완료여부 불일치 시 DISPUTE_REVIEW + dispute_cases 자동 생성
   */
  async confirmWork(workId: string, userId: string, dto: ConfirmWorkDto) {
    const work = await this.prisma.workRecord.findUnique({
      where: { id: workId },
      include: { confirmations: true, contract: true },
    });

    if (!work) {
      throw new NotFoundException({ code: 'WORK_RECORD_NOT_FOUND', message: '근무 일정을 찾을 수 없습니다.' });
    }
    if (work.employerId !== userId && work.workerId !== userId) {
      throw new ForbiddenException({ code: 'WORK_ACCESS_DENIED', message: '근무 당사자만 완료 확인할 수 있습니다.' });
    }

    const confirmerRole = work.employerId === userId ? 'EMPLOYER' : 'WORKER';
    const extraMinutes = dto.extraMinutes ?? 0;

    return this.prisma.$transaction(async (tx) => {
      await tx.workConfirmation.upsert({
        where: {
          workRecordId_confirmerRole: {
            workRecordId: workId,
            confirmerRole,
          },
        },
        update: {
          confirmerId: userId,
          isCompleted: dto.isCompleted,
          actualMinutes: dto.actualMinutes,
          extraMinutes,
          memo: dto.memo,
          confirmedAt: new Date(),
        },
        create: {
          workRecordId: workId,
          confirmerId: userId,
          confirmerRole,
          isCompleted: dto.isCompleted,
          actualMinutes: dto.actualMinutes,
          extraMinutes,
          memo: dto.memo,
        },
      });

      const allConfirmations = await tx.workConfirmation.findMany({
        where: { workRecordId: workId },
      });

      const empConf = allConfirmations.find((c) => c.confirmerRole === 'EMPLOYER');
      const wrkConf = allConfirmations.find((c) => c.confirmerRole === 'WORKER');

      if (!empConf || !wrkConf) {
        const pending = await tx.workRecord.update({
          where: { id: workId },
          data: { status: WorkRecordStatus.CONFIRM_PENDING },
          include: { confirmations: true },
        });
        return { workRecord: pending, disputeCase: null };
      }

      // 양측 확인 결과 교차 비교
      const isMatched =
        empConf.isCompleted === wrkConf.isCompleted &&
        empConf.isCompleted === true &&
        empConf.actualMinutes === wrkConf.actualMinutes &&
        empConf.extraMinutes === wrkConf.extraMinutes;

      if (isMatched) {
        const completed = await tx.workRecord.update({
          where: { id: workId },
          data: {
            status: WorkRecordStatus.COMPLETED,
            actualMinutes: empConf.actualMinutes,
            completedAt: new Date(),
          },
          include: { confirmations: true },
        });

        await tx.workerProfile.upsert({
          where: { userId: work.workerId },
          update: { completedCount: { increment: 1 } },
          create: { userId: work.workerId, completedCount: 1 },
        });

        await tx.employerProfile.upsert({
          where: { userId: work.employerId },
          update: { completedCount: { increment: 1 } },
          create: { userId: work.employerId, completedCount: 1 },
        });

        return { workRecord: completed, disputeCase: null };
      }

      // 불일치 -> 자동으로 DISPUTE_REVIEW 및 분쟁 케이스 생성
      const disputedWork = await tx.workRecord.update({
        where: { id: workId },
        data: { status: WorkRecordStatus.DISPUTE_REVIEW },
        include: { confirmations: true },
      });

      const disputeCase = await tx.disputeCase.create({
        data: {
          contractId: work.contractId,
          category: 'WORK_MISMATCH',
          status: 'OPEN',
          summary: `근무 완료 확인 불일치 — 구인자(완료:${empConf.isCompleted}, 실근무:${empConf.actualMinutes}분, 추가:${empConf.extraMinutes}분) vs 구직자(완료:${wrkConf.isCompleted}, 실근무:${wrkConf.actualMinutes}분, 추가:${wrkConf.extraMinutes}분)`,
        },
      });

      await tx.notification.createMany({
        data: [
          {
            userId: work.employerId,
            type: 'WORK_DISPUTE_OPENED',
            title: '근무 확인 불일치로 분쟁 검토가 접수되었습니다',
            body: '양측 근무 확인 내역이 일치하지 않아 관리자 검토 상태로 전환되었습니다.',
            referenceId: disputeCase.id,
          },
          {
            userId: work.workerId,
            type: 'WORK_DISPUTE_OPENED',
            title: '근무 확인 불일치로 분쟁 검토가 접수되었습니다',
            body: '양측 근무 확인 내역이 일치하지 않아 관리자 검토 상태로 전환되었습니다.',
            referenceId: disputeCase.id,
          },
        ],
      });

      return { workRecord: disputedWork, disputeCase };
    });
  }
}
