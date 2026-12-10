import { Logger } from '@nestjs/common';
import type {
  Message,
  Producer,
  ProducerRecord,
  RecordMetadata,
} from 'kafkajs';

import {
  Backoff,
  errorMessage,
  sleep,
  type BackoffOptions,
} from '../utils/backoff';

export type ResilientProducerOptions = {
  /** Shown in the logs. */
  name?: string;
  /** How long `send` waits for a connection before it fails. */
  connectTimeoutMs?: number;
  /** Delays between connection attempts. */
  backoff?: BackoffOptions;
};

export class KafkaUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KafkaUnavailableError';
  }
}

const DEFAULT_CONNECT_TIMEOUT_MS = 30_000;
// kafkajs throws this (non-retriable) once the producer has been disconnected.
const PRODUCER_DISCONNECTED = 'The producer is disconnected';

/**
 * A kafkajs producer that connects in the background with exponential backoff and reconnects after it is
 * disconnected. `send` waits for the connection (up to `connectTimeoutMs`) instead of failing at once, and a send
 * that fails because the producer lost its connection is retried once after reconnecting.
 *
 * kafkajs already retries every request (see the client's `retry` settings); this class covers what it does not:
 * the first connection, a broker that is down for longer than the retries, and a disconnected producer.
 */
export class ResilientProducer {
  private readonly logger: Logger;
  private readonly backoff: Backoff;
  private readonly connectTimeoutMs: number;
  private readonly stopController = new AbortController();
  private producer: Producer;
  private connecting: Promise<void> | null = null;
  private connected = false;

  constructor(
    private readonly createProducer: () => Producer,
    options: ResilientProducerOptions = {},
  ) {
    this.logger = new Logger(`KafkaProducer:${options.name ?? 'default'}`);
    this.backoff = new Backoff(options.backoff);
    this.connectTimeoutMs =
      options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS;
    this.producer = this.newProducer();
  }

  public get isConnected(): boolean {
    return this.connected;
  }

  private get stopped(): boolean {
    return this.stopController.signal.aborted;
  }

  /**
   * Connects, retrying until it succeeds. Resolves once connected; rejects only when the producer is stopped first.
   * Calling it again while a connection is in progress returns the same promise.
   */
  public connect(): Promise<void> {
    if (this.connected) return Promise.resolve();
    this.connecting ??= this.connectLoop().finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  public async send(record: ProducerRecord): Promise<RecordMetadata[]> {
    await this.waitForConnection();
    try {
      return await this.producer.send(record);
    } catch (error) {
      if (this.stopped || !this.lostConnection(error)) throw error;
      this.logger.warn(
        `⚠️ Producer lost its connection while sending to ${record.topic}, reconnecting: ${errorMessage(error)}`,
      );
      this.markDisconnected();
      await this.waitForConnection();
      return this.producer.send(record);
    }
  }

  /** Sends one message with a JSON value. */
  public sendJson(
    topic: string,
    value: unknown,
    key?: string,
    headers?: Message['headers'],
  ): Promise<RecordMetadata[]> {
    const message: Message = { value: JSON.stringify(value) };
    if (key !== undefined) message.key = key;
    if (headers) message.headers = headers;
    return this.send({ topic, messages: [message] });
  }

  /** Stops reconnecting and disconnects. Idempotent. */
  public async disconnect(): Promise<void> {
    if (this.stopped) return;
    this.stopController.abort();
    const wasConnected = this.connected;
    this.connected = false;
    if (wasConnected || this.connecting) {
      await this.producer.disconnect().catch((error: unknown) => {
        this.logger.warn(`⚠️ Disconnect failed: ${errorMessage(error)}`);
      });
    }
  }

  private async connectLoop(): Promise<void> {
    while (!this.stopped) {
      try {
        await this.producer.connect();
        if (this.stopped) break;
        this.connected = true;
        this.backoff.reset();
        this.logger.log('✅ Producer connected');
        return;
      } catch (error) {
        if (this.stopped) break;
        const delay = this.backoff.next();
        this.logger.warn(
          `⚠️ Producer could not connect, retrying in ${delay}ms: ${errorMessage(error)}`,
        );
        await sleep(delay, this.stopController.signal);
      }
    }
    throw new KafkaUnavailableError('Kafka producer was stopped');
  }

  private async waitForConnection(): Promise<void> {
    if (this.connected) return;
    if (this.stopped) {
      throw new KafkaUnavailableError('Kafka producer was stopped');
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new KafkaUnavailableError(
              `Kafka is not reachable (no connection within ${this.connectTimeoutMs}ms)`,
            ),
          ),
        this.connectTimeoutMs,
      );
    });
    try {
      await Promise.race([this.connect(), timeout]);
    } finally {
      clearTimeout(timer);
    }
  }

  private lostConnection(error: unknown): boolean {
    return (
      !this.connected ||
      (error instanceof Error && error.message.includes(PRODUCER_DISCONNECTED))
    );
  }

  // A fresh producer: a kafkajs producer that was disconnected under us does not always connect cleanly again.
  private markDisconnected(): void {
    if (!this.connected) return;
    this.connected = false;
    const previous = this.producer;
    this.producer = this.newProducer();
    void previous.disconnect().catch(() => undefined);
  }

  private newProducer(): Producer {
    const producer = this.createProducer();
    producer.on(producer.events.DISCONNECT, () => {
      if (this.stopped || producer !== this.producer || !this.connected) return;
      this.logger.warn('⚠️ Producer disconnected, reconnecting');
      this.markDisconnected();
      void this.connect().catch(() => undefined);
    });
    return producer;
  }
}
