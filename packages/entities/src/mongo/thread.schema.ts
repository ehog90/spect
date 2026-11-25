import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type ThreadDocument = Thread & Document;

export type ThreadStat = {
  v?: number;
  c?: number;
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

  @Prop({ type: Object })
  st: Record<string, ThreadStat>;
}

@Schema({ collection: 'threads-ttl' })
export class ThreadTtl extends Thread {}

export const ThreadSchema = SchemaFactory.createForClass(Thread);
export const ThreadTtlSchema = SchemaFactory.createForClass(ThreadTtl);

// Synced from the live disqus-finder-dotnet `threads` collection.
// NOTE: `sk` is indexed on the live collection but is not a declared field.
ThreadSchema.index({ tId: 1 }, { unique: true });
ThreadSchema.index({ f: 1 });
ThreadSchema.index({ t: 1 });
ThreadSchema.index({ t: -1 });
ThreadSchema.index({ sk: 1 });
