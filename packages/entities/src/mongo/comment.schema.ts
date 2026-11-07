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
