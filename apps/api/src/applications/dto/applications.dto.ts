import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateApplicationDto {
  @ApiPropertyOptional({ example: '근처 거주 중이며 카페 홀서빙 경력 있습니다.' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}
