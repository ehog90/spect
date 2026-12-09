import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type WatchedForumDocument = WatchedForum & Document;

@Schema({ collection: 'watched-forums' })
export class WatchedForum {
  @Prop({ unique: true, index: true })
  disqusId: string;

  @Prop()
  name: string;

  @Prop()
  deactivated: boolean;
}

export const WatchedForumSchema = SchemaFactory.createForClass(WatchedForum);
