import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { GEOCODING_PROVIDER, MockGeocodingProvider, NaverGeocodingProvider } from './providers/geocoding.provider';

@Module({
  imports: [AuthModule],
  controllers: [JobsController],
  providers: [
    JobsService,
    {
      provide: GEOCODING_PROVIDER,
      useFactory: () => {
        if (process.env.GEOCODING_PROVIDER === 'naver' && process.env.NAVER_MAP_CLIENT_ID) {
          return new NaverGeocodingProvider();
        }
        return new MockGeocodingProvider();
      },
    },
  ],
  exports: [JobsService, GEOCODING_PROVIDER],
})
export class JobsModule {}
