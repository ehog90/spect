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

/** The steps of spect-ai-pipeline, each switched on per forum in `WatchedForum.aiPipeline`. */
export const AI_PIPELINE_STEPS = ['geolocation'] as const;

export type AiPipelineStepName = (typeof AI_PIPELINE_STEPS)[number];

/** Which steps of spect-ai-pipeline run on the forum's comments. A missing step is off. */
export class AiPipelineFlags {
  /** Finds the places named in the comments and geocodes them (`Comment.geo`). */
  @Prop()
  geolocation?: boolean;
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

  /** The spect-ai-pipeline steps switched on for this forum. Missing: all off. */
  @Prop({ type: AiPipelineFlags })
  aiPipeline?: AiPipelineFlags;

  @Prop({ type: WatchedForumVisualData })
  visualData?: WatchedForumVisualData;
}

export const WatchedForumSchema = SchemaFactory.createForClass(WatchedForum);
