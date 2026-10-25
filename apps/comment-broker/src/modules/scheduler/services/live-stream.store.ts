import { RedisCachedThread } from '@ehog90/spect-entities';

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

  public get size() {
    return Object.keys(this.store).length;
  }

  public getStreams(): LiveStream[] {
    return Object.values(this.store);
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

  public removeOutdatedStreams(activeThreadIds: string[]): string[] {
    const activeThreadIdSet = new Set(activeThreadIds);
    const idsToDelete: string[] = [];
    for (const idInStore in this.store) {
      if (!activeThreadIdSet.has(idInStore)) {
        idsToDelete.push(idInStore);
      }
    }
    for (const idToDelete of idsToDelete) {
      this.removeStream(idToDelete);
    }
    return idsToDelete;
  }

  public removeNonWorkingThreads(): string[] {
    const idsToDelete: string[] = [];
    for (const idInStore in this.store) {
      const stream = this.store[idInStore];
      stream.checkIdle();
      if (!stream.working) {
        idsToDelete.push(idInStore);
      }
    }
    for (const idToDelete of idsToDelete) {
      this.removeStream(idToDelete);
    }
    return idsToDelete;
  }

  public getNewStreams(
    activeThreadIds: RedisCachedThread[],
  ): RedisCachedThread[] {
    const newThreads: RedisCachedThread[] = [];
    for (const idInNew of activeThreadIds) {
      const exists = !!this.store[idInNew.threadId];
      if (!exists) {
        newThreads.push(idInNew);
      }
    }
    return newThreads;
  }

  public cleanStore() {
    for (const key of Object.keys(this.store)) {
      this.removeStream(key);
    }
  }
}
