import { IUserBasic } from './user.rest';

export interface IBulkUserRequest {
  userIds: string[];
}
export interface IBulkUserResponse {
  users: IUserBasic[];
}
