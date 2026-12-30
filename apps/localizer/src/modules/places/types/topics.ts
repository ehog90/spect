/** Published by the comment processor once a comment is saved. */
export const COMMENTS_TOPIC = 'comments';

/** The Claude batches waiting for their results, one `BatchMessage` each. Written and read by this service only. */
export const BATCHES_TOPIC = 'localizer_batches';

export type BatchMessage = { batchId: string };

/** More than the default 3, to get over a short outage of MongoDB, the geocoder or Claude. */
export const HANDLER_ATTEMPTS = 5;

/** kafkajs drops a consumer that sends no heartbeat for 30 seconds. */
export const HEARTBEAT_INTERVAL_MS = 5_000;
