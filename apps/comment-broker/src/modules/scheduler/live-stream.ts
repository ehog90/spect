import { LiveRoot } from '@ehog90/spect-entities';
import { Logger } from '@nestjs/common';
import { Subject, Subscription } from 'rxjs';
import { client, connection, IUtf8Message, Message } from 'websocket';

import { LiveMessage } from './entities/live-message';

export class LiveStream {
  private static readonly headers = {
    'User-Agent':
      process.env.DISQUS_LIVE_USER_AGENT ??
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36',
    Host: 'realtime.services.disqus.com',
  };
  public subscription: Subscription;
  public client: client;
  public connection: connection;
  public lastMessage: Date = new Date();
  public working = true;
  private readonly logger = new Logger(`${LiveStream.name} ${this.threadId}`);

  constructor(
    public readonly messages: Subject<LiveMessage>,
    public readonly threadId: string,
    public readonly forumId: string,
  ) {}

  public async start() {
    this.stop();
    this.client = new client({});

    this.connection = await this.connectAsync();
  }

  private connectAsync(): Promise<connection> {
    return new Promise((resolve) => {
      this.client.on('connectFailed', () => this.connectionFailed());
      this.client.on('connect', (connection) => {
        this.working = true;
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
    this.connection?.close();
    this.working = false;
  }

  private connectionFailed() {
    this.logger.error(`Connection failed for thread: ${this.threadId}`);
    this.stop();
  }

  private connectionError(error: Error) {
    this.logger.error(
      `Connection error for thread: ${this.threadId}, error: ${error}`,
    );
    this.stop();
  }
  private connectionClosed() {
    this.logger.warn(`Connection closed for thread: ${this.threadId}`);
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
        this.messages.next({ message: messageJson, forumId: this.forumId });
      }
    } catch (error) {
      this.logger.log(`Error on message receive: ${error}`);
    }
  }
}
