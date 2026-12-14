import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AUTH_REPOSITORY, AuthRepository } from '../repositories/auth.repository';

export interface AuthenticatedRequest {
  headers: Record<string, string | undefined>;
  user?: {
    id: string;
    phoneNumber: string;
    name: string;
    status: string;
    activeRole: string;
    roles: string[];
    sessionId?: string;
  };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(AUTH_REPOSITORY) private readonly authRepo: AuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: '인증 토큰이 필요합니다.',
      });
    }

    const token = authHeader.slice(7);
    let payload: { sub: string; sid?: string; type?: string };
    try {
      payload = await this.jwtService.verifyAsync(token, {
        secret: process.env.JWT_ACCESS_SECRET ?? 'change-me-in-production-access-secret-key',
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ACCESS_TOKEN',
        message: '유효하지 않거나 만료된 인증 토큰입니다.',
      });
    }

    if (payload.type !== 'access') {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN_TYPE',
        message: '올바른 Access Token이 아닙니다.',
      });
    }

    const user = await this.authRepo.findUserById(payload.sub);
    if (!user) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: '사용자를 찾을 수 없습니다.',
      });
    }

    req.user = {
      id: user.id,
      phoneNumber: user.phoneNumber,
      name: user.name,
      status: user.status,
      activeRole: user.activeRole,
      roles: user.roles,
      sessionId: payload.sid,
    };
    return true;
  }
}
