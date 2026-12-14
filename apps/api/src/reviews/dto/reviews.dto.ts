import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class ReviewItemInputDto {
  @ApiProperty({ example: 'PUNCTUALITY', description: '6개 항목 코드 (PUNCTUALITY, ATTITUDE, COMMUNICATION, QUALITY, SAFETY, REHIRE)' })
  @IsString()
  @IsNotEmpty()
  itemCode: string;

  @ApiProperty({ example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  score: number;
}

export class CreateReviewDto {
  @ApiProperty({ description: '체결된 계약 ID' })
  @IsString()
  @IsNotEmpty()
  contractId: string;

  @ApiProperty({ type: [ReviewItemInputDto], description: '항목별 별점(1~5)' })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReviewItemInputDto)
  items: ReviewItemInputDto[];

  @ApiPropertyOptional({ example: '시간 약속을 잘 지키고 친절하게 일해 주셨습니다.' })
  @IsOptional()
  @IsString()
  comment?: string;
}

export class EvidenceInputDto {
  @ApiProperty({ example: 'https://storage.rpm.local/evidences/chat-capture.png' })
  @IsString()
  @IsNotEmpty()
  fileUrl: string;

  @ApiPropertyOptional({ example: 'image/png' })
  @IsOptional()
  @IsString()
  mimeType?: string;
}

export class CreateViolationDto {
  @ApiPropertyOptional({ description: '관련 계약 ID' })
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiProperty({ description: '신고 대상자 ID' })
  @IsString()
  @IsNotEmpty()
  targetId: string;

  @ApiProperty({ example: 'NO_SHOW', description: 'NO_SHOW | EARLY_LEAVE | UNPAID_WAGE | CONDITION_BREACH | ABUSE' })
  @IsString()
  @IsNotEmpty()
  violationType: string;

  @ApiProperty({ example: '계약 체결 후 당일 무단 결근하였습니다.' })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({ type: [EvidenceInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EvidenceInputDto)
  evidences?: EvidenceInputDto[];
}

export class SubmitExplanationDto {
  @ApiProperty({ example: '갑작스러운 병원 방문으로 사전 연락을 시도했습니다.' })
  @IsString()
  @IsNotEmpty()
  explanation: string;
}

export class SubmitAppealDto {
  @ApiProperty({ example: '처리 결과에 이의가 있어 추가 증빙을 제출합니다.' })
  @IsString()
  @IsNotEmpty()
  appealContent: string;
}

export class CreateDisputeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contractId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  violationReportId?: string;

  @ApiProperty({ example: 'VIOLATION', description: 'WORK_MISMATCH | PAYMENT | VIOLATION' })
  @IsString()
  @IsNotEmpty()
  category: string;

  @ApiProperty({ example: '분쟁 상세 요약' })
  @IsString()
  @IsNotEmpty()
  summary: string;
}
