import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CommentDocument = Comment & Document;

export class CommentBodyEntity {
  @Prop()
  disqusId: string;

  @Prop()
  time: Date;
}

@Schema({ collection: 'comments-ttl' })
export class Comment {
  @Prop()
  comment: CommentBodyEntity;
}

export const CommentTtlSchema = SchemaFactory.createForClass(Comment);
