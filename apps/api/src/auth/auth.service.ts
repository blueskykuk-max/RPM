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
import { createHash } from 'node:crypto';
import {
  AdminLoginDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  SendOtpDto,
  UpdateMeDto,
  VerifyOtpDto,
} from './dto/auth.dto';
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

  async socialLoginStub(provider: string) {
    const supported = ['kakao', 'naver', 'google'];
    if (!supported.includes(provider)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_SOCIAL_PROVIDER',
        message: `지원하지 않는 소셜 로그인 제공자입니다: ${provider}`,
      });
    }
    return {
      provider,
      requiresPhoneVerification: true,
      message: '소셜 로그인 연동 뼈대입니다. PRD 3.1에 따라 거래 기능 이용 전 휴대폰 본인인증이 필요합니다.',
    };
  }
}
