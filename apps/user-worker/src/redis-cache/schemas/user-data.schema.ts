import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

@Schema()
export class UserNames {
  @Prop({ path: 'd' })
  displayName: string;

  @Prop({ path: 'u' })
  userName: string;
}

@Schema({ collection: 'users' })
export class UserData {
  @Prop({ path: 'userId' })
  userId: string;

  @Prop({ path: 'kw' })
  kw: string[];

  @Prop({ path: 'about' })
  about: string;

  @Prop({ path: 'names', type: UserNames })
  names: UserNames;
}

export const UserDataSchema = SchemaFactory.createForClass(UserData);
export type UserDataDocument = UserData & Document;
