import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type ThreadDocument = Thread & Document;

export type ThreadStat = {
  v?: number;
  c?: number;
};

/** A live streaming interval: `f` from, `t` to. */
export type ThreadStreamingTimeWindow = {
  f: Date;
  t: Date;
};

@Schema({ collection: 'threads' })
export class Thread {
  @Prop()
  tId: string;

  @Prop()
  cT: string;

  @Prop()
  ti: string;

  @Prop()
  sL: string;

  @Prop()
  me: string;

  @Prop()
  l: string;

  @Prop()
  t: Date;

  @Prop()
  s: string;

  @Prop()
  f: string;

  @Prop()
  lp: Date;

  @Prop()
  cc: number;

  /** Activity per 10-minute UTC window, keyed like `2026-11-01T14:10Z`. */
  @Prop({ type: Object })
  st: Record<string, ThreadStat>;

  /** Distinct trigrams of the lowercased title and slug, the search prefilter. */
  @Prop({ type: [String] })
  sk?: string[];

  /** When comment-broker streamed the thread live; `t` advances while the stream is open. */
  @Prop({ type: [{ _id: false, f: Date, t: Date }], default: undefined })
  sw?: ThreadStreamingTimeWindow[];
}

@Schema({ collection: 'threads-ttl' })
export class ThreadTtl extends Thread {}

export const ThreadSchema = SchemaFactory.createForClass(Thread);
export const ThreadTtlSchema = SchemaFactory.createForClass(ThreadTtl);

// Synced from the live disqus-finder-dotnet `threads` collection.
ThreadSchema.index({ tId: 1 }, { unique: true });
ThreadSchema.index({ f: 1 });
ThreadSchema.index({ t: 1 });
ThreadSchema.index({ t: -1 });
ThreadSchema.index({ sk: 1 });
