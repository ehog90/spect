import { parseJsonMessage, type KafkaClientService } from '@ehog90/spect-kafka';

const SEED_TIMEOUT_MS = 30_000;

// Reads a compacted topic up to its high watermarks and returns the newest snapshot, or null when it is empty.
// A short-lived consumer: the caller retries on failure.
export async function readLatestSnapshot<T extends { updatedAt: string }>(
  kafkaClient: KafkaClientService,
  topic: string,
  groupSuffix: string,
): Promise<T | null> {
  const targets = await kafkaClient.fetchLastOffsets(topic);
  if (targets.size === 0) return null;

  const consumer = kafkaClient.kafka.consumer({
    groupId: kafkaClient.groupId(`${groupSuffix}-seed`),
  });
  try {
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: true });
    let latest: T | null = null;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`timed out reading ${topic}`)),
        SEED_TIMEOUT_MS,
      );
      consumer.on(consumer.events.CRASH, ({ payload }) => {
        clearTimeout(timer);
        reject(payload.error);
      });
      consumer
        .run({
          // Without committed offsets the next read starts from the beginning again.
          autoCommit: false,
          eachMessage: async ({ partition, message }) => {
            const snapshot = parseJsonMessage<T>(message);
            if (
              snapshot &&
              (!latest ||
                Date.parse(snapshot.updatedAt) >= Date.parse(latest.updatedAt))
            ) {
              latest = snapshot;
            }
            const required = targets.get(partition);
            if (required !== undefined && BigInt(message.offset) >= required) {
              targets.delete(partition);
            }
            if (targets.size === 0) {
              clearTimeout(timer);
              resolve();
            }
          },
        })
        .catch((error: unknown) => {
          clearTimeout(timer);
          reject(error);
        });
    });
    return latest;
  } finally {
    await consumer.disconnect().catch(() => undefined);
  }
}
