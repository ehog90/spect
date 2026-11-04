import { UserNameWithId } from '@app/types/user.type';

export class AddUser {
   static readonly type = '[User] Add User';

   constructor(public readonly user: UserNameWithId) {}
}

export class ClearUsers {
   static readonly type = '[User] Clear Users';
}
