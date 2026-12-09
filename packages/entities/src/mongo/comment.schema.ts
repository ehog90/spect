import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CommentDocument = Comment & Document;

export class CommentAuthorEntity {
  @Prop()
  username: string;

  @Prop()
  displayName: string;

  @Prop()
  userId: string;
}

export class CommentMessageEntity {
  @Prop()
  raw: string;

  @Prop()
  formatted: string;

  @Prop()
  hash: string;
}

export class CommentBodyEntity {
  @Prop()
  disqusId: string;

  @Prop()
  time: Date;

  @Prop({ type: CommentMessageEntity })
  message?: CommentMessageEntity;

  @Prop({ type: CommentAuthorEntity })
  author?: CommentAuthorEntity;
}

export class CommentThreadEntity {
  @Prop()
  threadId: string;

  @Prop()
  name: string;

  @Prop()
  link: string;

  @Prop()
  created?: Date;

  @Prop()
  slug?: string;
}

/** Media found in a comment that was not saved (yet). */
export class LegacyMediaEntity {
  /** Provider name. */
  @Prop()
  prN?: string;

  /** Resolved URL. */
  @Prop()
  rUrl?: string;

  /** Thumbnail URL. */
  @Prop()
  tUrl?: string;

  /** Disqus media type. */
  @Prop()
  dMt?: string;

  @Prop()
  id?: string;

  @Prop()
  title?: string;
}

/** A saved image of a comment (also the documents of `saved-media-comments`). */
export class SavedMediaEntity {
  @Prop()
  name: string;

  /** Path in the media store. */
  @Prop()
  p: string;

  /** Checksum. */
  @Prop()
  cks?: string;

  /** Version. */
  @Prop()
  v?: number;

  /** Last forum. */
  @Prop()
  lf?: string;

  @Prop({ type: LegacyMediaEntity })
  mediaInfo?: LegacyMediaEntity;

  /** Last time. */
  @Prop()
  lt?: Date;

  @Prop()
  ext?: string;

  @Prop()
  anim?: boolean;

  @Prop({ type: CommentAuthorEntity })
  author?: CommentAuthorEntity;

  @Prop()
  size?: number;

  /** Users who posted this image. */
  @Prop({ type: [String] })
  up?: string[];
}

export class CommentVotesEntity {
  @Prop({ type: [String] })
  up?: string[];

  @Prop({ type: [String] })
  down?: string[];
}

@Schema({ collection: 'comments-all' })
export class Comment {
  @Prop()
  forum?: string;

  /** Parent comment ID. */
  @Prop()
  p?: string;

  @Prop({ type: CommentBodyEntity })
  comment: CommentBodyEntity;

  @Prop({ type: CommentThreadEntity })
  thread?: CommentThreadEntity;

  @Prop({ type: [LegacyMediaEntity] })
  nsMedia?: LegacyMediaEntity[];

  @Prop({ type: [SavedMediaEntity] })
  images?: SavedMediaEntity[];

  @Prop({ type: CommentVotesEntity })
  votes?: CommentVotesEntity;
}

export const CommentSchema = SchemaFactory.createForClass(Comment);

// Synced from the live disqus-finder-dotnet `comments-all` collection.
CommentSchema.index({ 'comment.disqusId': 1 }, { unique: true });
CommentSchema.index({ 'comment.author.userId': 1 });
CommentSchema.index({ 'comment.time': -1 });
CommentSchema.index({
  'thread.threadId': 1,
  p: 1,
  'comment.time': -1,
  'comment.disqusId': -1,
});
CommentSchema.index({ 'comment.author.userId': 1, 'comment.time': -1 });
CommentSchema.index({
  'comment.author.userId': 1,
  'comment.time': -1,
  'comment.disqusId': -1,
});

/** Comments mentioning the regor keywords: the same documents as `comments-all`, in their own collection. */
@Schema({ collection: 'regorings' })
export class Regoring extends Comment {}

export type RegoringDocument = Regoring & Document;

export const RegoringSchema = SchemaFactory.createForClass(Regoring);
