import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { EmployerType, WageType, WorkerStatus } from '@rpm/shared';

export class WorkerAvailabilityItemDto {
  @ApiProperty({ example: 1, description: '0(일) ~ 6(토)' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime: string;

  @ApiProperty({ example: '18:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime: string;
}

export class WorkerLocationInputDto {
  @ApiPropertyOptional({ example: '거주지' })
  @IsOptional()
  @IsString()
  label?: string;

  @ApiProperty({ example: '서울특별시 강남구 역삼동' })
  @IsString()
  address: string;

  @ApiProperty({ example: 37.5007 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({ example: 127.0365 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;
}

export class WorkerCertificationInputDto {
  @ApiProperty({ example: '지게차운전기능사' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: '한국산업인력공단' })
  @IsOptional()
  @IsString()
  issuer?: string;
}

export class UpdateWorkerProfileDto {
  @ApiPropertyOptional({ example: '성실하고 시간 약속 잘 지킵니다.' })
  @IsOptional()
  @IsString()
  bio?: string;

  @ApiPropertyOptional({ example: '30대' })
  @IsOptional()
  @IsString()
  ageGroup?: string;

  @ApiPropertyOptional({ example: 'M' })
  @IsOptional()
  @IsString()
  gender?: string;

  @ApiPropertyOptional({ example: '서울 강남구' })
  @IsOptional()
  @IsString()
  regionName?: string;

  @ApiPropertyOptional({ enum: WageType })
  @IsOptional()
  @IsEnum(WageType)
  desiredWageType?: WageType;

  @ApiPropertyOptional({ example: 130000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  desiredWage?: number;

  @ApiPropertyOptional({ example: 10, description: '활동 반경(km): 1, 3, 5, 10, 20, 30 또는 직접 입력' })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(100)
  radiusKm?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  beginnerOk?: boolean;

  @ApiPropertyOptional({ example: '카페 홀서빙 및 물류 상하차 경력 2년' })
  @IsOptional()
  @IsString()
  careerSummary?: string;

  @ApiPropertyOptional({ example: 'POS 사용 가능, 운전면허 1종' })
  @IsOptional()
  @IsString()
  skills?: string;

  @ApiPropertyOptional({ enum: WorkerStatus })
  @IsOptional()
  @IsEnum(WorkerStatus)
  status?: WorkerStatus;

  @ApiPropertyOptional({ type: [String], description: '희망 업무 카테고리 ID 목록' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({ type: [WorkerAvailabilityItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerAvailabilityItemDto)
  availabilities?: WorkerAvailabilityItemDto[];

  @ApiPropertyOptional({ type: WorkerLocationInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WorkerLocationInputDto)
  primaryLocation?: WorkerLocationInputDto;

  @ApiPropertyOptional({ type: [WorkerCertificationInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WorkerCertificationInputDto)
  certifications?: WorkerCertificationInputDto[];
}

export class UpdateEmployerProfileDto {
  @ApiPropertyOptional({ enum: EmployerType })
  @IsOptional()
  @IsEnum(EmployerType)
  employerType?: EmployerType;

  @ApiPropertyOptional({ example: '강남 브런치 카페' })
  @IsOptional()
  @IsString()
  businessName?: string;

  @ApiPropertyOptional({ example: '123-45-67890' })
  @IsOptional()
  @IsString()
  businessNumber?: string;

  @ApiPropertyOptional({ example: '서울특별시 강남구 테헤란로 123' })
  @IsOptional()
  @IsString()
  businessAddress?: string;

  @ApiPropertyOptional({ example: '02-555-1234' })
  @IsOptional()
  @IsString()
  businessPhone?: string;
}
