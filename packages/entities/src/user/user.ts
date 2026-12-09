import { IUserBasic } from './user.rest.js';

export interface IBulkUserRequest {
  userIds: string[];
}
export interface IBulkUserResponse {
  users: IUserBasic[];
}
