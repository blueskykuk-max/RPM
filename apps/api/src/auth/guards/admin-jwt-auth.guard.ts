import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

export interface AdminAuthenticatedRequest {
  headers: Record<string, string | undefined>;
  admin?: {
    id: string;
    email: string;
    name: string;
    role: string;
  };
}

@Injectable()
export class AdminJwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AdminAuthenticatedRequest>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'ADMIN_UNAUTHORIZED',
        message: '관리자 인증 토큰이 필요합니다.',
      });
    }

    const token = authHeader.slice(7);
    try {
      const payload = await this.jwtService.verifyAsync(token, {
        secret: process.env.JWT_ADMIN_SECRET ?? 'change-me-in-production-admin-secret-key',
      });
      if (payload.type !== 'admin_access') {
        throw new Error('Invalid admin token type');
      }
      req.admin = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
        role: payload.role,
      };
      return true;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_ADMIN_TOKEN',
        message: '유효하지 않거나 만료된 관리자 토큰입니다.',
      });
    }
  }
}
