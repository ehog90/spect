import { CacheBuilderService } from './services/cache-builder/cache-builder.service';
import { ScheduleModule } from '@nestjs/schedule';
import { MongoModule } from '../mongo/mongo.module';
import { Module } from '@nestjs/common';

@Module({
  imports: [ScheduleModule.forRoot(), MongoModule],
  providers: [CacheBuilderService],
  exports: [CacheBuilderService],
})
export class RedisCacheModule {}
