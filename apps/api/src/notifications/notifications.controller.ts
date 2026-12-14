import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { NotificationsService } from './notifications.service';

class MarkReadDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  notificationIds?: string[];
}

class UpdateNotificationSettingsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  jobMatchEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  chatEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  contractEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  marketingEnabled?: boolean;
}

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get('notifications')
  @ApiOperation({ summary: '내 인앱 알림 목록 및 안 읽은 개수 조회' })
  listMine(@Req() req: AuthenticatedRequest) {
    return this.notificationsService.listMyNotifications(req.user!.id);
  }

  @Post('notifications/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '알림 읽음 처리 (ID 미지정 시 전체 읽음)' })
  markRead(@Req() req: AuthenticatedRequest, @Body() dto: MarkReadDto) {
    return this.notificationsService.markRead(req.user!.id, dto.notificationIds);
  }

  @Get('notification-settings')
  @ApiOperation({ summary: '알림 수신 설정 조회' })
  getSettings(@Req() req: AuthenticatedRequest) {
    return this.notificationsService.getSettings(req.user!.id);
  }

  @Patch('notification-settings')
  @ApiOperation({ summary: '알림 수신 설정 변경' })
  updateSettings(@Req() req: AuthenticatedRequest, @Body() dto: UpdateNotificationSettingsDto) {
    return this.notificationsService.updateSettings(req.user!.id, dto);
  }
}
