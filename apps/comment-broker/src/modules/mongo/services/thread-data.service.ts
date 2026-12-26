import {
  Thread,
  ThreadDocument,
  ThreadStat,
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

  // Adds or extends each window (stored in `sw`), identified by its start. Threads not saved yet are
  // skipped: inserting them here would stop the processor from saving the full document.
  public async saveStreamingTimeWindows(
    windows: { threadId: string; from: Date; to: Date }[],
  ): Promise<void> {
    if (windows.length === 0) return;
    await this.threadModel.bulkWrite(
      windows.flatMap(({ threadId, from, to }) => [
        {
          updateOne: {
            filter: { tId: threadId, 'sw.f': from },
            update: { $max: { 'sw.$.t': to } },
          },
        },
        {
          updateOne: {
            filter: { tId: threadId, 'sw.f': { $ne: from } },
            update: { $push: { sw: { f: from, t: to } } },
          },
        },
      ]),
      { ordered: false },
    );
  }
}
