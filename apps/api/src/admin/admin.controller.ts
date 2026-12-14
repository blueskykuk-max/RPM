import { Body, Controller, Get, Param, Patch, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { JobPostStatus, UserStatus } from '@rpm/shared';
import { IsBoolean, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';
import type { Request } from 'express';
import { AdminAuthenticatedRequest, AdminJwtAuthGuard } from '../auth/guards/admin-jwt-auth.guard';
import { AdminService } from './admin.service';

class UpdateUserStatusDto {
  @ApiProperty({ enum: UserStatus })
  @IsEnum(UserStatus)
  status: UserStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

class UpdateJobStatusDto {
  @ApiProperty({ enum: JobPostStatus })
  @IsEnum(JobPostStatus)
  status: JobPostStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

class ResolveViolationDto {
  @ApiProperty({ example: 'RESOLVED' })
  @IsString()
  @IsNotEmpty()
  status: string;

  @ApiProperty({ example: '증빙 확인 결과 무단결근 확정, 경고/제재 처리' })
  @IsString()
  @IsNotEmpty()
  adminDecision: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  suspendTarget?: boolean;
}

class UpdateReviewVisibilityDto {
  @ApiProperty()
  @IsBoolean()
  isHidden: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

class UpdateSettingDto {
  @ApiProperty()
  @IsObject()
  value: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}

@ApiTags('Admin Operations')
@ApiBearerAuth()
@UseGuards(AdminJwtAuthGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: '관리자 대시보드 핵심 지표 통계 조회' })
  dashboard() {
    return this.adminService.getDashboard();
  }

  @Get('users')
  @ApiOperation({ summary: '회원 목록 검색 및 상태 조회' })
  listUsers(@Query('q') q?: string, @Query('status') status?: string) {
    return this.adminService.listUsers(q, status);
  }

  @Patch('users/:userId/status')
  @ApiOperation({ summary: '회원 이용정지/해제/탈퇴 상태 변경 (거래 차단 연동)' })
  updateUserStatus(
    @Param('userId') userId: string,
    @Req() req: AdminAuthenticatedRequest & Request,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(req.admin!.id, userId, dto.status, dto.reason, req.ip);
  }

  @Get('jobs')
  @ApiOperation({ summary: '구인정보 전체 조회' })
  listJobs(@Query('status') status?: string) {
    return this.adminService.listJobs(status);
  }

  @Patch('jobs/:jobId/status')
  @ApiOperation({ summary: '구인정보 차단(BLOCKED) / 강제 종료(CLOSED)' })
  updateJobStatus(
    @Param('jobId') jobId: string,
    @Req() req: AdminAuthenticatedRequest & Request,
    @Body() dto: UpdateJobStatusDto,
  ) {
    return this.adminService.updateJobStatus(req.admin!.id, jobId, dto.status, dto.reason, req.ip);
  }

  @Get('contracts')
  @ApiOperation({ summary: '계약 목록 조회' })
  listContracts() {
    return this.adminService.listContracts();
  }

  @Get('contracts/:contractId')
  @ApiOperation({ summary: '관리자 계약서 상세 조회 (열람 사유 필수 입력 및 admin_logs 기록)' })
  inspectContract(
    @Param('contractId') contractId: string,
    @Query('reason') reason: string,
    @Req() req: AdminAuthenticatedRequest & Request,
  ) {
    return this.adminService.inspectContract(req.admin!.id, contractId, reason ?? '', req.ip);
  }

  @Get('violations')
  @ApiOperation({ summary: '신고 및 분쟁 케이스 통합 조회' })
  listViolations() {
    return this.adminService.listViolationsAndDisputes();
  }

  @Patch('violations/:violationId/resolve')
  @ApiOperation({ summary: '신고 소명 요청 / 최종 처리 및 선택적 계정 제재' })
  resolveViolation(
    @Param('violationId') violationId: string,
    @Req() req: AdminAuthenticatedRequest & Request,
    @Body() dto: ResolveViolationDto,
  ) {
    return this.adminService.resolveViolation(req.admin!.id, violationId, dto, req.ip);
  }

  @Get('reviews')
  @ApiOperation({ summary: '전체 후기 조회' })
  listReviews() {
    return this.adminService.listReviews();
  }

  @Patch('reviews/:reviewId/visibility')
  @ApiOperation({ summary: '부적절 후기 게시 제한 / 복원' })
  setReviewVisibility(
    @Param('reviewId') reviewId: string,
    @Req() req: AdminAuthenticatedRequest & Request,
    @Body() dto: UpdateReviewVisibilityDto,
  ) {
    return this.adminService.setReviewVisibility(
      req.admin!.id,
      reviewId,
      dto.isHidden,
      dto.reason,
      req.ip,
    );
  }

  @Get('settings')
  @ApiOperation({ summary: '운영정책 및 시스템 설정(최저임금, 계약서 템플릿 등) 조회' })
  listSettings() {
    return this.adminService.listSettings();
  }

  @Patch('settings/:key')
  @ApiOperation({ summary: '운영정책 및 시스템 설정 수정' })
  updateSetting(
    @Param('key') key: string,
    @Req() req: AdminAuthenticatedRequest & Request,
    @Body() dto: UpdateSettingDto,
  ) {
    return this.adminService.updateSetting(req.admin!.id, key, dto.value, dto.description, req.ip);
  }
}
