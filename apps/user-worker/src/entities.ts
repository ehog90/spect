export interface ICachedUserNames {
  un: string;
  dn: string;
}

export interface ICachedUserBenchmark {
  d: Date;
  r: number;
  l: string;
  lc: number;
  pc: number;
}

export interface ICachedUser {
  n: ICachedUserNames;
  b: ICachedUserBenchmark;
  a: string;
  cn: string | null;
  li: number | null;
  ls: Date;
  jd: Date;
}

export interface IBulkUserRequest {
  userIds: string[];
}
export interface IBulkUserResponse {
  users: ICachedUser[];
}

export interface IUserIdAndNames {
  names: ICachedUserNames;
  userId: string;
}
