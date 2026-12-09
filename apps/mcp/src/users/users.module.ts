import { Module } from '@nestjs/common';

import { BackfillModule } from '../backfill/backfill.module';
import { GeocodingModule } from '../geocoding/geocoding.module';
import { DateTools } from './dates/date.tools';
import { DisqusBlockTools } from './disqus-block.tools';
import { UserResources } from './user.resources';
import { UserTools } from './user.tools';
import { UserWorkerClient } from './user-worker.client';

/** The user tools, the user resource and prompt, format_date, the Disqus block, backfill and geocoding tools. */
@Module({
  imports: [BackfillModule, GeocodingModule],
  providers: [
    UserWorkerClient,
    UserTools,
    DateTools,
    DisqusBlockTools,
    UserResources,
  ],
})
export class UsersModule {}
