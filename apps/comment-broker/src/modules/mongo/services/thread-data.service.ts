import {
  Thread,
  ThreadDocument,
  ThreadStat,
  ThreadStreamingTimeWindow,
} from '@ehog90/spect-entities';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

@Injectable()
export class ThreadDataService {
  constructor(
    @InjectModel(Thread.name)
    private readonly threadModel: Model<ThreadDocument>,
  ) {}

  // Per-thread activity buckets (`st`), keyed by thread ID. Threads without stats are omitted.
  public async getThreadStats(
    threadIds: string[],
  ): Promise<Map<string, Record<string, ThreadStat>>> {
    const result = new Map<string, Record<string, ThreadStat>>();
    if (threadIds.length === 0) return result;
    const threads = await this.threadModel
      .find({ tId: { $in: threadIds } })
      .select({ tId: 1, st: 1 })
      .lean();
    for (const thread of threads) {
      if (thread.st) result.set(thread.tId, thread.st);
    }
    return result;
  }

  // Adds or extends each window, identified by its `from`. Threads not saved yet are skipped: inserting
  // them here would stop the processor from saving the full document.
  public async saveStreamingTimeWindows(
    windows: (ThreadStreamingTimeWindow & { threadId: string })[],
  ): Promise<void> {
    if (windows.length === 0) return;
    await this.threadModel.bulkWrite(
      windows.flatMap(({ threadId, from, to }) => [
        {
          updateOne: {
            filter: { tId: threadId, 'streamingTimeWindows.from': from },
            update: { $max: { 'streamingTimeWindows.$.to': to } },
          },
        },
        {
          updateOne: {
            filter: {
              tId: threadId,
              'streamingTimeWindows.from': { $ne: from },
            },
            update: { $push: { streamingTimeWindows: { from, to } } },
          },
        },
      ]),
      { ordered: false },
    );
  }
}
