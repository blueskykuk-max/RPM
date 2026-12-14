import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { JobPostStatus, WageType } from '@rpm/shared';

export class JobLocationInputDto {
  @ApiProperty({ example: '서울특별시 강남구 테헤란로 152' })
  @IsString()
  address: string;

  @ApiPropertyOptional({ example: '3층 브런치 카페' })
  @IsOptional()
  @IsString()
  detailAddress?: string;

  @ApiPropertyOptional({ example: '서울특별시' })
  @IsOptional()
  @IsString()
  sido?: string;

  @ApiPropertyOptional({ example: '강남구' })
  @IsOptional()
  @IsString()
  sigungu?: string;

  @ApiPropertyOptional({ example: 37.5007 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @ApiPropertyOptional({ example: 127.0365 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}

export class JobRequirementInputDto {
  @ApiProperty({ example: 'SUPPLY', description: 'LICENSE | CAREER | SUPPLY | ETC' })
  @IsString()
  requirementType: string;

  @ApiProperty({ example: '편한 운동화 착용' })
  @IsString()
  content: string;
}

export class CreateJobPostDto {
  @ApiProperty({ example: '강남역 브런치 카페 주말 홀서빙 일용직 모집' })
  @IsString()
  @MinLength(2)
  title: string;

  @ApiProperty({ description: '업무 카테고리 ID' })
  @IsString()
  categoryId: string;

  @ApiProperty({ example: '음료 서빙 및 테이블 정리 업무입니다.' })
  @IsString()
  @MinLength(5)
  description: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  workDate: string;

  @ApiProperty({ example: '09:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime: string;

  @ApiProperty({ example: '18:00' })
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime: string;

  @ApiProperty({ example: 60, description: '휴게시간(분)' })
  @IsInt()
  @Min(0)
  @Max(480)
  breakMinutes: number;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(100)
  recruitCount: number;

  @ApiProperty({ enum: WageType, example: WageType.DAILY })
  @IsEnum(WageType)
  wageType: WageType;

  @ApiProperty({ example: 120000 })
  @IsInt()
  @Min(1)
  wageAmount: number;

  @ApiProperty({ example: '당일 지급' })
  @IsString()
  payDayRule: string;

  @ApiProperty({ example: '계좌이체' })
  @IsString()
  payMethod: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  beginnerOk?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  isSameDay?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  mealProvided?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  transportSupport?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  lodgingProvided?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  uniformProvided?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  safetyGearProvided?: boolean;

  @ApiPropertyOptional({ enum: [JobPostStatus.DRAFT, JobPostStatus.OPEN], default: JobPostStatus.OPEN })
  @IsOptional()
  @IsEnum(JobPostStatus)
  status?: JobPostStatus;

  @ApiProperty({ type: JobLocationInputDto })
  @ValidateNested()
  @Type(() => JobLocationInputDto)
  location: JobLocationInputDto;

  @ApiPropertyOptional({ type: [JobRequirementInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JobRequirementInputDto)
  requirements?: JobRequirementInputDto[];
}

export class UpdateJobPostDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  workDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  startTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^\d{2}:\d{2}$/)
  endTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(480)
  breakMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  recruitCount?: number;

  @ApiPropertyOptional({ enum: WageType })
  @IsOptional()
  @IsEnum(WageType)
  wageType?: WageType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  wageAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payDayRule?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  payMethod?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  beginnerOk?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  mealProvided?: boolean;

  @ApiPropertyOptional({ enum: JobPostStatus })
  @IsOptional()
  @IsEnum(JobPostStatus)
  status?: JobPostStatus;

  @ApiPropertyOptional({ type: JobLocationInputDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => JobLocationInputDto)
  location?: JobLocationInputDto;
}
