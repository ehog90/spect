import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export class WatchedForumVisualData {
  @Prop()
  bgColor: string;

  @Prop()
  fgColor: string;

  @Prop()
  icon?: string;
}

export type WatchedForumDocument = WatchedForum & Document;

@Schema({ collection: 'watched-forums' })
export class WatchedForum {
  @Prop({ unique: true, index: true })
  disqusId: string;

  @Prop()
  name: string;

  @Prop()
  deactivated: boolean;

  /** The localizer looks for places in the comments of this forum. Missing: off. */
  @Prop()
  geolocatable?: boolean;

  @Prop({ type: WatchedForumVisualData })
  visualData?: WatchedForumVisualData;
}

export const WatchedForumSchema = SchemaFactory.createForClass(WatchedForum);
