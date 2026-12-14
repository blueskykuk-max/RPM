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
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  CompleteSocialRegistrationDto,
  GoogleIdTokenDto,
  LoginDto,
  OAuthExchangeDto,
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

  @Get('oauth/providers')
  @ApiOperation({ summary: '실서비스 OAuth 제공자(카카오/네이버/Google) 설정 상태 및 콜백 URL 조회' })
  getOAuthProviders(@Req() req: Request) {
    const apiOrigin = this.extractApiOrigin(req);
    return this.authService.getOAuthProvidersStatus(apiOrigin);
  }

  @Get('oauth/:provider/authorize')
  @ApiOperation({ summary: '실서비스 OAuth 2.0 인가 페이지로 리다이렉트 (카카오/네이버/Google)' })
  async oauthAuthorize(
    @Param('provider') provider: string,
    @Query('frontendOrigin') frontendOrigin: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const apiOrigin = this.extractApiOrigin(req);
    const { authorizeUrl } = await this.authService.createOAuthAuthorizeRedirect(
      provider,
      frontendOrigin,
      apiOrigin,
    );
    return res.redirect(302, authorizeUrl);
  }

  @Get('oauth/:provider/callback')
  @ApiOperation({ summary: '실서비스 OAuth 2.0 콜백 수신 및 프론트엔드 일회성 코드 리다이렉트' })
  async oauthCallback(
    @Param('provider') provider: string,
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Query('error_description') errorDescription: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const apiOrigin = this.extractApiOrigin(req);
    const { redirectUrl } = await this.authService.handleOAuthCallback({
      provider,
      code,
      state,
      error,
      errorDescription,
      apiOrigin,
      meta: {
        userAgent: req.headers['user-agent'],
        ipAddress: req.ip,
      },
    });
    return res.redirect(302, redirectUrl);
  }

  @Post('oauth/exchange')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'OAuth 콜백 1회성 교환 코드로 로그인 세션 또는 휴대폰 인증 토큰 수신' })
  exchangeOAuthCode(@Body() dto: OAuthExchangeDto) {
    return this.authService.exchangeOAuthCode(dto.exchangeCode);
  }

  @Post('oauth/google/id-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Google Identity Services(원탭/계정 선택기) ID Token 로그인' })
  loginWithGoogleIdToken(@Body() dto: GoogleIdTokenDto, @Req() req: Request) {
    return this.authService.loginWithGoogleIdToken(dto.idToken, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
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
  @ApiOperation({ summary: '간편 소셜 로그인 (개발용 모달 / 기존 회원 즉시 로그인 / 신규 회원 휴대폰 인증 유도)' })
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

  private extractApiOrigin(req: Request): string {
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = Array.isArray(protoHeader)
      ? protoHeader[0]
      : (protoHeader || req.protocol || 'http').split(',')[0].trim();
    const host = req.headers['x-forwarded-host'] || req.get('host');
    if (host) {
      return `${proto}://${Array.isArray(host) ? host[0] : host}`;
    }
    return process.env.API_PUBLIC_URL || `http://localhost:${process.env.API_PORT || '4000'}`;
  }
}
