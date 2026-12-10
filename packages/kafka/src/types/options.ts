import type { Kafka, KafkaConfig } from 'kafkajs';

export const SPECT_KAFKA_OPTIONS = Symbol('SPECT_KAFKA_OPTIONS');

export type SpectKafkaOptions = {
  clientId: string;
  /** Base consumer group when KAFKA_CONSUMER_GROUP_ID is not set; defaults to the client id. */
  defaultGroupId?: string;
  /** Overrides KAFKA_BROKERS / KAFKA_BOOTSTRAP_SERVERS. */
  brokers?: string[];
  /** Extra kafkajs client settings (ssl, sasl, timeouts). */
  kafkaConfig?: Partial<KafkaConfig>;
  /** A ready kafkajs client, for tests. */
  kafka?: Kafka;
};
