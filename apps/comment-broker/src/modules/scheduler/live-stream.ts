import { Logger } from '@nestjs/common';
import { Subject, Subscription } from 'rxjs';
import { LiveRoot } from 'src/interfaces/live/live-root';
import { client, connection, IMessage } from 'websocket';
import { LiveMessage } from './entities/live-message';
import { random } from 'lodash';
import { hours, minutes } from 'src/utils/time';

export class LiveStream {
  private static readonly reconnectInterval = hours(1, 'MS');
  private static readonly headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.190 Safari/537.36',
    Host: 'realtime.services.disqus.com',
  };
  public subscription: Subscription;
  public client: client;
  public connection: connection;
  public lastMessage: Date = new Date();
  public working = true;
  private reconnectTimer: NodeJS.Timeout;
  private readonly logger = new Logger(`${LiveStream.name} ${this.threadId}`);

  constructor(
    public readonly messages: Subject<LiveMessage>,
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
    this.connect();
  }

  public connect() {
    this.client.connect(
      `ws://realtime.services.disqus.com/ws/2/thread/${this.threadId}?`,
      undefined,
      'http://disqus.com',
      LiveStream.headers,
    );
    this.initializeTimer();
    this.working = true;
  }

  public initializeTimer() {
    const reconnectTime =
      LiveStream.reconnectInterval + random(0, minutes(15, 'MS'));
    this.logger.log(
      `Timeout for this thread is ${reconnectTime / 1000} seconds`,
    );
    this.reconnectTimer = setInterval(async () => {
      this.connection?.close();
      this.connect();
    }, reconnectTime);
  }

  public stop() {
    clearInterval(this.reconnectTimer);
    this.connection?.close();
    this.working = false;
  }

  private connectionFailed() {
    this.logger.error(`Connection failed for thread: ${this.threadId}`);
    this.working = false;
  }

  private connectionError(error: Error) {
    this.logger.error(
      `Connection error for thread: ${this.threadId}, error: ${error}`,
    );
    this.working = false;
  }
  private connectionClosed() {
    this.logger.warn(`Connection closed for thread: ${this.threadId}`);
    this.working = false;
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
