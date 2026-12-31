import type { AiPipelineStepName } from '@ehog90/spect-entities';

/** Published by the comment processor once a comment is saved. */
export const COMMENTS_TOPIC = 'comments';

/** The Claude batches waiting for their results, one `BatchMessage` each. Written and read by this service only. */
export const BATCHES_TOPIC = 'ai_pipeline_batches';

export type BatchMessage = { batchId: string };

/** More than the default 3, to get over a short outage of MongoDB, the geocoder or Claude. */
export const HANDLER_ATTEMPTS = 5;

/** kafkajs drops a consumer that sends no heartbeat for 30 seconds. */
export const HEARTBEAT_INTERVAL_MS = 5_000;

/**
 * The `custom_id` of a request in a batch: the step and the comment, `geolocation-123`. Step names are letters only,
 * so the first dash separates them.
 */
export const toCustomId = (
  step: AiPipelineStepName,
  commentId: string,
): string => `${step}-${commentId}`;

/** The step and the comment of a `custom_id`; null when it is not one of `toCustomId`. */
export const fromCustomId = (
  customId: string,
): { step: string; commentId: string } | null => {
  const dash = customId.indexOf('-');
  return dash > 0 && dash < customId.length - 1
    ? { step: customId.slice(0, dash), commentId: customId.slice(dash + 1) }
    : null;
};
