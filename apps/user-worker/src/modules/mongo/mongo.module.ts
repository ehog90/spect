import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  User,
  UserSchema,
  BackfillProgress,
  BackfillProgressSchema,
  OutdatedUsersSnapshot,
  OutdatedUsersSnapshotSchema,
} from '@ehog90/spect-entities';

import { DaoService } from './services/dao/dao.service';
import { BackfillProgressDataService } from './services/backfill-progress-data/backfill-progress-data.service';
import { OutdatedUsersSnapshotDataService } from './services/outdated-users-snapshot-data/outdated-users-snapshot-data.service';

const mongoUrl = process.env.MONGO_HOST ?? 'localhost';

@Module({
  imports: [
    MongooseModule.forRoot(`mongodb://${mongoUrl}/disqus-finder-dotnet`),
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: BackfillProgress.name, schema: BackfillProgressSchema },
      {
        name: OutdatedUsersSnapshot.name,
        schema: OutdatedUsersSnapshotSchema,
      },
    ]),
  ],
  providers: [
    DaoService,
    BackfillProgressDataService,
    OutdatedUsersSnapshotDataService,
  ],
  exports: [
    DaoService,
    BackfillProgressDataService,
    OutdatedUsersSnapshotDataService,
  ],
})
export class MongoModule {}




