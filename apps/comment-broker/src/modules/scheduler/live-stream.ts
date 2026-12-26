import { LiveRoot } from '@ehog90/spect-entities';
import { Logger } from '@nestjs/common';
import { Subject } from 'rxjs';
import { client, connection, IUtf8Message, Message } from 'websocket';

import { LiveMessage } from './entities/live-message';

export class LiveStream {
  private static readonly headers = {
    'User-Agent':
      process.env.DISQUS_LIVE_USER_AGENT ??
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
    Host: 'realtime.services.disqus.com',
  };
  private static readonly connectTimeoutMs = 15_000;
  // reconnect if no message (including keep-alives) arrives for this long
  private static readonly idleTimeoutMs = 24 * 60 * 60 * 1000;
  public client: client;
  public connection: connection;
  public lastMessage: Date = new Date();
  public working = false;
  public connectedAt?: Date;
  public disconnectedAt?: Date;
  private readonly logger = new Logger(`${LiveStream.name} ${this.threadId}`);
  private get threadLabel() {
    return `thread ${this.threadId} (slug: ${this.slug ?? 'unknown'})`;
  }

  constructor(
    public readonly messages: Subject<LiveMessage>,
    public readonly threadId: string,
    public readonly forumId: string,
    public readonly slug?: string,
    public readonly createdAt?: number,
  ) {}

  public async start() {
    this.stop();
    this.client = new client({});

    this.connection = await this.connectAsync();
  }

  private connectAsync(): Promise<connection> {
    return new Promise((resolve, reject) => {
      const client = this.client;
      let settled = false;

      const timeout = setTimeout(() => {
        if (settled) return;
        settled = true;
        client.removeAllListeners();
        client.abort();
        const error = new Error(`Connection timed out for ${this.threadLabel}`);
        this.logger.error(`❌ ${error.message}`);
        reject(error);
      }, LiveStream.connectTimeoutMs);

      client.on('connectFailed', (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        client.removeAllListeners();
        this.logger.error(
          `❌ Connection failed for ${this.threadLabel}, error: ${error}`,
        );
        reject(error);
      });
      client.on('connect', (connection) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        this.working = true;
        this.lastMessage = new Date();
        this.connectedAt = new Date();
        this.logger.log(`✅ Connected to live stream for ${this.threadLabel}`);
        connection.on('error', (error) => this.connectionError(error));
        connection.on('close', () => this.connectionClosed());
        connection.on('message', (message) => this.messageReceived(message));
        resolve(connection);
      });
      this.connect();
    });
  }

  public connect() {
    this.client.connect(
      `ws://realtime.services.disqus.com/ws/2/thread/${this.threadId}?`,
      undefined,
      'http://disqus.com',
      LiveStream.headers,
    );
  }

  public stop() {
    this.connection?.removeAllListeners();
    this.connection?.close();
    if (this.working) this.disconnectedAt = new Date();
    this.working = false;
  }

  public checkIdle() {
    const idleMs = Date.now() - this.lastMessage.getTime();
    if (idleMs > LiveStream.idleTimeoutMs) {
      this.logger.warn(
        `⏳ No data received for ${idleMs}ms on ${this.threadLabel}, marking stream inactive`,
      );
      this.stop();
      return true;
    }
    return false;
  }

  private connectionError(error: Error) {
    this.logger.error(
      `❌ Connection error for ${this.threadLabel}, error: ${error}`,
    );
    this.stop();
  }
  private connectionClosed() {
    this.logger.warn(`🔌 Connection closed for ${this.threadLabel}`);
    this.stop();
  }

  private isUtf8Message(message: Message): message is IUtf8Message {
    return (message as IUtf8Message).utf8Data !== undefined;
  }

  private messageReceived(message: Message) {
    try {
      if (this.isUtf8Message(message)) {
        const messageJson = JSON.parse(message.utf8Data) as LiveRoot;
        this.lastMessage = new Date();
        this.messages.next({
          message: messageJson,
          forumId: this.forumId,
          threadId: this.threadId,
          slug: this.slug,
        });
      }
    } catch (error) {
      this.logger.warn(`⚠️ Error on message receive: ${error}`);
    }
  }
}
