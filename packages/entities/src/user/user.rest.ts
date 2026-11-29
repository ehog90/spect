export type UserStatus = 'DELETED' | 'ALIVE';

/**
 * Block levels:
 * - SMALL  (kisblokk):   1 day
 * - MEDIUM (középblokk): 1 week
 * - LARGE  (nagyblokk):  1 month
 * - MEGA   (megablokk):  indefinite
 */
export type UserBlockType = 'SMALL' | 'MEDIUM' | 'LARGE' | 'MEGA';

export const USER_BLOCK_TYPES: readonly UserBlockType[] = ['SMALL', 'MEDIUM', 'LARGE', 'MEGA'];

/**
 * Returns the expiry of a block of the given type started at `from`,
 * or `null` for an indefinite (MEGA) block.
 */
export function getUserBlockExpiry(type: UserBlockType, from: Date = new Date()): Date | null {
  const until = new Date(from.getTime());
  switch (type) {
    case 'SMALL':
      until.setUTCDate(until.getUTCDate() + 1);
      return until;
    case 'MEDIUM':
      until.setUTCDate(until.getUTCDate() + 7);
      return until;
    case 'LARGE':
      until.setUTCMonth(until.getUTCMonth() + 1);
      return until;
    case 'MEGA':
      return null;
  }
}

export interface IUserBlock {
  type: UserBlockType;
  since: Date | string;
  /** `null` for an indefinite (MEGA) block. */
  until: Date | string | null;
}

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
  /** Active tiered Disqus block, if any. */
  disqusBlocked?: IUserBlock | null;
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
