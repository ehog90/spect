import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';

import { DaoService } from './services/dao/dao.service';
const mongoUrl = process.env.MONGO_HOST ?? 'localhost';
import { User, UserSchema } from '@ehog90/spect-entities/mongo';

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [DaoService],
  exports: [DaoService],
})
export class MongoModule {}
