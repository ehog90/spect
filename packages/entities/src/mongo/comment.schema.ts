import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CommentDocument = Comment & Document;

export class CommentBodyEntity {
  @Prop()
  disqusId: string;

  @Prop()
  time: Date;
}

@Schema({ collection: 'comments-all' })
export class Comment {
  @Prop()
  comment: CommentBodyEntity;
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
