import { Injectable } from '@nestjs/common';
import { Tool } from '@nestjs/mcp';
import * as z from 'zod';

import { ArgumentError } from '../../../common/errors/mcp-errors';
import { normalizeDotnetDateTime } from '../../dates/utils/dotnet-date-format';
import { CommentBrokerClient } from '../services/comment-broker-client.service';
import { KafkaMessagingService } from '../services/kafka-messaging.service';

/** Consumed by spect-user-worker (OutdatedUsersConsumerService), which starts the backfill run. */
export const CHECK_OUTDATED_USERS_TOPIC = 'check_outdated_users';

const MAX_HOURS = 8760;

const BackfillStarted = z.object({
  hours: z.number().int(),
  requestedAt: z.iso.datetime({ offset: true, local: true }),
});

/** The look-back window the backfill was started with, and when the start request was sent (UTC). */
type BackfillStarted = z.infer<typeof BackfillStarted>;

const CommentBackfillResult = z.object({
  backfillId: z.string(),
  requestedHours: z.number().int(),
  startTime: z.iso.datetime({ offset: true, local: true }),
  earliestTime: z.iso.datetime({ offset: true, local: true }),
});

/**
 * The ID of the run (as in the broker's backfill_progress messages), the hours asked for, when the run started
 * (UTC), and the oldest comment time covered (later than requested when the broker capped the window).
 */
type CommentBackfillResult = z.infer<typeof CommentBackfillResult>;

const BACKFILL_ANNOTATIONS = {
  readOnlyHint: false,
  idempotentHint: false,
  destructiveHint: false,
  openWorldHint: false,
};

const validateHours = (hours: number): void => {
  if (hours < 1 || hours > MAX_HOURS) {
    throw new ArgumentError(`hours must be between 1 and ${MAX_HOURS}.`);
  }
};

@Injectable()
export class BackfillTools {
  constructor(
    private readonly kafka: KafkaMessagingService,
    private readonly commentBroker: CommentBrokerClient,
  ) {}

  @Tool({
    name: 'start_user_backfill',
    title: 'Start a user backfill',
    description:
      'Start a user data backfill: the user worker refreshes the users whose data was not updated in the last N hours. ' +
      'Only starts the run and returns at once; it does not wait for it or report its progress. ' +
      'Starting a new user backfill cancels the one already running. ' +
      'Call it only when the user explicitly asks for a user backfill. When the user asks for a backfill without saying whether users or comments, do not call it: ask with the backfill choice block.',
    inputSchema: z.object({
      hours: z
        .number()
        .int()
        .describe(
          'Refresh the users not updated in the last this many hours (1-8760).',
        ),
    }),
    outputSchema: BackfillStarted,
    annotations: { title: 'Start a user backfill', ...BACKFILL_ANNOTATIONS },
  })
  async startUserBackfill({
    hours,
  }: {
    hours: number;
  }): Promise<BackfillStarted> {
    validateHours(hours);
    const requestedAt = new Date().toISOString();
    const published = await this.kafka.publish(CHECK_OUTDATED_USERS_TOPIC, {
      hours,
      requestedAt,
    });
    if (!published) {
      throw new ArgumentError(
        'The backfill could not be started: the request was not delivered to Kafka.',
      );
    }
    return { hours, requestedAt };
  }

  @Tool({
    name: 'start_comment_backfill',
    title: 'Start a comment backfill',
    description:
      'Start a comment backfill: the comment broker fetches the comments of the watched forums from the last N hours again. ' +
      'Only starts the run and returns at once; it does not wait for it or report its progress. ' +
      'Fails when a comment backfill is already running. The broker caps the look-back at its comment cache window; EarliestTime is the oldest time actually covered. ' +
      'Call it only when the user explicitly asks for a comment backfill. When the user asks for a backfill without saying whether users or comments, do not call it: ask with the backfill choice block.',
    inputSchema: z.object({
      hours: z
        .number()
        .int()
        .describe(
          'Backfill the comments of the last this many hours (1-8760).',
        ),
    }),
    outputSchema: CommentBackfillResult,
    annotations: { title: 'Start a comment backfill', ...BACKFILL_ANNOTATIONS },
  })
  async startCommentBackfill({
    hours,
  }: {
    hours: number;
  }): Promise<CommentBackfillResult> {
    validateHours(hours);
    const started = await this.commentBroker.startBackfill(hours);
    return {
      backfillId: started.backfillId,
      requestedHours: hours,
      startTime: normalizeDotnetDateTime(started.startTime),
      earliestTime: normalizeDotnetDateTime(started.earliestTime),
    };
  }
}
