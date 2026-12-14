import { Injectable } from '@nestjs/common';
import { AdminRole, UserRole, UserStatus } from '@rpm/shared';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface UserEntity {
  id: string;
  phoneNumber: string;
  passwordHash: string | null;
  name: string;
  status: UserStatus;
  activeRole: UserRole;
  isVerified: boolean;
  socialProvider?: string | null;
  socialId?: string | null;
  roles: UserRole[];
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionEntity {
  id: string;
  userId: string;
  refreshTokenHash: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  expiresAt: Date;
  revokedAt?: Date | null;
}

export interface AdminUserEntity {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  role: AdminRole;
  isActive: boolean;
}

export interface CreateUserInput {
  phoneNumber: string;
  passwordHash: string | null;
  name: string;
  roles: UserRole[];
  activeRole: UserRole;
  socialProvider?: string;
  socialId?: string;
  consents: Array<{ consentType: string; version: string; agreed: boolean }>;
}

export interface AuthRepository {
  findUserByPhone(phoneNumber: string): Promise<UserEntity | null>;
  findUserBySocial(provider: string, socialId: string): Promise<UserEntity | null>;
  findUserById(userId: string): Promise<UserEntity | null>;
  createUser(input: CreateUserInput): Promise<UserEntity>;
  linkSocialAccount(userId: string, provider: string, socialId: string): Promise<UserEntity>;
  updateUser(
    userId: string,
    data: { name?: string; addRole?: UserRole; activeRole?: UserRole; status?: UserStatus },
  ): Promise<UserEntity>;
  createSession(input: {
    userId: string;
    refreshTokenHash: string;
    userAgent?: string;
    ipAddress?: string;
    expiresAt: Date;
  }): Promise<SessionEntity>;
  findActiveSessionById(sessionId: string): Promise<SessionEntity | null>;
  revokeSession(sessionId: string): Promise<void>;
  revokeAllUserSessions(userId: string): Promise<void>;
  findAdminByEmail(email: string): Promise<AdminUserEntity | null>;
  updateAdminLastLogin(adminId: string): Promise<void>;
}

export const AUTH_REPOSITORY = Symbol('AUTH_REPOSITORY');

@Injectable()
export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  private mapUser(record: {
    id: string;
    phoneNumber: string;
    passwordHash: string | null;
    name: string;
    status: string;
    activeRole: string;
    isVerified: boolean;
    socialProvider?: string | null;
    socialId?: string | null;
    roles: Array<{ role: string }>;
    createdAt: Date;
    updatedAt: Date;
  }): UserEntity {
    return {
      id: record.id,
      phoneNumber: record.phoneNumber,
      passwordHash: record.passwordHash,
      name: record.name,
      status: record.status as UserStatus,
      activeRole: record.activeRole as UserRole,
      isVerified: record.isVerified,
      socialProvider: record.socialProvider ?? null,
      socialId: record.socialId ?? null,
      roles: record.roles.map((r) => r.role as UserRole),
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  async findUserByPhone(phoneNumber: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { phoneNumber },
      include: { roles: true },
    });
    return user ? this.mapUser(user) : null;
  }

  async findUserBySocial(provider: string, socialId: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findFirst({
      where: { socialProvider: provider, socialId },
      include: { roles: true },
    });
    return user ? this.mapUser(user) : null;
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: true },
    });
    return user ? this.mapUser(user) : null;
  }

  async createUser(input: CreateUserInput): Promise<UserEntity> {
    const created = await this.prisma.user.create({
      data: {
        phoneNumber: input.phoneNumber,
        passwordHash: input.passwordHash,
        name: input.name,
        status: UserStatus.ACTIVE,
        activeRole: input.activeRole,
        isVerified: true,
        socialProvider: input.socialProvider,
        socialId: input.socialId,
        roles: {
          create: input.roles.map((role) => ({ role })),
        },
        consents: {
          create: input.consents,
        },
        ...(input.roles.includes(UserRole.WORKER) ? { workerProfile: { create: {} } } : {}),
        ...(input.roles.includes(UserRole.EMPLOYER) ? { employerProfile: { create: {} } } : {}),
      },
      include: { roles: true },
    });
    return this.mapUser(created);
  }

  async linkSocialAccount(userId: string, provider: string, socialId: string): Promise<UserEntity> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { socialProvider: provider, socialId },
      include: { roles: true },
    });
    return this.mapUser(updated);
  }

  async updateUser(
    userId: string,
    data: { name?: string; addRole?: UserRole; activeRole?: UserRole; status?: UserStatus },
  ): Promise<UserEntity> {
    if (data.addRole) {
      await this.prisma.userRole.upsert({
        where: { userId_role: { userId, role: data.addRole } },
        update: {},
        create: { userId, role: data.addRole },
      });
      if (data.addRole === UserRole.WORKER) {
        await this.prisma.workerProfile.upsert({
          where: { userId },
          update: {},
          create: { userId },
        });
      } else if (data.addRole === UserRole.EMPLOYER) {
        await this.prisma.employerProfile.upsert({
          where: { userId },
          update: {},
          create: { userId },
        });
      }
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.activeRole !== undefined ? { activeRole: data.activeRole } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
      },
      include: { roles: true },
    });
    return this.mapUser(updated);
  }

  async createSession(input: {
    userId: string;
    refreshTokenHash: string;
    userAgent?: string;
    ipAddress?: string;
    expiresAt: Date;
  }): Promise<SessionEntity> {
    return this.prisma.userSession.create({
      data: input,
    });
  }

  async findActiveSessionById(sessionId: string): Promise<SessionEntity | null> {
    return this.prisma.userSession.findFirst({
      where: {
        id: sessionId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
  }

  async revokeSession(sessionId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    await this.prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async findAdminByEmail(email: string): Promise<AdminUserEntity | null> {
    const admin = await this.prisma.adminUser.findUnique({ where: { email } });
    if (!admin) return null;
    return {
      id: admin.id,
      email: admin.email,
      passwordHash: admin.passwordHash,
      name: admin.name,
      role: admin.role as AdminRole,
      isActive: admin.isActive,
    };
  }

  async updateAdminLastLogin(adminId: string): Promise<void> {
    await this.prisma.adminUser.update({
      where: { id: adminId },
      data: { lastLoginAt: new Date() },
    });
  }
}

@Injectable()
export class InMemoryAuthRepository implements AuthRepository {
  private users = new Map<string, UserEntity>();
  private sessions = new Map<string, SessionEntity>();
  private admins = new Map<string, AdminUserEntity>();
  private consents: Array<{ userId: string; consentType: string; version: string; agreed: boolean }> = [];

  constructor() {
    this.seedDefaultAdmin();
  }

  private seedDefaultAdmin() {
    const email = process.env.SEED_ADMIN_EMAIL ?? 'admin@rpm.local';
    const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin1234!';
    const passwordHash = bcrypt.hashSync(password, 10);
    const id = 'admin-super-001';
    this.admins.set(email, {
      id,
      email,
      passwordHash,
      name: 'RPM 슈퍼관리자',
      role: AdminRole.SUPER_ADMIN,
      isActive: true,
    });
  }

  async findUserByPhone(phoneNumber: string): Promise<UserEntity | null> {
    for (const u of this.users.values()) {
      if (u.phoneNumber === phoneNumber) return { ...u, roles: [...u.roles] };
    }
    return null;
  }

  async findUserBySocial(provider: string, socialId: string): Promise<UserEntity | null> {
    for (const u of this.users.values()) {
      if (u.socialProvider === provider && u.socialId === socialId) {
        return { ...u, roles: [...u.roles] };
      }
    }
    return null;
  }

  async findUserById(userId: string): Promise<UserEntity | null> {
    const u = this.users.get(userId);
    return u ? { ...u, roles: [...u.roles] } : null;
  }

  async createUser(input: CreateUserInput): Promise<UserEntity> {
    const now = new Date();
    const user: UserEntity = {
      id: randomUUID(),
      phoneNumber: input.phoneNumber,
      passwordHash: input.passwordHash,
      name: input.name,
      status: UserStatus.ACTIVE,
      activeRole: input.activeRole,
      isVerified: true,
      socialProvider: input.socialProvider ?? null,
      socialId: input.socialId ?? null,
      roles: Array.from(new Set(input.roles)),
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(user.id, user);
    for (const c of input.consents) {
      this.consents.push({ userId: user.id, ...c });
    }
    return { ...user, roles: [...user.roles] };
  }

  async linkSocialAccount(userId: string, provider: string, socialId: string): Promise<UserEntity> {
    const user = this.users.get(userId);
    if (!user) throw new Error('User not found');
    user.socialProvider = provider;
    user.socialId = socialId;
    user.updatedAt = new Date();
    return { ...user, roles: [...user.roles] };
  }

  async updateUser(
    userId: string,
    data: { name?: string; addRole?: UserRole; activeRole?: UserRole; status?: UserStatus },
  ): Promise<UserEntity> {
    const user = this.users.get(userId);
    if (!user) throw new Error('User not found');
    if (data.name !== undefined) user.name = data.name;
    if (data.addRole && !user.roles.includes(data.addRole)) {
      user.roles.push(data.addRole);
    }
    if (data.activeRole !== undefined) user.activeRole = data.activeRole;
    if (data.status !== undefined) user.status = data.status;
    user.updatedAt = new Date();
    return { ...user, roles: [...user.roles] };
  }

  async createSession(input: {
    userId: string;
    refreshTokenHash: string;
    userAgent?: string;
    ipAddress?: string;
    expiresAt: Date;
  }): Promise<SessionEntity> {
    const session: SessionEntity = {
      id: randomUUID(),
      userId: input.userId,
      refreshTokenHash: input.refreshTokenHash,
      userAgent: input.userAgent ?? null,
      ipAddress: input.ipAddress ?? null,
      expiresAt: input.expiresAt,
      revokedAt: null,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async findActiveSessionById(sessionId: string): Promise<SessionEntity | null> {
    const session = this.sessions.get(sessionId);
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      return null;
    }
    return session;
  }

  async revokeSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (session && !session.revokedAt) {
      session.revokedAt = new Date();
    }
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    for (const session of this.sessions.values()) {
      if (session.userId === userId && !session.revokedAt) {
        session.revokedAt = new Date();
      }
    }
  }

  async findAdminByEmail(email: string): Promise<AdminUserEntity | null> {
    return this.admins.get(email) ?? null;
  }

  async updateAdminLastLogin(_adminId: string): Promise<void> {
    // no-op for in-memory
  }

  /** 테스트용 헬퍼 */
  reset() {
    this.users.clear();
    this.sessions.clear();
    this.consents = [];
    this.admins.clear();
    this.seedDefaultAdmin();
  }
}
