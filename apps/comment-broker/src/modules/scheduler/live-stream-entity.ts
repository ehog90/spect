import { Logger } from '@nestjs/common';
import { Subject, Subscription } from 'rxjs';
import { LiveRoot } from 'src/interfaces/live/live-root';
import { client, connection, IMessage } from 'websocket';
import { LiveMessage } from './entities/live-message';

export class LiveStreamEntity {
  private static readonly headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.190 Safari/537.36',
    Host: 'realtime.services.disqus.com',
  };
  private readonly logger = new Logger(LiveStreamEntity.name);
  public subscription: Subscription;
  public client: client;
  public connection: connection;
  public lastMessage: Date = new Date();
  public working = true;
  public messages = new Subject<LiveMessage>();

  constructor(
    public readonly threadId: string,
    public readonly forumId: string,
  ) {}

  public start() {
    this.client = new client({});
    this.client.on('connectFailed', () => this.connectionFailed());
    this.client.on('connect', (connection) => {
      this.connection = connection;
      connection.on('error', (error) => this.connectionError(error));
      connection.on('close', () => this.connectionClosed());
      connection.on('message', (message) => this.messageReceived(message));
    });
    this.client.connect(
      `ws://realtime.services.disqus.com/ws/2/thread/${this.threadId}?`,
      undefined,
      'http://disqus.com',
      LiveStreamEntity.headers,
    );
  }

  public stop() {
    this.connection?.close();
    this.working = false;
    this.messages.complete();
  }

  private connectionFailed() {
    this.logger.error(`Connection failed for thread: ${this.threadId}`);
    this.working = false;
    this.messages.complete();
  }

  private connectionError(error: Error) {
    this.logger.error(
      `Connection error for thread: ${this.threadId}, error: ${error}`,
    );
    this.working = false;
    this.messages.complete();
  }
  private connectionClosed() {
    this.logger.warn(`Connection closed for thread: ${this.threadId}`);
    this.working = false;
    this.messages.complete();
  }

  private messageReceived(message: IMessage) {
    try {
      const messageJson = JSON.parse(message.utf8Data) as LiveRoot;
      this.lastMessage = new Date();
      this.messages.next({ message: messageJson, forumId: this.forumId });
    } catch (error) {
      this.logger.log(`Error on message receive: ${error}`);
    }
  }
}
