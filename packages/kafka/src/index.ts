// Named re-exports, so the ESM apps (comment-stream) can import them from this CommonJS build.
export { SpectKafkaModule } from './spect-kafka.module';
export {
  KafkaClientService,
  type CreateProducerOptions,
  type KafkaHealth,
} from './services/kafka-client.service';
export {
  ResilientProducer,
  KafkaUnavailableError,
  type ResilientProducerOptions,
} from './clients/resilient-producer';
export {
  ResilientConsumer,
  type ConsumerStatus,
  type ResilientConsumerOptions,
} from './clients/resilient-consumer';
export { SPECT_KAFKA_OPTIONS, type SpectKafkaOptions } from './types/options';
export {
  Backoff,
  sleep,
  errorMessage,
  type BackoffOptions,
} from './utils/backoff';
export { brokersFromEnv } from './utils/brokers';
export { parseJsonMessage } from './utils/json';
