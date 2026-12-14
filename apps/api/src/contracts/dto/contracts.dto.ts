import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateContractDto {
  @ApiProperty({ description: '작업자 선정 ID (worker_selections.id) 또는 지원 ID (job_applications.id)' })
  @IsString()
  @IsNotEmpty()
  selectionId: string;

  @ApiPropertyOptional({ example: 'DAILY_LABOR', description: 'DAILY_LABOR | SERVICE_OUTSOURCING' })
  @IsOptional()
  @IsString()
  contractType?: string;

  @ApiPropertyOptional({ example: '현장 안전모 필수 착용 및 작업 시작 10분 전 도착' })
  @IsOptional()
  @IsString()
  specialTerms?: string;
}

export class SendContractDto {
  @ApiProperty({ description: '구인자 선행 전자서명 데이터 (Canvas Base64/SVG)' })
  @IsString()
  @IsNotEmpty()
  signatureData: string;

  @ApiPropertyOptional({ example: 'Chrome / Web' })
  @IsOptional()
  @IsString()
  deviceInfo?: string;
}

export class SignContractDto {
  @ApiProperty({ description: '구직자 전자서명 데이터 (Canvas Base64/SVG)' })
  @IsString()
  @IsNotEmpty()
  signatureData: string;

  @ApiPropertyOptional({ example: 'Mobile Safari / iOS' })
  @IsOptional()
  @IsString()
  deviceInfo?: string;
}

export class RejectContractDto {
  @ApiProperty({ example: '근무 종료 시간이 공고 내용과 다릅니다. 수정 요청합니다.' })
  @IsString()
  @IsNotEmpty()
  reason: string;
}

export class AmendContractDto {
  @ApiProperty({ example: '양측 합의로 급여 및 근무 종료 시간 조정' })
  @IsString()
  @IsNotEmpty()
  amendReason: string;

  @ApiPropertyOptional({ example: 140000 })
  @IsOptional()
  @IsInt()
  @Min(1)
  wageAmount?: number;

  @ApiPropertyOptional({ example: '19:00' })
  @IsOptional()
  @IsString()
  endTime?: string;

  @ApiPropertyOptional({ example: '추가 근무 1시간 합의' })
  @IsOptional()
  @IsString()
  specialTerms?: string;
}
