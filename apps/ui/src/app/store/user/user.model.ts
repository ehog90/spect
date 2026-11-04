import { UserNameWithId } from '@app/types/user.type';

export type UserStateModel = {
   users: UserNameWithId[];
   maxUsers: number;
};
