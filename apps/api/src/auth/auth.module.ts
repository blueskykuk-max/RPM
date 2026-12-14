import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { UsersController } from '../users/users.controller';
import { AdminAuthController } from './admin-auth.controller';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AccountStatusGuard } from './guards/account-status.guard';
import { AdminJwtAuthGuard } from './guards/admin-jwt-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { OAuthProviderService } from './providers/oauth.provider';
import {
  MockVerificationProvider,
  VERIFICATION_PROVIDER,
} from './providers/verification.provider';
import {
  AUTH_REPOSITORY,
  InMemoryAuthRepository,
  PrismaAuthRepository,
} from './repositories/auth.repository';

@Module({
  imports: [JwtModule.register({ global: true })],
  controllers: [AuthController, AdminAuthController, UsersController],
  providers: [
    AuthService,
    OAuthProviderService,
    JwtAuthGuard,
    AccountStatusGuard,
    AdminJwtAuthGuard,
    {
      provide: VERIFICATION_PROVIDER,
      useClass: MockVerificationProvider,
    },
    {
      provide: AUTH_REPOSITORY,
      useFactory: (prisma: PrismaService) => {
        if (process.env.USE_IN_MEMORY_STORE === 'true') {
          return new InMemoryAuthRepository();
        }
        return new PrismaAuthRepository(prisma);
      },
      inject: [PrismaService],
    },
  ],
  exports: [AuthService, JwtAuthGuard, AccountStatusGuard, AdminJwtAuthGuard, AUTH_REPOSITORY],
})
export class AuthModule {}
