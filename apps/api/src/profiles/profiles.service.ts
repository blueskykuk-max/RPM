import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateEmployerProfileDto, UpdateWorkerProfileDto } from './dto/profiles.dto';

@Injectable()
export class ProfilesService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories() {
    return this.prisma.jobCategory.findMany({
      where: { isActive: true, level: 1, parentId: null },
      include: {
        children: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async getWorkerProfile(userId: string) {
    let profile = await this.prisma.workerProfile.findUnique({
      where: { userId },
      include: {
        categories: { include: { category: true } },
        availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
        locations: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }] },
        certifications: true,
        user: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            isVerified: true,
            status: true,
            activeRole: true,
          },
        },
      },
    });

    if (!profile) {
      await this.prisma.workerProfile.create({ data: { userId } });
      profile = await this.prisma.workerProfile.findUniqueOrThrow({
        where: { userId },
        include: {
          categories: { include: { category: true } },
          availabilities: { orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] },
          locations: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }] },
          certifications: true,
          user: {
            select: {
              id: true,
              name: true,
              phoneNumber: true,
              isVerified: true,
              status: true,
              activeRole: true,
            },
          },
        },
      });
    }

    return profile;
  }

  async updateWorkerProfile(userId: string, dto: UpdateWorkerProfileDto) {
    const profile = await this.prisma.workerProfile.upsert({
      where: { userId },
      update: {
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.ageGroup !== undefined ? { ageGroup: dto.ageGroup } : {}),
        ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
        ...(dto.regionName !== undefined ? { regionName: dto.regionName } : {}),
        ...(dto.desiredWageType !== undefined ? { desiredWageType: dto.desiredWageType } : {}),
        ...(dto.desiredWage !== undefined ? { desiredWage: dto.desiredWage } : {}),
        ...(dto.radiusKm !== undefined ? { radiusKm: dto.radiusKm } : {}),
        ...(dto.beginnerOk !== undefined ? { beginnerOk: dto.beginnerOk } : {}),
        ...(dto.careerSummary !== undefined ? { careerSummary: dto.careerSummary } : {}),
        ...(dto.skills !== undefined ? { skills: dto.skills } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      create: {
        userId,
        bio: dto.bio,
        ageGroup: dto.ageGroup,
        gender: dto.gender,
        regionName: dto.regionName,
        desiredWageType: dto.desiredWageType,
        desiredWage: dto.desiredWage,
        radiusKm: dto.radiusKm ?? 5,
        beginnerOk: dto.beginnerOk ?? true,
        careerSummary: dto.careerSummary,
        skills: dto.skills,
        status: dto.status ?? 'ACTIVE',
      },
    });

    if (dto.categoryIds !== undefined) {
      await this.prisma.workerCategory.deleteMany({ where: { workerProfileId: profile.id } });
      if (dto.categoryIds.length > 0) {
        await this.prisma.workerCategory.createMany({
          data: Array.from(new Set(dto.categoryIds)).map((categoryId) => ({
            workerProfileId: profile.id,
            categoryId,
          })),
          skipDuplicates: true,
        });
      }
    }

    if (dto.availabilities !== undefined) {
      await this.prisma.workerAvailability.deleteMany({ where: { workerProfileId: profile.id } });
      if (dto.availabilities.length > 0) {
        await this.prisma.workerAvailability.createMany({
          data: dto.availabilities.map((a) => ({
            workerProfileId: profile.id,
            dayOfWeek: a.dayOfWeek,
            startTime: a.startTime,
            endTime: a.endTime,
          })),
        });
      }
    }

    if (dto.certifications !== undefined) {
      await this.prisma.workerCertification.deleteMany({ where: { workerProfileId: profile.id } });
      if (dto.certifications.length > 0) {
        await this.prisma.workerCertification.createMany({
          data: dto.certifications.map((c) => ({
            workerProfileId: profile.id,
            name: c.name,
            issuer: c.issuer,
          })),
        });
      }
    }

    if (dto.primaryLocation) {
      const existingPrimary = await this.prisma.workerLocation.findFirst({
        where: { workerProfileId: profile.id, isPrimary: true },
      });

      const loc = existingPrimary
        ? await this.prisma.workerLocation.update({
            where: { id: existingPrimary.id },
            data: {
              label: dto.primaryLocation.label ?? existingPrimary.label ?? '거주지',
              address: dto.primaryLocation.address,
              latitude: dto.primaryLocation.latitude,
              longitude: dto.primaryLocation.longitude,
            },
          })
        : await this.prisma.workerLocation.create({
            data: {
              workerProfileId: profile.id,
              label: dto.primaryLocation.label ?? '거주지',
              address: dto.primaryLocation.address,
              latitude: dto.primaryLocation.latitude,
              longitude: dto.primaryLocation.longitude,
              isPrimary: true,
            },
          });

      await this.prisma.$executeRaw`
        UPDATE "worker_locations"
        SET "location" = ST_SetSRID(ST_MakePoint(${dto.primaryLocation.longitude}, ${dto.primaryLocation.latitude}), 4326)::geography
        WHERE "id" = ${loc.id}
      `;
    }

    return this.getWorkerProfile(userId);
  }

  async getEmployerProfile(userId: string) {
    let profile = await this.prisma.employerProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            isVerified: true,
            status: true,
            activeRole: true,
          },
        },
      },
    });

    if (!profile) {
      await this.prisma.employerProfile.create({ data: { userId } });
      profile = await this.prisma.employerProfile.findUniqueOrThrow({
        where: { userId },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              phoneNumber: true,
              isVerified: true,
              status: true,
              activeRole: true,
            },
          },
        },
      });
    }

    return profile;
  }

  async updateEmployerProfile(userId: string, dto: UpdateEmployerProfileDto) {
    await this.prisma.employerProfile.upsert({
      where: { userId },
      update: {
        ...(dto.employerType !== undefined ? { employerType: dto.employerType } : {}),
        ...(dto.businessName !== undefined ? { businessName: dto.businessName } : {}),
        ...(dto.businessNumber !== undefined ? { businessNumber: dto.businessNumber } : {}),
        ...(dto.businessAddress !== undefined ? { businessAddress: dto.businessAddress } : {}),
        ...(dto.businessPhone !== undefined ? { businessPhone: dto.businessPhone } : {}),
      },
      create: {
        userId,
        employerType: dto.employerType ?? 'INDIVIDUAL',
        businessName: dto.businessName,
        businessNumber: dto.businessNumber,
        businessAddress: dto.businessAddress,
        businessPhone: dto.businessPhone,
      },
    });

    return this.getEmployerProfile(userId);
  }
}
