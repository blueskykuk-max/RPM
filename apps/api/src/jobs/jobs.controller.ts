import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { AccountStatusGuard } from '../auth/guards/account-status.guard';
import { AuthenticatedRequest, JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateJobPostDto, UpdateJobPostDto } from './dto/jobs.dto';
import { JobsService } from './jobs.service';

@ApiTags('Jobs & Locations')
@Controller()
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Get('locations/geocode')
  @ApiOperation({ summary: '주소 문자열 → 위도/경도 좌표 변환 (Geocoding Adapter)' })
  @ApiQuery({ name: 'query', required: true, example: '서울특별시 강남구 역삼동' })
  geocode(@Query('query') query: string) {
    return this.jobsService.geocodeAddress(query ?? '');
  }

  @Post('jobs')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '구인정보 등록 (최저임금 검증 및 PostGIS 좌표 저장)' })
  createJob(@Req() req: AuthenticatedRequest, @Body() dto: CreateJobPostDto) {
    return this.jobsService.createJob(req.user!.id, dto);
  }

  @Get('jobs')
  @ApiOperation({ summary: '구인정보 목록 조회 (mine=true 시 내 등록 공고)' })
  listJobs(
    @Query('status') status?: string,
    @Query('categoryId') categoryId?: string,
    @Query('employerId') employerId?: string,
    @Query('page') page?: string,
    @Query('size') size?: string,
  ) {
    return this.jobsService.listJobs({
      status,
      categoryId,
      employerId,
      page: page ? Number(page) : undefined,
      size: size ? Number(size) : undefined,
    });
  }

  @Get('jobs/mine')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '내가 등록한 구인정보 목록 조회 (구인자용)' })
  listMyJobs(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('size') size?: string,
  ) {
    return this.jobsService.listJobs({
      employerId: req.user!.id,
      status,
      page: page ? Number(page) : undefined,
      size: size ? Number(size) : undefined,
    });
  }

  @Get('jobs/nearby')
  @ApiOperation({ summary: 'PostGIS ST_DWithin / ST_Distance 기반 반경 내 일자리 목록 검색' })
  searchNearby(
    @Query('latitude') latitude: string,
    @Query('longitude') longitude: string,
    @Query('radius') radius?: string,
    @Query('categoryId') categoryId?: string,
    @Query('workDate') workDate?: string,
    @Query('minWage') minWage?: string,
    @Query('maxWage') maxWage?: string,
    @Query('beginnerOk') beginnerOk?: string,
    @Query('isSameDay') isSameDay?: string,
    @Query('mealProvided') mealProvided?: string,
    @Query('sort') sort?: 'distance' | 'latest' | 'wage_desc' | 'start_time',
    @Query('page') page?: string,
    @Query('size') size?: string,
  ) {
    return this.jobsService.searchNearby({
      latitude: Number(latitude ?? 37.4979),
      longitude: Number(longitude ?? 127.0276),
      radiusKm: radius ? Number(radius) : 5,
      categoryId: categoryId || undefined,
      workDate: workDate || undefined,
      minWage: minWage ? Number(minWage) : undefined,
      maxWage: maxWage ? Number(maxWage) : undefined,
      beginnerOk: beginnerOk === 'true' ? true : undefined,
      isSameDay: isSameDay === 'true' ? true : undefined,
      mealProvided: mealProvided === 'true' ? true : undefined,
      sort: sort || 'distance',
      page: page ? Number(page) : 1,
      size: size ? Number(size) : 20,
    });
  }

  @Get('jobs/map')
  @ApiOperation({ summary: 'PostGIS 기반 지도 마커 및 클러스터링 데이터 조회' })
  getMapMarkers(
    @Query('latitude') latitude: string,
    @Query('longitude') longitude: string,
    @Query('radius') radius?: string,
    @Query('categoryId') categoryId?: string,
    @Query('workDate') workDate?: string,
    @Query('minWage') minWage?: string,
    @Query('maxWage') maxWage?: string,
    @Query('beginnerOk') beginnerOk?: string,
    @Query('isSameDay') isSameDay?: string,
    @Query('mealProvided') mealProvided?: string,
  ) {
    return this.jobsService.getMapMarkers({
      latitude: Number(latitude ?? 37.4979),
      longitude: Number(longitude ?? 127.0276),
      radiusKm: radius ? Number(radius) : 5,
      categoryId: categoryId || undefined,
      workDate: workDate || undefined,
      minWage: minWage ? Number(minWage) : undefined,
      maxWage: maxWage ? Number(maxWage) : undefined,
      beginnerOk: beginnerOk === 'true' ? true : undefined,
      isSameDay: isSameDay === 'true' ? true : undefined,
      mealProvided: mealProvided === 'true' ? true : undefined,
    });
  }

  @Get('jobs/:jobId')
  @ApiOperation({ summary: '구인정보 상세 조회' })
  getJob(@Param('jobId') jobId: string) {
    return this.jobsService.getJobById(jobId);
  }

  @Patch('jobs/:jobId')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '구인정보 수정 (최저임금 재검증, 계약 체결 후 수정 차단, 지원자 변경 알림)' })
  updateJob(
    @Param('jobId') jobId: string,
    @Req() req: AuthenticatedRequest,
    @Body() dto: UpdateJobPostDto,
  ) {
    return this.jobsService.updateJob(jobId, req.user!.id, dto);
  }

  @Post('jobs/:jobId/close')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '구인정보 모집 마감 처리' })
  closeJob(@Param('jobId') jobId: string, @Req() req: AuthenticatedRequest) {
    return this.jobsService.closeJob(jobId, req.user!.id);
  }

  @Delete('jobs/:jobId')
  @UseGuards(JwtAuthGuard, AccountStatusGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: '구인정보 취소 처리 (상태 CANCELED 전환)' })
  deleteJob(@Param('jobId') jobId: string, @Req() req: AuthenticatedRequest) {
    return this.jobsService.deleteJob(jobId, req.user!.id);
  }
}
