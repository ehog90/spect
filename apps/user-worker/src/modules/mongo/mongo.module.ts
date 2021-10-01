import { Module } from '@nestjs/common';
import { DaoService } from './services/dao/dao.service';
import { MongooseModule } from '@nestjs/mongoose';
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
