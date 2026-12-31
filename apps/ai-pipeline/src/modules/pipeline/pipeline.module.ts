import { SpectDbModule } from '@ehog90/spect-db';
import { Module } from '@nestjs/common';

import { ClaudeModule } from '../claude/claude.module';
import { GeolocationModule } from '../steps/geolocation/geolocation.module';
import { GeolocationStep } from '../steps/geolocation/services/geolocation-step.service';
import { BatchResultsConsumer } from './services/batch-results-consumer.service';
import { BatchSubmitter } from './services/batch-submitter.service';
import { CommentConsumer } from './services/comment-consumer.service';
import { EnabledForums } from './services/enabled-forums.service';
import {
  createSubscriberClient,
  ForumChangesSubscriber,
  REDIS_SUBSCRIBER,
} from './services/forum-changes-subscriber.service';
import { PipelineService } from './services/pipeline.service';
import { StepRunner } from './services/step-runner.service';
import { PIPELINE_STEPS, type PipelineStep } from './types/pipeline-step';

/** Runs the steps switched on for their forum on the live comments, each step a Claude call per comment. */
@Module({
  imports: [ClaudeModule, SpectDbModule, GeolocationModule],
  providers: [
    {
      provide: PIPELINE_STEPS,
      // The steps in the order they run on a comment. A new step: import its module above and list its service here.
      useFactory: (geolocation: GeolocationStep): PipelineStep[] => [
        geolocation as PipelineStep,
      ],
      inject: [GeolocationStep],
    },
    BatchResultsConsumer,
    BatchSubmitter,
    CommentConsumer,
    EnabledForums,
    ForumChangesSubscriber,
    { provide: REDIS_SUBSCRIBER, useFactory: createSubscriberClient },
    PipelineService,
    StepRunner,
  ],
})
export class PipelineModule {}
