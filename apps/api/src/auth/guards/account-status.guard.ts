import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { UserStatus } from '@rpm/shared';
import type { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * PRD 3.3 & TASK-003:
 * 계정 상태(ACTIVE, DORMANT, SUSPENDED, WITHDRAW_REQUESTED, WITHDRAWN) 검증 Guard.
 * SUSPENDED 등 비정상 상태 회원은 신규 구인 등록, 구직 신청, 계약 체결 등 거래 기능 차단.
 */
@Injectable()
export class AccountStatusGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) {
      return false;
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_SUSPENDED',
        message: '이용이 정지된 계정입니다. 구인·구직 및 계약 거래 기능을 이용할 수 없습니다.',
      });
    }

    if (user.status === UserStatus.WITHDRAWN || user.status === UserStatus.WITHDRAW_REQUESTED) {
      throw new ForbiddenException({
        code: 'ACCOUNT_WITHDRAWN',
        message: '탈퇴 신청 또는 탈퇴 처리된 계정입니다.',
      });
    }

    if (user.status === UserStatus.DORMANT) {
      throw new ForbiddenException({
        code: 'ACCOUNT_DORMANT',
        message: '휴면 계정입니다. 휴면 해제 후 이용해 주세요.',
      });
    }

    return true;
  }
}
