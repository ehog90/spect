import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type ThreadDocument = Thread & Document;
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
}

@Schema({ collection: 'threads-ttl' })
export class ThreadTtl extends Thread {}

export const ThreadSchema = SchemaFactory.createForClass(Thread);
export const ThreadTtlSchema = SchemaFactory.createForClass(ThreadTtl);
