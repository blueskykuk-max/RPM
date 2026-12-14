import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, ContractStatus, PaymentStatus, WorkRecordStatus } from '@rpm/shared';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import {
  AmendContractDto,
  CreateContractDto,
  RejectContractDto,
  SendContractDto,
  SignContractDto,
} from './dto/contracts.dto';
import { STORAGE_PROVIDER, StorageProvider } from './providers/storage.provider';
import { generateContractPdfBuffer } from './utils/pdf-generator';

@Injectable()
export class ContractsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  private sha256(data: string | Buffer): string {
    return createHash('sha256').update(data).digest('hex');
  }

  private generateContractNumber(): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(100000 + Math.random() * 900000);
    return `RPM-${datePart}-${rand}`;
  }

  private assertPartyAccess(
    contract: { employerId: string; workerId: string },
    userId: string,
  ) {
    if (contract.employerId !== userId && contract.workerId !== userId) {
      throw new ForbiddenException({
        code: 'CONTRACT_ACCESS_DENIED',
        message: '계약 당사자만 접근할 수 있습니다.',
      });
    }
  }

  async createContract(employerId: string, dto: CreateContractDto) {
    // selectionId 또는 applicationId 모두 허용하여 UI 편의성 확보
    const selection = await this.prisma.workerSelection.findFirst({
      where: {
        OR: [{ id: dto.selectionId }, { applicationId: dto.selectionId }],
        status: 'SELECTED',
      },
      include: {
        jobPost: { include: { location: true, category: true } },
        worker: { select: { id: true, name: true, phoneNumber: true } },
        contract: true,
      },
    });

    if (!selection) {
      throw new NotFoundException({
        code: 'SELECTION_NOT_FOUND',
        message: '유효한 작업자 선정 이력을 찾을 수 없습니다.',
      });
    }
    if (selection.jobPost.employerId !== employerId) {
      throw new ForbiddenException({
        code: 'NOT_JOB_OWNER',
        message: '구인자 본인만 계약서를 작성할 수 있습니다.',
      });
    }
    if (selection.contract) {
      throw new ConflictException({
        code: 'CONTRACT_ALREADY_EXISTS',
        message: '이미 해당 선정 건에 대한 계약서가 생성되어 있습니다.',
      });
    }

    const employer = await this.prisma.user.findUniqueOrThrow({
      where: { id: employerId },
      include: { employerProfile: true },
    });

    const contractType = dto.contractType ?? 'DAILY_LABOR';
    const templateKey =
      contractType === 'SERVICE_OUTSOURCING'
        ? 'contract_template_service_outsourcing'
        : 'contract_template_daily_labor';
    const templateSetting = await this.prisma.systemSetting.findUnique({
      where: { key: templateKey },
    });
    const templateClauses =
      (templateSetting?.value as { clauses?: string[] } | null)?.clauses ?? [
        '1. 근로장소 및 업무내용은 본 계약서에 명시된 조건에 따릅니다.',
        '2. 급여는 약정 지급일 및 지급방식에 따라 직접 지급합니다.',
      ];

    const contentJson = {
      contractType,
      jobTitle: selection.jobPost.title,
      categoryName: selection.jobPost.category.name,
      workDate: selection.jobPost.workDate.toISOString().slice(0, 10),
      startTime: selection.jobPost.startTime,
      endTime: selection.jobPost.endTime,
      breakMinutes: selection.jobPost.breakMinutes,
      wageType: selection.jobPost.wageType,
      wageAmount: selection.jobPost.wageAmount,
      payDayRule: selection.jobPost.payDayRule,
      payMethod: selection.jobPost.payMethod,
      workAddress: selection.jobPost.location?.address ?? '',
      employer: {
        id: employer.id,
        name: employer.name,
        businessName: employer.employerProfile?.businessName ?? null,
      },
      worker: {
        id: selection.worker.id,
        name: selection.worker.name,
      },
      clauses: templateClauses,
      specialTerms: dto.specialTerms ?? '',
    };

    const contentHash = this.sha256(JSON.stringify(contentJson));
    const contractNumber = this.generateContractNumber();

    return this.prisma.$transaction(async (tx) => {
      const contract = await tx.contract.create({
        data: {
          jobPostId: selection.jobPostId,
          selectionId: selection.id,
          employerId,
          workerId: selection.workerId,
          contractNumber,
          contractType,
          status: ContractStatus.DRAFT,
          currentVersion: 1,
          versions: {
            create: {
              version: 1,
              contentJson,
              contentHash,
            },
          },
          events: {
            create: {
              actorId: employerId,
              eventType: 'CREATED',
              metadata: { version: 1, contentHash },
            },
          },
        },
        include: {
          versions: { orderBy: { version: 'desc' } },
          signatures: true,
          documents: true,
          events: { orderBy: { createdAt: 'desc' } },
        },
      });

      await tx.jobApplication.update({
        where: { id: selection.applicationId },
        data: { status: ApplicationStatus.CONTRACT_PENDING },
      });

      return contract;
    });
  }

  async listMyContracts(userId: string) {
    return this.prisma.contract.findMany({
      where: {
        OR: [{ employerId: userId }, { workerId: userId }],
      },
      include: {
        jobPost: { select: { id: true, title: true, workDate: true, startTime: true, endTime: true } },
        employer: { select: { id: true, name: true } },
        worker: { select: { id: true, name: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
        documents: { orderBy: { version: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getContractById(contractId: string, userId: string) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: {
        jobPost: { include: { location: true, category: true } },
        employer: { select: { id: true, name: true, phoneNumber: true } },
        worker: { select: { id: true, name: true, phoneNumber: true } },
        versions: { orderBy: { version: 'desc' } },
        signatures: { orderBy: { signedAt: 'asc' } },
        documents: { orderBy: { version: 'desc' } },
        events: { orderBy: { createdAt: 'desc' } },
        workRecord: true,
        paymentRecord: true,
      },
    });

    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    this.assertPartyAccess(contract, userId);
    return contract;
  }

  /**
   * 구인자 선행 서명 및 발송 (DRAFT | REJECTED | AMENDED -> SENT)
   */
  async sendContract(
    contractId: string,
    employerId: string,
    dto: SendContractDto,
    meta?: { ipAddress?: string },
  ) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    if (contract.employerId !== employerId) {
      throw new ForbiddenException({ code: 'ONLY_EMPLOYER_CAN_SEND', message: '구인자만 계약서를 발송할 수 있습니다.' });
    }
    if (contract.status === ContractStatus.SIGNED) {
      throw new BadRequestException({
        code: 'ALREADY_SIGNED',
        message: '이미 체결된 계약서입니다. 조건 변경은 변경계약(/amend)을 이용해 주세요.',
      });
    }

    const latestVersion = contract.versions[0];

    return this.prisma.$transaction(async (tx) => {
      await tx.contractSignature.create({
        data: {
          contractId,
          version: contract.currentVersion,
          signerId: employerId,
          signerRole: 'EMPLOYER',
          signatureData: dto.signatureData,
          contentHash: latestVersion.contentHash,
          ipAddress: meta?.ipAddress,
          deviceInfo: dto.deviceInfo,
        },
      });

      const updated = await tx.contract.update({
        where: { id: contractId },
        data: { status: ContractStatus.SENT },
        include: { versions: { orderBy: { version: 'desc' } }, signatures: true, documents: true },
      });

      await tx.contractEvent.create({
        data: {
          contractId,
          actorId: employerId,
          eventType: 'SENT_BY_EMPLOYER',
          metadata: { version: contract.currentVersion, contentHash: latestVersion.contentHash },
        },
      });

      await tx.notification.create({
        data: {
          userId: contract.workerId,
          type: 'CONTRACT_SENT',
          title: '전자근로계약서가 도착했습니다',
          body: `계약번호 ${contract.contractNumber} 계약서를 확인하고 전자서명을 완료해 주세요.`,
          referenceId: contractId,
        },
      });

      return updated;
    });
  }

  /**
   * 구직자 전자서명 -> 양측 서명 완료 시 SIGNED + 불변 PDF 생성 + 근무/급여 레코드 자동 생성
   */
  async signContract(
    contractId: string,
    workerId: string,
    dto: SignContractDto,
    meta?: { ipAddress?: string },
  ) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: {
        jobPost: true,
        selection: true,
        employer: { select: { id: true, name: true } },
        worker: { select: { id: true, name: true } },
        versions: { orderBy: { version: 'desc' }, take: 1 },
        signatures: { orderBy: { signedAt: 'desc' } },
      },
    });

    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    if (contract.workerId !== workerId) {
      throw new ForbiddenException({ code: 'ONLY_WORKER_CAN_SIGN', message: '구직자 본인만 서명할 수 있습니다.' });
    }
    if (contract.status !== ContractStatus.SENT) {
      throw new BadRequestException({
        code: 'CONTRACT_NOT_SENT',
        message: '발송(SENT) 상태의 계약서만 서명할 수 있습니다.',
      });
    }

    const latestVersion = contract.versions[0];
    const employerSig = contract.signatures.find(
      (s) => s.version === contract.currentVersion && s.signerRole === 'EMPLOYER',
    );
    const signedAt = new Date();
    const content = latestVersion.contentJson as Record<string, unknown>;

    // 불변 PDF 생성 및 스토리지 저장
    const pdfBuffer = generateContractPdfBuffer({
      contractNumber: contract.contractNumber,
      version: contract.currentVersion,
      contractType: contract.contractType,
      jobTitle: String(content.jobTitle ?? contract.jobPost.title),
      employerName: contract.employer.name,
      workerName: contract.worker.name,
      workDate: String(content.workDate ?? contract.jobPost.workDate.toISOString().slice(0, 10)),
      startTime: String(content.startTime ?? contract.jobPost.startTime),
      endTime: String(content.endTime ?? contract.jobPost.endTime),
      breakMinutes: Number(content.breakMinutes ?? contract.jobPost.breakMinutes),
      wageType: String(content.wageType ?? contract.jobPost.wageType),
      wageAmount: Number(content.wageAmount ?? contract.jobPost.wageAmount),
      workAddress: String(content.workAddress ?? ''),
      contentHash: latestVersion.contentHash,
      employerSignedAt: employerSig?.signedAt.toISOString(),
      workerSignedAt: signedAt.toISOString(),
    });

    const fileHash = this.sha256(pdfBuffer);
    const storageKey = await this.storage.saveBuffer(
      `contracts/${contract.contractNumber}_v${contract.currentVersion}.pdf`,
      pdfBuffer,
    );

    return this.prisma.$transaction(async (tx) => {
      await tx.contractSignature.create({
        data: {
          contractId,
          version: contract.currentVersion,
          signerId: workerId,
          signerRole: 'WORKER',
          signatureData: dto.signatureData,
          contentHash: latestVersion.contentHash,
          ipAddress: meta?.ipAddress,
          deviceInfo: dto.deviceInfo,
          signedAt,
        },
      });

      await tx.contractDocument.create({
        data: {
          contractId,
          version: contract.currentVersion,
          fileUrl: storageKey,
          fileHash,
          mimeType: 'application/pdf',
        },
      });

      const updated = await tx.contract.update({
        where: { id: contractId },
        data: {
          status: ContractStatus.SIGNED,
          signedAt,
        },
        include: {
          versions: { orderBy: { version: 'desc' } },
          signatures: true,
          documents: { orderBy: { version: 'desc' } },
        },
      });

      await tx.jobApplication.update({
        where: { id: contract.selection.applicationId },
        data: { status: ApplicationStatus.CONTRACTED },
      });

      await tx.employerProfile.upsert({
        where: { userId: contract.employerId },
        update: { contractedCount: { increment: 1 } },
        create: { userId: contract.employerId, contractedCount: 1 },
      });

      // 계약 체결 시 근무 기록(WorkRecord) 및 급여 기록(PaymentRecord) 자동 생성 (없을 때만)
      await tx.workRecord.upsert({
        where: { contractId },
        update: {},
        create: {
          contractId,
          workerId: contract.workerId,
          employerId: contract.employerId,
          workDate: contract.jobPost.workDate,
          scheduledStart: String(content.startTime ?? contract.jobPost.startTime),
          scheduledEnd: String(content.endTime ?? contract.jobPost.endTime),
          status: WorkRecordStatus.SCHEDULED,
        },
      });

      await tx.paymentRecord.upsert({
        where: { contractId },
        update: { amount: Number(content.wageAmount ?? contract.jobPost.wageAmount) },
        create: {
          contractId,
          payerId: contract.employerId,
          payeeId: contract.workerId,
          amount: Number(content.wageAmount ?? contract.jobPost.wageAmount),
          payMethod: String(content.payMethod ?? contract.jobPost.payMethod),
          status: PaymentStatus.PENDING,
        },
      });

      await tx.contractEvent.create({
        data: {
          contractId,
          actorId: workerId,
          eventType: 'SIGNED_AND_PDF_GENERATED',
          metadata: { version: contract.currentVersion, contentHash: latestVersion.contentHash, fileHash },
        },
      });

      await tx.notification.create({
        data: {
          userId: contract.employerId,
          type: 'CONTRACT_SIGNED',
          title: '전자근로계약서가 체결되었습니다',
          body: `${contract.worker.name}님이 서명을 완료하여 계약(${contract.contractNumber})이 체결되었습니다.`,
          referenceId: contractId,
        },
      });

      return updated;
    });
  }

  async rejectContract(contractId: string, workerId: string, dto: RejectContractDto) {
    const contract = await this.prisma.contract.findUnique({ where: { id: contractId } });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    if (contract.workerId !== workerId) {
      throw new ForbiddenException({ code: 'ONLY_WORKER_CAN_REJECT', message: '구직자만 거절/수정요청할 수 있습니다.' });
    }
    if (contract.status !== ContractStatus.SENT) {
      throw new BadRequestException({ code: 'INVALID_CONTRACT_STATUS', message: '발송 상태의 계약서만 거절할 수 있습니다.' });
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.contract.update({
        where: { id: contractId },
        data: { status: ContractStatus.REJECTED },
      });

      await tx.contractEvent.create({
        data: {
          contractId,
          actorId: workerId,
          eventType: 'REJECTED_BY_WORKER',
          metadata: { reason: dto.reason },
        },
      });

      await tx.notification.create({
        data: {
          userId: contract.employerId,
          type: 'CONTRACT_REJECTED',
          title: '계약서 수정 요청/거절이 접수되었습니다',
          body: `사유: ${dto.reason}`,
          referenceId: contractId,
        },
      });

      return updated;
    });
  }

  /**
   * 변경계약 (원본 불변 보존 -> 신규 contract_versions v+1 생성)
   */
  async amendContract(contractId: string, actorId: string, dto: AmendContractDto) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    this.assertPartyAccess(contract, actorId);

    const prevVersion = contract.versions[0];
    const prevJson = prevVersion.contentJson as Record<string, unknown>;
    const nextVersionNumber = contract.currentVersion + 1;

    const nextJson = {
      ...prevJson,
      ...(dto.wageAmount !== undefined ? { wageAmount: dto.wageAmount } : {}),
      ...(dto.endTime !== undefined ? { endTime: dto.endTime } : {}),
      ...(dto.specialTerms !== undefined ? { specialTerms: dto.specialTerms } : {}),
      amendedFromVersion: contract.currentVersion,
      amendReason: dto.amendReason,
    };

    const nextHash = this.sha256(JSON.stringify(nextJson));

    return this.prisma.$transaction(async (tx) => {
      await tx.contractVersion.create({
        data: {
          contractId,
          version: nextVersionNumber,
          contentJson: nextJson,
          contentHash: nextHash,
          amendReason: dto.amendReason,
        },
      });

      const updated = await tx.contract.update({
        where: { id: contractId },
        data: {
          currentVersion: nextVersionNumber,
          status: ContractStatus.AMENDED,
        },
        include: { versions: { orderBy: { version: 'desc' } }, signatures: true, documents: true },
      });

      await tx.contractEvent.create({
        data: {
          contractId,
          actorId,
          eventType: 'AMENDED_VERSION_CREATED',
          metadata: { version: nextVersionNumber, amendReason: dto.amendReason, contentHash: nextHash },
        },
      });

      return updated;
    });
  }

  async getContractDocument(contractId: string, userId: string) {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      include: { documents: { orderBy: { version: 'desc' }, take: 1 } },
    });
    if (!contract) {
      throw new NotFoundException({ code: 'CONTRACT_NOT_FOUND', message: '계약서를 찾을 수 없습니다.' });
    }
    this.assertPartyAccess(contract, userId);

    const doc = contract.documents[0];
    if (!doc) {
      throw new NotFoundException({
        code: 'CONTRACT_DOCUMENT_NOT_READY',
        message: '양측 서명 완료 후 계약서 PDF가 생성됩니다.',
      });
    }

    const buffer = await this.storage.readBuffer(doc.fileUrl);
    return {
      filename: `${contract.contractNumber}_v${doc.version}.pdf`,
      mimeType: doc.mimeType,
      fileHash: doc.fileHash,
      buffer,
    };
  }
}
