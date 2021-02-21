import { UserData, UserDataSchema } from './schemas/user-data.schema';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CacheBuilderService } from './cache-builder/cache-builder.service';
import { CacheController } from './controllers/cache/cache.controller';
import { ScheduleModule } from '@nestjs/schedule';
import { DaoService } from './dao/dao.service';

@Module({
  imports: [
    MongooseModule.forRoot('mongodb://192.168.1.22/disqus-finder-dotnet'),
    MongooseModule.forFeature([
      { name: UserData.name, schema: UserDataSchema },
    ]),
    ScheduleModule.forRoot(),
  ],
  providers: [CacheBuilderService, DaoService],
  controllers: [CacheController],
})
export class RedisCacheModule {}
