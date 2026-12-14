import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ContractsService } from './contracts.service';
import {
  AmendContractDto,
  CreateContractDto,
  RejectContractDto,
  SendContractDto,
  SignContractDto,
} from './dto/contracts.dto';

@ApiTags('Contracts')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('contracts')
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Post()
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '전자근로계약서 작성 (선정 건 기반 v1 및 SHA-256 해시 생성)' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateContractDto) {
    return this.contractsService.createContract(req.user!.id, dto);
  }

  @Get()
  @ApiOperation({ summary: '내 전자계약서 목록 조회 (당사자 본인 건만)' })
  listMine(@Req() req: AuthenticatedRequest) {
    return this.contractsService.listMyContracts(req.user!.id);
  }

  @Get(':contractId')
  @ApiOperation({ summary: '전자계약서 상세, 버전·서명·변경 이력 조회' })
  getOne(@Param('contractId') contractId: string, @Req() req: AuthenticatedRequest) {
    return this.contractsService.getContractById(contractId, req.user!.id);
  }

  @Post(':contractId/send')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구인자 선행 전자서명 및 계약서 발송' })
  send(
    @Param('contractId') contractId: string,
    @Req() req: AuthenticatedRequest & Request,
    @Body() dto: SendContractDto,
  ) {
    return this.contractsService.sendContract(contractId, req.user!.id, dto, {
      ipAddress: req.ip,
    });
  }

  @Post(':contractId/sign')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구직자 전자서명 완료 및 불변 PDF 생성' })
  sign(
    @Param('contractId') contractId: string,
    @Req() req: AuthenticatedRequest & Request,
    @Body() dto: SignContractDto,
  ) {
    return this.contractsService.signContract(contractId, req.user!.id, dto, {
      ipAddress: req.ip,
    });
  }

  @Post(':contractId/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구직자 계약서 거절 / 수정 요청' })
  reject(
    @Param('contractId') contractId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: RejectContractDto,
  ) {
    return this.contractsService.rejectContract(contractId, req.user!.id, dto);
  }

  @Post(':contractId/amend')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '변경계약 신규 버전 생성 (원본 불변 보존)' })
  amend(
    @Param('contractId') contractId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: AmendContractDto,
  ) {
    return this.contractsService.amendContract(contractId, req.user!.id, dto);
  }

  @Get(':contractId/document')
  @ApiOperation({ summary: '체결된 전자근로계약서 불변 PDF 다운로드' })
  async downloadDocument(
    @Param('contractId') contractId: string,
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    const doc = await this.contractsService.getContractDocument(contractId, req.user!.id);
    res.setHeader('Content-Type', doc.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${doc.filename}"`);
    res.setHeader('X-Contract-File-SHA256', doc.fileHash);
    res.send(doc.buffer);
  }
}
