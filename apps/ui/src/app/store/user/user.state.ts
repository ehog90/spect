import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import * as userActions from './user.actions';
import { insertItem, patch, removeItem } from '@ngxs/store/operators';
import { UserStateModel } from './user.model';

@State<UserStateModel>({
   name: 'user',
   defaults: {
      users: [],
      maxUsers: 50,
   },
})
@Injectable()
export class UserState {
   @Selector([UserState])
   static getUsers(state: UserStateModel) {
      return state.users;
   }

   @Action(userActions.AddUser)
   addUser({ setState, getState }: StateContext<UserStateModel>, { user }: userActions.AddUser) {
      const { users, maxUsers } = getState();
      const existing = users.find((u) => u.userId === user.userId);
      if (existing) {
         setState(
            patch<UserStateModel>({
               users: removeItem((u) => u.userId == user.userId),
            }),
         );
      }
      if (users.length == maxUsers) {
         setState(
            patch<UserStateModel>({
               users: removeItem(maxUsers - 1),
            }),
         );
      }
      setState(
         patch<UserStateModel>({
            users: insertItem(user, 0),
         }),
      );
   }

   @Action(userActions.ClearUsers)
   clearUsers({ patchState }: StateContext<UserStateModel>) {
      patchState({ users: [] });
   }
}
