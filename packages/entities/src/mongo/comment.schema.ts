import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type CommentDocument = Comment & Document;

export class CommentBody {
  @Prop()
  disqusId: string;

  @Prop()
  time: Date;
}

@Schema({ collection: 'comments-ttl' })
export class Comment {
  @Prop()
  comment: CommentBody;
}

export const CommentTtlSchema = SchemaFactory.createForClass(Comment);
