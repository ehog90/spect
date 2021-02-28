import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UserData, UserDataSchema } from './scheme/user-data.schema';
import { DaoService } from './services/dao/dao.service';

@Module({
  imports: [
    MongooseModule.forRoot(
      `mongodb://${process.env.MONGO_HOST}/disqus-finder-dotnet`,
    ),
    MongooseModule.forFeature([
      { name: UserData.name, schema: UserDataSchema },
    ]),
  ],
  providers: [DaoService],
  exports: [DaoService],
})
export class MongoModule {}
