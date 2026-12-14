import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateEmployerProfileDto, UpdateWorkerProfileDto } from './dto/profiles.dto';
import { ProfilesService } from './profiles.service';

@ApiTags('Profiles & Categories')
@Controller()
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get('categories')
  @ApiOperation({ summary: '활성 업무 카테고리 목록 조회' })
  listCategories() {
    return this.profilesService.listCategories();
  }

  @Get('workers/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내 구직자 프로필, 활동 반경 및 기준 위치 조회' })
  getWorkerMe(@Req() req: AuthenticatedRequest) {
    return this.profilesService.getWorkerProfile(req.user!.id);
  }

  @Patch('workers/me')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내 구직자 프로필, 활동 반경(1~30km+), 희망 카테고리·가능 시간 수정' })
  updateWorkerMe(@Req() req: AuthenticatedRequest, @Body() dto: UpdateWorkerProfileDto) {
    return this.profilesService.updateWorkerProfile(req.user!.id, dto);
  }

  @Get('employers/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내 구인자 프로필 및 신뢰도 지표 조회' })
  getEmployerMe(@Req() req: AuthenticatedRequest) {
    return this.profilesService.getEmployerProfile(req.user!.id);
  }

  @Patch('employers/me')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내 구인자 유형(개인/개인사업자/법인) 및 사업자 프로필 수정' })
  updateEmployerMe(@Req() req: AuthenticatedRequest, @Body() dto: UpdateEmployerProfileDto) {
    return this.profilesService.updateEmployerProfile(req.user!.id, dto);
  }
}
