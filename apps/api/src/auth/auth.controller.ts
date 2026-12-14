import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import {
  CompleteSocialRegistrationDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  SocialLoginStubDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { AuthenticatedRequest, JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '휴대폰 본인인증 OTP 6자리 발송 (유효 3분, 재발송 30초 제한)' })
  sendOtp(@Body() dto: SendOtpDto) {
    return this.authService.sendOtp(dto);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '휴대폰 본인인증 OTP 검증 (5회 실패 시 잠금)' })
  verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Post('register')
  @ApiOperation({ summary: '회원가입 (본인인증 토큰 필수, 약관 동의 저장, 초기 역할 설정)' })
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.authService.register(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '휴대폰 번호/비밀번호 로그인' })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh Token 기반 Access/Refresh Token 재발급' })
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refresh(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '로그아웃 (현재 세션 폐기)' })
  logout(@Req() req: AuthenticatedRequest) {
    return this.authService.logout(req.user!.id, req.user!.sessionId);
  }

  @Post('social/complete-registration')
  @ApiOperation({ summary: '소셜 회원가입 완료 (휴대폰 본인인증 OTP 토큰 필수)' })
  completeSocialRegistration(@Body() dto: CompleteSocialRegistrationDto, @Req() req: Request) {
    return this.authService.completeSocialRegistration(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
  }

  @Post('social/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '간편 소셜 로그인 (기존 회원 즉시 로그인 / 신규 회원 휴대폰 인증 유도)' })
  socialLogin(
    @Param('provider') provider: string,
    @Body() dto: SocialLoginStubDto,
    @Req() req: Request,
  ) {
    return this.authService.socialLogin(provider, dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
  }
}
