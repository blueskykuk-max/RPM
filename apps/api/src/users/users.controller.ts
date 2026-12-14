import { Body, Controller, Get, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthService } from '../auth/auth.service';
import { UpdateMeDto } from '../auth/dto/auth.dto';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly authService: AuthService) {}

  @Get('me')
  @ApiOperation({ summary: '내 회원 정보 및 보유 역할·활성 모드 조회' })
  getMe(@Req() req: AuthenticatedRequest) {
    return this.authService.getMe(req.user!.id);
  }

  @Patch('me')
  @UseGuards(AccountStatusGuard)
  @ApiOperation({ summary: '내 회원 정보 수정, 역할 추가 및 활성 모드(WORKER <-> EMPLOYER) 전환' })
  updateMe(@Req() req: AuthenticatedRequest, @Body() dto: UpdateMeDto) {
    return this.authService.updateMe(req.user!.id, dto);
  }
}
