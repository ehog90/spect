import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DaoService } from './services/dao/dao.service';
import { User } from './entities/users';

@Module({
  imports: [
    TypeOrmModule.forRoot({
      type: 'mongodb',
      host: process.env.MONGO_HOST ?? 'localhost',
      port: 27017,
      entities: [User],
      database: 'disqus-finder-dotnet',
    }),
    TypeOrmModule.forFeature([User]),
  ],
  providers: [DaoService],
  exports: [DaoService],
})
export class MongoModule {}
