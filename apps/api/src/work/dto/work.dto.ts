import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateWorkRecordDto {
  @ApiProperty({ description: '체결된 계약 ID' })
  @IsString()
  @IsNotEmpty()
  contractId: string;
}

export class ConfirmWorkDto {
  @ApiProperty({ example: true, description: '근무 완료 여부' })
  @IsBoolean()
  isCompleted: boolean;

  @ApiProperty({ example: 480, description: '실근무시간(분)' })
  @IsInt()
  @Min(0)
  actualMinutes: number;

  @ApiPropertyOptional({ example: 0, description: '추가근무시간(분)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  extraMinutes?: number;

  @ApiPropertyOptional({ example: '정상 근무 완료 확인합니다.' })
  @IsOptional()
  @IsString()
  memo?: string;
}
