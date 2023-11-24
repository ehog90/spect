import { IUserNameWithId } from '@app/interfaces';

export type UserStateModel = {
   users: IUserNameWithId[];
   maxUsers: number;
};
