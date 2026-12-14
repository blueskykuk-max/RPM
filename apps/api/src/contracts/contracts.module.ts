import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';
import { LocalStorageProvider, STORAGE_PROVIDER } from './providers/storage.provider';

@Module({
  imports: [AuthModule],
  controllers: [ContractsController],
  providers: [
    ContractsService,
    {
      provide: STORAGE_PROVIDER,
      useClass: LocalStorageProvider,
    },
  ],
  exports: [ContractsService, STORAGE_PROVIDER],
})
export class ContractsModule {}
