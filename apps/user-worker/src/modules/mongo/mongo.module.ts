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
import { UserModerationDaoService } from './services/user-moderation-dao/user-moderation-dao.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserBackfillRun.name, schema: UserBackfillRunSchema },
    ]),
  ],
  providers: [DaoService, UserBackfillRunDataService, UserModerationDaoService],
  exports: [DaoService, UserBackfillRunDataService, UserModerationDaoService],
})
export class MongoModule {}
