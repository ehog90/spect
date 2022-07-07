import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { RedisCacheModule } from '../redis-cache/redis-cache.module';
import { UserManagerService } from './services/user-manager/user-manager.service';
import { UserManagerController } from './controllers/user-manager/user-manager.controller';
import { CacheController } from './controllers/cache/cache.controller';
import { CqrsModule } from '@nestjs/cqrs';

@Module({
  providers: [UserManagerService],
  imports: [
    CqrsModule,
    MongoModule,
    RedisCacheModule,
    DisqusFetcherModule,
    ScheduleModule.forRoot(),
  ],
  exports: [UserManagerService],
  controllers: [UserManagerController, CacheController],
})
export class UserManagerModule {}
