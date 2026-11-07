import { UserStatus } from './user.rest.js';

export interface ICachedUserBenchmark {
  d: Date;
  r: number;
  l: string;
  lc: number;
  pc: number;
}

export interface ICachedUser {
  b: boolean;
  s: UserStatus;
  l: string | null;
  un: string;
  dn: string;
  a: string;
  cn: string | null;
  li: number | null;
  ls: Date;
  jd: Date;
  f?: boolean;
  u: Date;
  bm: ICachedUserBenchmark;
}
