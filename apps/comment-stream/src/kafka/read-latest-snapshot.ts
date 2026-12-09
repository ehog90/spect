import { randomUUID } from 'node:crypto';
import type { Kafka, KafkaMessage } from 'kafkajs';

const SEED_TIMEOUT_MS = 30_000;

// Reads a compacted topic up to its high watermarks and returns the newest snapshot, or null when it is empty.
export async function readLatestSnapshot<T extends { updatedAt: string }>(
  kafka: Kafka,
  topic: string,
  groupSuffix: string,
): Promise<T | null> {
  const targets = await fetchLastOffsets(kafka, topic);
  if (targets.size === 0) return null;

  const consumer = kafka.consumer({
    groupId: `${process.env.KAFKA_CONSUMER_GROUP_ID || 'spect-comment-stream'}-${groupSuffix}-seed-${randomUUID()}`,
  });
  await consumer.connect();
  try {
    await consumer.subscribe({ topic, fromBeginning: true });
    let latest: T | null = null;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`timed out reading ${topic}`)),
        SEED_TIMEOUT_MS,
      );
      consumer
        .run({
          eachMessage: async ({ partition, message }) => {
            const snapshot = parseSnapshot<T>(message);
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
    await consumer.disconnect();
  }
}

async function fetchLastOffsets(
  kafka: Kafka,
  topic: string,
): Promise<Map<number, bigint>> {
  const admin = kafka.admin();
  await admin.connect();
  try {
    const offsets = await admin.fetchTopicOffsets(topic);
    const targets = new Map<number, bigint>();
    for (const { partition, low, high } of offsets) {
      if (BigInt(high) > BigInt(low)) {
        targets.set(partition, BigInt(high) - 1n);
      }
    }
    return targets;
  } finally {
    await admin.disconnect();
  }
}

function parseSnapshot<T>(message: KafkaMessage): T | null {
  try {
    return JSON.parse(message.value?.toString() ?? '') as T;
  } catch {
    return null;
  }
}
