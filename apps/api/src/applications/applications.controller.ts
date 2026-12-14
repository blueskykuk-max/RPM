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
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ApplicationsService } from './applications.service';
import { CreateApplicationDto } from './dto/applications.dto';

@ApiTags('Applications & Selection')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ApplicationsController {
  constructor(private readonly applicationsService: ApplicationsService) {}

  @Post('jobs/:jobId/applications')
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구직 신청 (본인인증, 중복 지원, 시간대 겹침 검증)' })
  applyToJob(
    @Param('jobId') jobId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateApplicationDto,
  ) {
    return this.applicationsService.applyToJob(jobId, req.user!.id, dto);
  }

  @Get('applications/me')
  @ApiOperation({ summary: '내 구직 지원 내역 조회 (구직자용)' })
  listMyApplications(@Req() req: AuthenticatedRequest, @Query('status') status?: string) {
    return this.applicationsService.listMyApplications(req.user!.id, status);
  }

  @Get('jobs/:jobId/applications')
  @ApiOperation({ summary: '공고 지원자 목록 조회 (구인자용, 선정 전 연락처 마스킹)' })
  listJobApplications(@Param('jobId') jobId: string, @Req() req: AuthenticatedRequest) {
    return this.applicationsService.listJobApplications(jobId, req.user!.id);
  }

  @Post('applications/:applicationId/cancel')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '구직 지원 취소 (선정 후 취소 시 결원 재오픈 및 구인자 알림)' })
  cancelApplication(
    @Param('applicationId') applicationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.applicationsService.cancelApplication(applicationId, req.user!.id);
  }

  @Post('applications/:applicationId/select')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '작업자 최종 선정 (SELECT FOR UPDATE 비관적 락 동시성 제어 + 자동 마감)' })
  selectApplication(
    @Param('applicationId') applicationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.applicationsService.selectApplication(applicationId, req.user!.id);
  }

  @Post('applications/:applicationId/reject')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '지원자 미선정 처리' })
  rejectApplication(
    @Param('applicationId') applicationId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.applicationsService.rejectApplication(applicationId, req.user!.id);
  }
}
