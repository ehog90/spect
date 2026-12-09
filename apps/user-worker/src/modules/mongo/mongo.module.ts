import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  User,
  UserSchema,
  UserBackfillRun,
  UserBackfillRunSchema,
  RobotSchema,
  Robot,
} from '@ehog90/spect-entities';

import { DaoService } from './services/dao/dao.service';
import { RobotDaoService } from './services/robot-dao/robot-dao.service';
import { UserBackfillRunDataService } from './services/user-backfill-run-data/user-backfill-run-data.service';
import { UserModerationDaoService } from './services/user-moderation-dao/user-moderation-dao.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';

// Duplicate apiKey values are allowed, so the schema's unique index is removed.
// The robots collection is managed outside this service, so it is not created here.
const robotSchema = RobotSchema.clone();
robotSchema.path('apiKey').unique(false).index(false);
robotSchema.set('autoCreate', false);

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: UserBackfillRun.name, schema: UserBackfillRunSchema },
      { name: Robot.name, schema: robotSchema },
    ]),
  ],
  providers: [
    DaoService,
    UserBackfillRunDataService,
    UserModerationDaoService,
    RobotDaoService,
  ],
  exports: [
    DaoService,
    UserBackfillRunDataService,
    UserModerationDaoService,
    RobotDaoService,
  ],
})
export class MongoModule {}
