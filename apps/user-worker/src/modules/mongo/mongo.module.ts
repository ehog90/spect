import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  User,
  UserSchema,
  UserBackfillRun,
  UserBackfillRunSchema,
} from '@ehog90/spect-entities';

import { DaoService } from './services/dao/dao.service';
import { UserBackfillRunDataService } from './services/user-backfill-run-data/user-backfill-run-data.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserBackfillRun.name, schema: UserBackfillRunSchema },
    ]),
  ],
  providers: [DaoService, UserBackfillRunDataService],
  exports: [DaoService, UserBackfillRunDataService],
})
export class MongoModule {}
