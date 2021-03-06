import { Module } from '@nestjs/common';
import { CommentBrokerModule } from '../comment-broker/comment-broker.module';
import { DisqusFetcherModule } from '../disqus-fetcher/disqus-fetcher.module';
import { MongoModule } from '../mongo/mongo.module';
import { SchedulerService } from './scheduler/scheduler.service';

@Module({
  imports: [MongoModule, DisqusFetcherModule, CommentBrokerModule],
  providers: [SchedulerService],
})
export class SchedulerModule {}
