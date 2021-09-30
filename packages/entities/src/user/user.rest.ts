export type UserStatus = 'DELETED' | 'ALIVE';

export interface IUserName {
  displayName: string;
  userName: string;
}

export interface IUserBenchmark {
  at: Date | string;
  reputation?: number;
  label?: string;
  likes?: number;
  posts?: number;
}

export interface IUserBasic {
  userId: string;
  blocked: boolean;
  lastKnownNames: IUserName;
  label: null | string;
  customName: null | string;
  about: null | string;
  joinDate: Date | string;
  lastSeen: Date | string;
  status: UserStatus;
  updated: Date | string;
  flagbot?: boolean;
  lifeIndex: number;
  benchmark: IUserBenchmark;
}
