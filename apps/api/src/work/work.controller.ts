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
import { ConfirmWorkDto, CreateWorkRecordDto } from './dto/work.dto';
import { WorkService } from './work.service';

@ApiTags('Work Records')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('work-records')
export class WorkController {
  constructor(private readonly workService: WorkService) {}

  @Post()
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '계약 체결 건 근무 일정 생성(멱등)' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateWorkRecordDto) {
    return this.workService.createWorkRecord(req.user!.id, dto);
  }

  @Get('me')
  @ApiOperation({ summary: '내 근무 일정 목록 조회' })
  listMine(@Req() req: AuthenticatedRequest, @Query('status') status?: string) {
    return this.workService.listMyWorkRecords(req.user!.id, status);
  }

  @Post(':workId/confirm')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '양측 교차 근무 완료 확인 (일치 시 COMPLETED, 불일치 시 DISPUTE_REVIEW)' })
  confirm(
    @Param('workId') workId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: ConfirmWorkDto,
  ) {
    return this.workService.confirmWork(workId, req.user!.id, dto);
  }
}
