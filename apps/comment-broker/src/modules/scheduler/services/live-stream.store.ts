import { CachedThread } from 'src/modules/redis-cache/entities/thread';
import { LiveStream } from '../live-stream';

export class LiveStreamStore {
  private readonly store: { [key: string]: LiveStream };

  public get streamInfo() {
    return Object.keys(this.store).map((k) => {
      const stream = this.store[k];
      return {
        threadId: stream.threadId,
        forum: stream.forumId,
        lastMessage: stream.lastMessage,
      };
    });
  }

  constructor() {
    this.store = {};
  }

  public isStreamInStore(threadId: string) {
    return !!this.store[threadId];
  }

  public removeStream(threadId: string) {
    if (this.isStreamInStore(threadId)) {
      this.store[threadId].stop();
      delete this.store[threadId];
    }
  }

  public upsertStream(stream: LiveStream) {
    this.removeStream(stream.threadId);
    this.store[stream.threadId] = stream;
  }

  public addStream(stream: LiveStream) {
    if (!this.isStreamInStore(stream.threadId)) {
      this.store[stream.threadId] = stream;
    } else {
      stream.stop();
    }
  }
  public addStreams(streams: LiveStream[]) {
    for (let stream of streams) {
      this.addStream(stream);
    }
  }

  public removeOutdatedStreams(activeThreadIds: string[]): string[] {
    const idsToDelete: string[] = [];
    for (let idInStore in this.store) {
      const exists = activeThreadIds.indexOf(idInStore) > -1;
      if (!exists) {
        idsToDelete.push(idInStore);
      }
    }
    for (let idToDelete of idsToDelete) {
      this.removeStream(idToDelete);
    }
    return idsToDelete;
  }

  public removeNonWorkingThreads(): string[] {
    const idsToDelete: string[] = [];
    for (let idInStore in this.store) {
      const working = this.store[idInStore].working;
      if (!working) {
        idsToDelete.push(idInStore);
      }
    }
    for (let idToDelete of idsToDelete) {
      this.removeStream(idToDelete);
    }
    return idsToDelete;
  }

  public getNewStreams(activeThreadIds: CachedThread[]): CachedThread[] {
    const newThreads: CachedThread[] = [];
    for (let idInNew of activeThreadIds) {
      const exists = !!this.store[idInNew.threadId];
      if (!exists) {
        newThreads.push(idInNew);
      }
    }
    return newThreads;
  }

  public cleanStore() {
    for (let key of Object.keys(this.store)) {
      this.removeStream(key);
    }
  }
}
