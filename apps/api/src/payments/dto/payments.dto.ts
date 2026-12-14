import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class RegisterPaymentDto {
  @ApiProperty({ example: 130000 })
  @IsInt()
  @Min(1)
  amount: number;

  @ApiProperty({ example: '계좌이체' })
  @IsString()
  @IsNotEmpty()
  payMethod: string;

  @ApiPropertyOptional({ example: '카카오뱅크 계좌로 송금 완료' })
  @IsOptional()
  @IsString()
  memo?: string;
}

export class ConfirmPaymentDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isReceived: boolean;

  @ApiPropertyOptional({ example: '정상 입금 확인했습니다.' })
  @IsOptional()
  @IsString()
  memo?: string;
}

export class DisputePaymentDto {
  @ApiProperty({ example: '약정 지급일이 지났으나 급여가 입금되지 않았습니다.' })
  @IsString()
  @IsNotEmpty()
  reason: string;

  @ApiPropertyOptional({ example: 'https://storage.rpm.local/evidences/bank-statement.png' })
  @IsOptional()
  @IsString()
  evidenceUrl?: string;
}
