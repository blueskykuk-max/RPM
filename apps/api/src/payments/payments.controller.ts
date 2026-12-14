import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConfirmPaymentDto, DisputePaymentDto, RegisterPaymentDto } from './dto/payments.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('me')
  @ApiOperation({ summary: '내 급여 지급/수령 내역 조회' })
  listMine(@Req() req: AuthenticatedRequest, @Query('status') status?: string) {
    return this.paymentsService.listMyPayments(req.user!.id, status);
  }

  @Get(':paymentId/account')
  @ApiOperation({ summary: '계약 당사자 정산 계좌 안전 열람 (audit_logs 기록)' })
  getAccount(@Param('paymentId') paymentId: string, @Req() req: AuthenticatedRequest & Request) {
    return this.paymentsService.getSettlementAccount(paymentId, req.user!.id, req.ip);
  }

  @Post(':paymentId/register')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구인자 직접 급여 지급 등록 (CONFIRM_PENDING)' })
  register(
    @Param('paymentId') paymentId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: RegisterPaymentDto,
  ) {
    return this.paymentsService.registerPayment(paymentId, req.user!.id, dto);
  }

  @Post(':paymentId/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구직자 급여 수령 확인 (CONFIRMED)' })
  confirm(
    @Param('paymentId') paymentId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: ConfirmPaymentDto,
  ) {
    return this.paymentsService.confirmPayment(paymentId, req.user!.id, dto);
  }

  @Post(':paymentId/dispute')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '급여 미지급 이의제기 및 증빙 접수 (DISPUTED)' })
  dispute(
    @Param('paymentId') paymentId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: DisputePaymentDto,
  ) {
    return this.paymentsService.disputePayment(paymentId, req.user!.id, dto);
  }
}
