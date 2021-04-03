import { LiveStream } from './live-stream';
import { difference } from 'lodash';

export class LiveStreamStore {
  // #region Properties (1)

  private liveStreams: { [key: string]: LiveStream };

  // #endregion Properties (1)

  // #region Constructors (1)

  constructor() {
    this.liveStreams = {};
  }

  // #endregion Constructors (1)

  // #region Public Accessors (1)

  public get store() {
    return Object.keys(this.liveStreams).map((key) => {
      const stream = this.liveStreams[key];
      return {
        threadId: key,
        forum: stream.forumId,
        lastMessage: stream.lastMessage,
      };
    });
  }

  // #endregion Public Accessors (1)

  // #region Public Methods (8)

  public addStream(liveStream: LiveStream) {
    this.killStreamIfExists(liveStream.threadId);
    if (!this.isInStore(liveStream.threadId)) {
      this.liveStreams[liveStream.threadId] = liveStream;
    }
  }

  public addStreams(liveStreams: LiveStream[]) {
    for (let liveStream of liveStreams) {
      this.addStream(liveStream);
    }
  }

  public getNewStreamIds(streamIds: string[]): string[] {
    return difference(streamIds, Object.keys(this.liveStreams));
  }

  public getTimeoutedStreamIds(streamIds: string[]): string[] {
    return difference(Object.keys(this.liveStreams), streamIds);
  }

  public isInStore(streamId: string) {
    return !!this.liveStreams[streamId];
  }

  public killNonWorkingStreams() {
    for (let liveStreamId of Object.keys(this.liveStreams)) {
      if (!this.liveStreams[liveStreamId].working) {
        this.killStreamIfExists(liveStreamId);
      }
    }
  }

  public killStreamIfExists(streamId: string) {
    if (this.isInStore(streamId)) {
      this.liveStreams[streamId].stop();
      delete this.liveStreams[streamId];
    }
  }

  public killStreams(liveStreamIds: string[]) {
    for (let liveStreamId of liveStreamIds) {
      this.killStreamIfExists(liveStreamId);
    }
  }

  // #endregion Public Methods (8)
}
