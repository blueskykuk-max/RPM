import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentStatus } from '@rpm/shared';
import { PrismaService } from '../prisma/prisma.service';
import { ConfirmPaymentDto, DisputePaymentDto, RegisterPaymentDto } from './dto/payments.dto';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listMyPayments(userId: string, status?: string) {
    return this.prisma.paymentRecord.findMany({
      where: {
        OR: [{ payerId: userId }, { payeeId: userId }],
        ...(status ? { status: status as PaymentStatus } : {}),
      },
      include: {
        contract: {
          select: {
            id: true,
            contractNumber: true,
            jobPost: { select: { id: true, title: true, workDate: true } },
          },
        },
        payer: { select: { id: true, name: true } },
        payee: { select: { id: true, name: true } },
        confirmations: { orderBy: { confirmedAt: 'desc' } },
        disputes: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * 계약 당사자 간 정산 계좌 안전 열람 + audit_logs 열람 이력 필수 기록 (TASK-011)
   */
  async getSettlementAccount(paymentId: string, viewerId: string, ipAddress?: string) {
    const payment = await this.prisma.paymentRecord.findUnique({
      where: { id: paymentId },
      include: {
        payee: { select: { id: true, name: true, phoneNumber: true } },
      },
    });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: '급여 기록을 찾을 수 없습니다.' });
    }
    if (payment.payerId !== viewerId && payment.payeeId !== viewerId) {
      throw new ForbiddenException({
        code: 'PAYMENT_ACCESS_DENIED',
        message: '계약 당사자만 정산 계좌 정보를 열람할 수 있습니다.',
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorId: viewerId,
        actorType: 'USER',
        action: 'SETTLEMENT_ACCOUNT_VIEWED',
        resourceType: 'PAYMENT_RECORD',
        resourceId: paymentId,
        ipAddress,
        metadata: { contractId: payment.contractId, payeeId: payment.payeeId },
      },
    });

    return {
      paymentId: payment.id,
      payeeName: payment.payee.name,
      payeePhone: payment.payee.phoneNumber,
      payMethod: payment.payMethod,
      amount: payment.amount,
      auditLogged: true,
    };
  }

  async registerPayment(paymentId: string, payerId: string, dto: RegisterPaymentDto) {
    const payment = await this.prisma.paymentRecord.findUnique({ where: { id: paymentId } });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: '급여 기록을 찾을 수 없습니다.' });
    }
    if (payment.payerId !== payerId) {
      throw new ForbiddenException({
        code: 'ONLY_PAYER_CAN_REGISTER',
        message: '구인자 본인만 급여 지급 등록을 할 수 있습니다.',
      });
    }
    if (payment.status === PaymentStatus.CONFIRMED) {
      throw new BadRequestException({
        code: 'ALREADY_CONFIRMED',
        message: '이미 수령 확인이 완료된 급여입니다.',
      });
    }

    const updated = await this.prisma.paymentRecord.update({
      where: { id: paymentId },
      data: {
        amount: dto.amount,
        payMethod: dto.payMethod,
        memo: dto.memo,
        paidAt: new Date(),
        status: PaymentStatus.CONFIRM_PENDING,
      },
      include: { confirmations: true, disputes: true },
    });

    await this.prisma.notification.create({
      data: {
        userId: payment.payeeId,
        type: 'PAYMENT_REGISTERED',
        title: '급여 지급이 등록되었습니다',
        body: `${dto.amount.toLocaleString()}원(${dto.payMethod}) 지급이 등록되었습니다. 수령 확인을 진행해 주세요.`,
        referenceId: paymentId,
      },
    });

    return updated;
  }

  async confirmPayment(paymentId: string, payeeId: string, dto: ConfirmPaymentDto) {
    const payment = await this.prisma.paymentRecord.findUnique({ where: { id: paymentId } });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: '급여 기록을 찾을 수 없습니다.' });
    }
    if (payment.payeeId !== payeeId) {
      throw new ForbiddenException({
        code: 'ONLY_PAYEE_CAN_CONFIRM',
        message: '구직자 본인만 급여 수령 확인을 할 수 있습니다.',
      });
    }
    if (payment.status !== PaymentStatus.CONFIRM_PENDING && payment.status !== PaymentStatus.PAID) {
      throw new BadRequestException({
        code: 'PAYMENT_NOT_REGISTERED',
        message: '구인자의 급여 지급 등록 이후에 수령 확인이 가능합니다.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.paymentConfirmation.create({
        data: {
          paymentRecordId: paymentId,
          confirmedBy: payeeId,
          isReceived: dto.isReceived,
          memo: dto.memo,
        },
      });

      const nextStatus = dto.isReceived ? PaymentStatus.CONFIRMED : PaymentStatus.DISPUTED;
      const updated = await tx.paymentRecord.update({
        where: { id: paymentId },
        data: { status: nextStatus },
        include: { confirmations: true, disputes: true },
      });

      // 구인자 임금 지급 확인율 실시간 갱신
      const [totalPayments, confirmedPayments] = await Promise.all([
        tx.paymentRecord.count({ where: { payerId: payment.payerId } }),
        tx.paymentRecord.count({
          where: { payerId: payment.payerId, status: PaymentStatus.CONFIRMED },
        }),
      ]);
      const rate = totalPayments > 0 ? Math.round((confirmedPayments / totalPayments) * 1000) / 10 : 100;
      await tx.employerProfile.upsert({
        where: { userId: payment.payerId },
        update: { paymentConfirmRate: rate },
        create: { userId: payment.payerId, paymentConfirmRate: rate },
      });

      return updated;
    });
  }

  async disputePayment(paymentId: string, reporterId: string, dto: DisputePaymentDto) {
    const payment = await this.prisma.paymentRecord.findUnique({ where: { id: paymentId } });
    if (!payment) {
      throw new NotFoundException({ code: 'PAYMENT_NOT_FOUND', message: '급여 기록을 찾을 수 없습니다.' });
    }
    if (payment.payeeId !== reporterId && payment.payerId !== reporterId) {
      throw new ForbiddenException({
        code: 'PAYMENT_ACCESS_DENIED',
        message: '급여 당사자만 이의제기를 접수할 수 있습니다.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const paymentDispute = await tx.paymentDispute.create({
        data: {
          paymentRecordId: paymentId,
          reporterId,
          reason: dto.reason,
          evidenceUrl: dto.evidenceUrl,
          status: 'OPEN',
        },
      });

      const updated = await tx.paymentRecord.update({
        where: { id: paymentId },
        data: { status: PaymentStatus.DISPUTED },
        include: { disputes: true },
      });

      const disputeCase = await tx.disputeCase.create({
        data: {
          contractId: payment.contractId,
          category: 'PAYMENT',
          status: 'OPEN',
          summary: `급여 미지급/이의제기 접수: ${dto.reason}`,
        },
      });

      await tx.notification.create({
        data: {
          userId: payment.payerId,
          type: 'PAYMENT_DISPUTED',
          title: '급여 미지급 이의제기가 접수되었습니다',
          body: `사유: ${dto.reason}`,
          referenceId: disputeCase.id,
        },
      });

      return { paymentRecord: updated, paymentDispute, disputeCase };
    });
  }
}
