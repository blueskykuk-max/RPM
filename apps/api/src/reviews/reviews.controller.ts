import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  CreateDisputeDto,
  CreateReviewDto,
  CreateViolationDto,
  SubmitAppealDto,
  SubmitExplanationDto,
} from './dto/reviews.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews, Violations & Disputes')
@Controller()
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post('reviews')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '실제 계약 이력 기반 6개 항목 상호 평가 작성' })
  createReview(@Req() req: AuthenticatedRequest, @Body() dto: CreateReviewDto) {
    return this.reviewsService.createReview(req.user!.id, dto);
  }

  @Get('users/:userId/reviews')
  @ApiOperation({ summary: '특정 사용자의 공개 후기 및 평균 평점 조회' })
  getUserReviews(@Param('userId') userId: string) {
    return this.reviewsService.getUserReviews(userId);
  }

  @Post('violations')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '계약불이행 신고 접수 (자동 제재 금지, 관리자 검토 대기)' })
  createViolation(@Req() req: AuthenticatedRequest, @Body() dto: CreateViolationDto) {
    return this.reviewsService.createViolation(req.user!.id, dto);
  }

  @Post('reports')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '신고 접수 (violations 별칭 엔드포인트)' })
  createReport(@Req() req: AuthenticatedRequest, @Body() dto: CreateViolationDto) {
    return this.reviewsService.createViolation(req.user!.id, dto);
  }

  @Get('violations/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내 신고 및 피신고 이력 조회' })
  listMyViolations(@Req() req: AuthenticatedRequest) {
    return this.reviewsService.listMyViolations(req.user!.id);
  }

  @Post('violations/:violationId/explain')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '피신고자 소명 제출' })
  submitExplanation(
    @Param('violationId') violationId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: SubmitExplanationDto,
  ) {
    return this.reviewsService.submitExplanation(violationId, req.user!.id, dto);
  }

  @Post('violations/:violationId/appeal')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '계약불이행 처리 결과 이의제기 제출' })
  submitAppeal(
    @Param('violationId') violationId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: SubmitAppealDto,
  ) {
    return this.reviewsService.submitAppeal(violationId, req.user!.id, dto);
  }

  @Post('disputes')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '분쟁 케이스 접수' })
  createDispute(@Body() dto: CreateDisputeDto) {
    return this.reviewsService.createDispute(dto);
  }
}
