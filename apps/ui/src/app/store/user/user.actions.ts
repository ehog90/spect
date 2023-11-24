import { IUserNameWithId } from '@app/interfaces';

export class AddUser {
   static readonly type = '[User] Add User';

   constructor(public readonly user: IUserNameWithId) {}
}

export class ClearUsers {
   static readonly type = '[User] Clear Users';
}
