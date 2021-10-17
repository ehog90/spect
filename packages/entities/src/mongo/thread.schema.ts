import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export type ThreadDocument = Thread & Document;

@Schema({ collection: 'threads' })
export class Thread {
  @Prop({ alias: 'tId' })
  tId: string;

  @Prop({ alias: 'cT' })
  cleanTitle: string;

  @Prop({ alias: 'ti' })
  title: string;

  @Prop({ alias: 'sL' })
  signedLink: string;

  @Prop({ alias: 'mE' })
  message: string;

  @Prop({ alias: 'l' })
  link: string;

  @Prop({ alias: 't' })
  created: Date;

  @Prop({ alias: 's' })
  slug: string;

  @Prop({ alias: 'f' })
  forumId: string;

  @Prop({ alias: 'lp' })
  lastPush: Date;

  @Prop({ alias: 'cc' })
  commentCount: number;
}

@Schema({ collection: 'threads-ttl' })
export class ThreadTtl extends Thread {}

export const ThreadSchema = SchemaFactory.createForClass(Thread);
export const ThreadTtlSchema = SchemaFactory.createForClass(ThreadTtl);
