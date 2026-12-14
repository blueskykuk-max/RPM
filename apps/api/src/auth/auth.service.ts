import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus } from '@rpm/shared';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import {
  AdminLoginDto,
  CompleteSocialRegistrationDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  SocialLoginStubDto,
  UpdateMeDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import {
  OAuthProviderName,
  OAuthProviderService,
  OAuthUserProfile,
} from './providers/oauth.provider';
import {
  VERIFICATION_PROVIDER,
  VerificationProvider,
} from './providers/verification.provider';
import {
  AUTH_REPOSITORY,
  AuthRepository,
  UserEntity,
} from './repositories/auth.repository';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
    private readonly oauthProvider: OAuthProviderService,
    @Inject(VERIFICATION_PROVIDER) private readonly verificationProvider: VerificationProvider,
    @Inject(AUTH_REPOSITORY) private readonly authRepo: AuthRepository,
  ) {}

  private get accessSecret() {
    return process.env.JWT_ACCESS_SECRET ?? 'change-me-in-production-access-secret-key';
  }

  private get refreshSecret() {
    return process.env.JWT_REFRESH_SECRET ?? 'change-me-in-production-refresh-secret-key';
  }

  private get adminSecret() {
    return process.env.JWT_ADMIN_SECRET ?? 'change-me-in-production-admin-secret-key';
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private sanitizeUser(user: UserEntity) {
    return {
      id: user.id,
      phoneNumber: user.phoneNumber,
      name: user.name,
      status: user.status,
      activeRole: user.activeRole,
      roles: user.roles,
      isVerified: user.isVerified,
      createdAt: user.createdAt,
    };
  }

  private async issueTokens(user: UserEntity, meta?: { userAgent?: string; ipAddress?: string }) {
    const refreshExpiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    const provisionalHash = this.hashToken(`${user.id}:${Date.now()}:${Math.random()}`);

    const session = await this.authRepo.createSession({
      userId: user.id,
      refreshTokenHash: provisionalHash,
      userAgent: meta?.userAgent,
      ipAddress: meta?.ipAddress,
      expiresAt: refreshExpiresAt,
    });

    const accessToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        sid: session.id,
        activeRole: user.activeRole,
        roles: user.roles,
        type: 'access',
      },
      {
        secret: this.accessSecret,
        expiresIn: '15m',
      },
    );

    const refreshToken = await this.jwtService.signAsync(
      {
        sub: user.id,
        sid: session.id,
        type: 'refresh',
      },
      {
        secret: this.refreshSecret,
        expiresIn: '14d',
      },
    );

    return {
      accessToken,
      refreshToken,
      sessionId: session.id,
    };
  }

  async sendOtp(dto: SendOtpDto) {
    return this.verificationProvider.sendOtp(dto.phoneNumber);
  }

  async verifyOtp(dto: VerifyOtpDto) {
    return this.verificationProvider.verifyOtp(dto.phoneNumber, dto.code);
  }

  async register(dto: RegisterDto, meta?: { userAgent?: string; ipAddress?: string }) {
    if (!dto.consents.termsOfService || !dto.consents.privacyPolicy || !dto.consents.locationService) {
      throw new BadRequestException({
        code: 'CONSENT_REQUIRED',
        message: '필수 약관(이용약관, 개인정보 처리방침, 위치정보 이용)에 모두 동의해야 합니다.',
      });
    }

    const existing = await this.authRepo.findUserByPhone(dto.phoneNumber);
    if (existing && existing.status !== UserStatus.WITHDRAWN) {
      throw new ConflictException({
        code: 'DUPLICATE_PHONE_NUMBER',
        message: '이미 가입된 휴대폰 번호입니다.',
      });
    }

    const validToken = await this.verificationProvider.consumeVerificationToken(
      dto.phoneNumber,
      dto.verificationToken,
    );
    if (!validToken) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: '본인인증이 완료되지 않았거나 인증 토큰이 만료되었습니다.',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const uniqueRoles = Array.from(new Set(dto.roles));
    const activeRole = uniqueRoles[0] ?? UserRole.WORKER;

    const user = await this.authRepo.createUser({
      phoneNumber: dto.phoneNumber,
      passwordHash,
      name: dto.name,
      roles: uniqueRoles,
      activeRole,
      consents: [
        { consentType: 'TERMS', version: '1.0', agreed: dto.consents.termsOfService },
        { consentType: 'PRIVACY', version: '1.0', agreed: dto.consents.privacyPolicy },
        { consentType: 'LOCATION', version: '1.0', agreed: dto.consents.locationService },
        { consentType: 'MARKETING', version: '1.0', agreed: Boolean(dto.consents.marketing) },
      ],
    });

    const tokens = await this.issueTokens(user, meta);

    return {
      user: this.sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async login(dto: LoginDto, meta?: { userAgent?: string; ipAddress?: string }) {
    const user = await this.authRepo.findUserByPhone(dto.phoneNumber);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: '휴대폰 번호 또는 비밀번호가 올바르지 않습니다.',
      });
    }

    const matched = await bcrypt.compare(dto.password, user.passwordHash);
    if (!matched) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: '휴대폰 번호 또는 비밀번호가 올바르지 않습니다.',
      });
    }

    if (user.status === UserStatus.WITHDRAWN) {
      throw new ForbiddenException({
        code: 'ACCOUNT_WITHDRAWN',
        message: '탈퇴 완료된 계정입니다.',
      });
    }

    const tokens = await this.issueTokens(user, meta);

    return {
      user: this.sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async refresh(dto: RefreshTokenDto, meta?: { userAgent?: string; ipAddress?: string }) {
    let payload: { sub: string; sid: string; type: string };
    try {
      payload = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: this.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: '유효하지 않거나 만료된 Refresh Token입니다.',
      });
    }

    if (payload.type !== 'refresh' || !payload.sid) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: '올바른 Refresh Token이 아닙니다.',
      });
    }

    const session = await this.authRepo.findActiveSessionById(payload.sid);
    if (!session) {
      throw new UnauthorizedException({
        code: 'SESSION_REVOKED',
        message: '만료되었거나 로그아웃된 세션입니다.',
      });
    }

    const user = await this.authRepo.findUserById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: '사용자를 찾을 수 없습니다.',
      });
    }

    await this.authRepo.revokeSession(session.id);
    const tokens = await this.issueTokens(user, meta);

    return {
      user: this.sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async logout(userId: string, sessionId?: string) {
    if (sessionId) {
      await this.authRepo.revokeSession(sessionId);
    } else {
      await this.authRepo.revokeAllUserSessions(userId);
    }
    return { loggedOut: true };
  }

  async getMe(userId: string) {
    const user = await this.authRepo.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: '사용자를 찾을 수 없습니다.',
      });
    }
    return this.sanitizeUser(user);
  }

  async updateMe(userId: string, dto: UpdateMeDto) {
    const user = await this.authRepo.findUserById(userId);
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: '사용자를 찾을 수 없습니다.',
      });
    }

    const nextRoles = new Set(user.roles);
    if (dto.addRole) {
      nextRoles.add(dto.addRole);
    }

    // 활성 모드 전환 시 보유하지 않은 역할이라면 자동으로 추가 허용 (PRD 3.2: 마이페이지에서 역할 추가/전환)
    if (dto.activeRole && !nextRoles.has(dto.activeRole)) {
      nextRoles.add(dto.activeRole);
    }

    const roleToAdd = dto.addRole ?? (dto.activeRole && !user.roles.includes(dto.activeRole) ? dto.activeRole : undefined);

    const updated = await this.authRepo.updateUser(userId, {
      name: dto.name,
      addRole: roleToAdd,
      activeRole: dto.activeRole,
    });

    return this.sanitizeUser(updated);
  }

  async adminLogin(dto: AdminLoginDto) {
    const admin = await this.authRepo.findAdminByEmail(dto.email);
    if (!admin || !admin.isActive) {
      throw new UnauthorizedException({
        code: 'ADMIN_INVALID_CREDENTIALS',
        message: '관리자 이메일 또는 비밀번호가 올바르지 않습니다.',
      });
    }

    const matched = await bcrypt.compare(dto.password, admin.passwordHash);
    if (!matched) {
      throw new UnauthorizedException({
        code: 'ADMIN_INVALID_CREDENTIALS',
        message: '관리자 이메일 또는 비밀번호가 올바르지 않습니다.',
      });
    }

    await this.authRepo.updateAdminLastLogin(admin.id);

    const accessToken = await this.jwtService.signAsync(
      {
        sub: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        type: 'admin_access',
      },
      {
        secret: this.adminSecret,
        expiresIn: '8h',
      },
    );

    return {
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
      accessToken,
    };
  }

  getOAuthProvidersStatus(apiOrigin?: string) {
    return this.oauthProvider.getProvidersStatus(apiOrigin);
  }

  private resolveSafeFrontendOrigin(candidate?: string): string {
    const defaultOrigin = (process.env.WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');
    if (!candidate) {
      return defaultOrigin;
    }

    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return defaultOrigin;
      }
      const allowedHosts = new Set<string>([
        'localhost',
        '127.0.0.1',
        'rpm-web-blueskykuk-6771.vercel.app',
      ]);
      try {
        allowedHosts.add(new URL(defaultOrigin).hostname);
      } catch {
        // ignore invalid default WEB_URL
      }
      const isPrivateLan =
        /^192\.168\.\d{1,3}\.\d{1,3}$/.test(parsed.hostname) ||
        /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(parsed.hostname) ||
        /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(parsed.hostname);

      if (allowedHosts.has(parsed.hostname) || isPrivateLan) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // ignore invalid URL
    }

    return defaultOrigin;
  }

  async createOAuthAuthorizeRedirect(
    provider: string,
    frontendOrigin?: string,
    apiOrigin?: string,
  ): Promise<{ authorizeUrl: string; state: string }> {
    if (!this.oauthProvider.isSupportedProvider(provider)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_SOCIAL_PROVIDER',
        message: `지원하지 않는 소셜 로그인 제공자입니다: ${provider}`,
      });
    }

    const state = randomBytes(24).toString('hex');
    const safeOrigin = this.resolveSafeFrontendOrigin(frontendOrigin);
    await this.redis.set(
      `oauth:state:${state}`,
      JSON.stringify({ provider, frontendOrigin: safeOrigin }),
      600,
    );

    const authorizeUrl = this.oauthProvider.buildAuthorizeUrl(provider, state, apiOrigin);
    return { authorizeUrl, state };
  }

  async handleOAuthCallback(params: {
    provider: string;
    code?: string;
    state?: string;
    error?: string;
    errorDescription?: string;
    apiOrigin?: string;
    meta?: { userAgent?: string; ipAddress?: string };
  }): Promise<{ redirectUrl: string }> {
    const fallbackOrigin = this.resolveSafeFrontendOrigin();

    if (!this.oauthProvider.isSupportedProvider(params.provider)) {
      return {
        redirectUrl: `${fallbackOrigin}/auth/oauth/callback?error=${encodeURIComponent('지원하지 않는 소셜 제공자입니다.')}`,
      };
    }

    let frontendOrigin = fallbackOrigin;
    if (params.state) {
      const rawState = await this.redis.get(`oauth:state:${params.state}`);
      if (rawState) {
        try {
          const parsed = JSON.parse(rawState) as {
            provider: OAuthProviderName;
            frontendOrigin: string;
          };
          frontendOrigin = this.resolveSafeFrontendOrigin(parsed.frontendOrigin);
          if (parsed.provider !== params.provider) {
            return {
              redirectUrl: `${frontendOrigin}/auth/oauth/callback?error=${encodeURIComponent('OAuth state 검증에 실패했습니다.')}`,
            };
          }
        } catch {
          // fallback
        }
        await this.redis.del(`oauth:state:${params.state}`);
      } else {
        return {
          redirectUrl: `${frontendOrigin}/auth/oauth/callback?error=${encodeURIComponent('OAuth 인증 세션(state)이 만료되었거나 유효하지 않습니다.')}`,
        };
      }
    } else {
      return {
        redirectUrl: `${frontendOrigin}/auth/oauth/callback?error=${encodeURIComponent('필수 OAuth state 값이 누락되었습니다.')}`,
      };
    }

    if (params.error || !params.code) {
      const msg = params.errorDescription || params.error || '소셜 로그인이 취소되었습니다.';
      return {
        redirectUrl: `${frontendOrigin}/auth/oauth/callback?error=${encodeURIComponent(msg)}`,
      };
    }

    try {
      const profile = await this.oauthProvider.exchangeCodeForProfile(
        params.provider,
        params.code,
        params.state,
        params.apiOrigin,
      );

      const loginPayload = await this.resolveSocialProfileLogin(profile, params.meta);
      const exchangeCode = randomBytes(24).toString('hex');
      await this.redis.set(
        `oauth:exchange:${exchangeCode}`,
        JSON.stringify(loginPayload),
        60,
      );

      return {
        redirectUrl: `${frontendOrigin}/auth/oauth/callback?exchangeCode=${encodeURIComponent(exchangeCode)}`,
      };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : '소셜 계정 인증 처리 중 오류가 발생했습니다.';
      return {
        redirectUrl: `${frontendOrigin}/auth/oauth/callback?error=${encodeURIComponent(msg)}`,
      };
    }
  }

  async exchangeOAuthCode(exchangeCode: string) {
    const raw = await this.redis.get(`oauth:exchange:${exchangeCode}`);
    if (!raw) {
      throw new BadRequestException({
        code: 'INVALID_OAUTH_EXCHANGE_CODE',
        message: 'OAuth 인증 코드가 만료되었거나 이미 사용되었습니다. 다시 로그인해 주세요.',
      });
    }
    await this.redis.del(`oauth:exchange:${exchangeCode}`);
    return JSON.parse(raw);
  }

  async loginWithGoogleIdToken(
    idToken: string,
    meta?: { userAgent?: string; ipAddress?: string },
  ) {
    const profile = await this.oauthProvider.verifyGoogleIdToken(idToken);
    return this.resolveSocialProfileLogin(profile, meta);
  }

  private async resolveSocialProfileLogin(
    profile: OAuthUserProfile,
    meta?: { userAgent?: string; ipAddress?: string },
  ) {
    const existing = await this.authRepo.findUserBySocial(profile.provider, profile.socialId);
    if (existing && existing.status !== UserStatus.WITHDRAWN) {
      const tokens = await this.issueTokens(existing, meta);
      return {
        status: 'LOGGED_IN',
        provider: profile.provider,
        requiresPhoneVerification: false,
        user: this.sanitizeUser(existing),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
      };
    }

    // 신규 소셜 회원: PRD 3.1에 따라 반드시 휴대폰 본인인증 완료 후 가입 허용
    const socialSignupToken = randomBytes(24).toString('hex');
    await this.redis.set(
      `social:signup:${socialSignupToken}`,
      JSON.stringify({
        provider: profile.provider,
        socialId: profile.socialId,
        name: profile.name,
        email: profile.email,
      }),
      600,
    );

    return {
      status: 'NEEDS_PHONE_VERIFICATION',
      provider: profile.provider,
      requiresPhoneVerification: true,
      socialSignupToken,
      profile: {
        name: profile.name,
        email: profile.email,
      },
      message: '소셜 계정 인증이 완료되었습니다. 거래 기능 이용을 위해 휴대폰 본인인증을 완료해 주세요.',
    };
  }

  async socialLogin(
    provider: string,
    dto: SocialLoginStubDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ) {
    if (!this.oauthProvider.isSupportedProvider(provider)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_SOCIAL_PROVIDER',
        message: `지원하지 않는 소셜 로그인 제공자입니다: ${provider}`,
      });
    }

    const socialId =
      dto.mockProfile?.socialId ??
      `${provider}_${this.hashToken(dto.authorizationCode).slice(0, 12)}`;
    const profileName =
      dto.mockProfile?.name ??
      (provider === 'kakao' ? '카카오회원' : provider === 'naver' ? '네이버회원' : '구글회원');
    const profileEmail = dto.mockProfile?.email ?? `${socialId}@${provider}.local`;

    return this.resolveSocialProfileLogin(
      {
        provider,
        socialId,
        name: profileName,
        email: profileEmail,
      },
      meta,
    );
  }

  async completeSocialRegistration(
    dto: CompleteSocialRegistrationDto,
    meta?: { userAgent?: string; ipAddress?: string },
  ) {
    if (!dto.consents.termsOfService || !dto.consents.privacyPolicy || !dto.consents.locationService) {
      throw new BadRequestException({
        code: 'CONSENT_REQUIRED',
        message: '필수 약관(이용약관, 개인정보 처리방침, 위치정보 이용)에 모두 동의해야 합니다.',
      });
    }

    const rawPending = await this.redis.get(`social:signup:${dto.socialSignupToken}`);
    if (!rawPending) {
      throw new BadRequestException({
        code: 'INVALID_SOCIAL_SIGNUP_TOKEN',
        message: '소셜 가입 세션이 만료되었습니다. 소셜 로그인을 다시 시도해 주세요.',
      });
    }

    const validPhoneToken = await this.verificationProvider.consumeVerificationToken(
      dto.phoneNumber,
      dto.verificationToken,
    );
    if (!validPhoneToken) {
      throw new BadRequestException({
        code: 'INVALID_VERIFICATION_TOKEN',
        message: '휴대폰 본인인증이 완료되지 않았거나 인증 토큰이 만료되었습니다.',
      });
    }

    const pending = JSON.parse(rawPending) as {
      provider: string;
      socialId: string;
      name: string;
      email: string;
    };

    await this.redis.del(`social:signup:${dto.socialSignupToken}`);

    // 동일 휴대폰 번호로 이미 가입된 계정이 있는 경우 중복 계정 생성 방지 -> 기존 계정에 소셜 연동
    const existingByPhone = await this.authRepo.findUserByPhone(dto.phoneNumber);
    let user: UserEntity;

    if (existingByPhone && existingByPhone.status !== UserStatus.WITHDRAWN) {
      user = await this.authRepo.linkSocialAccount(
        existingByPhone.id,
        pending.provider,
        pending.socialId,
      );
    } else {
      const uniqueRoles = Array.from(new Set(dto.roles));
      const activeRole = uniqueRoles[0] ?? UserRole.WORKER;

      user = await this.authRepo.createUser({
        phoneNumber: dto.phoneNumber,
        passwordHash: null,
        name: dto.name,
        roles: uniqueRoles,
        activeRole,
        socialProvider: pending.provider,
        socialId: pending.socialId,
        consents: [
          { consentType: 'TERMS', version: '1.0', agreed: dto.consents.termsOfService },
          { consentType: 'PRIVACY', version: '1.0', agreed: dto.consents.privacyPolicy },
          { consentType: 'LOCATION', version: '1.0', agreed: dto.consents.locationService },
          { consentType: 'MARKETING', version: '1.0', agreed: Boolean(dto.consents.marketing) },
        ],
      });
    }

    const tokens = await this.issueTokens(user, meta);
    return {
      linkedExistingAccount: Boolean(existingByPhone && existingByPhone.status !== UserStatus.WITHDRAWN),
      user: this.sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }
}
