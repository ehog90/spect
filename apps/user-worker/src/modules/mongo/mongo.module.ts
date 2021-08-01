import { Module } from '@nestjs/common';
import { DaoService } from './services/dao/dao.service';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from './schema/users.schema';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([{ name: User.name, schema: UserSchema }]),
  ],
  providers: [DaoService],
  exports: [DaoService],
})
export class MongoModule {}
