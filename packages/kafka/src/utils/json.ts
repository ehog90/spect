import type { KafkaMessage } from 'kafkajs';

/** The JSON value of a message; null for a tombstone (no value) or a value that is not JSON. */
export function parseJsonMessage<T>(message: KafkaMessage): T | null {
  if (!message.value) return null;
  try {
    return JSON.parse(message.value.toString()) as T;
  } catch {
    return null;
  }
}
