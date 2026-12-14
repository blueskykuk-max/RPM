import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'API 서버 상태 확인 (Health Check)' })
  @ApiResponse({ status: 200, description: '서버 정상 동작' })
  check() {
    return {
      status: 'ok',
      service: 'RPM API',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  }
}
