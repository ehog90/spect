import { UserBlockType } from '@ehog90/spect-entities';

import type { UserDisqusBlock } from '@spect-user-worker/types/user.type';

export class FindDisqusBlockedUsersQuery {
  constructor(public readonly type?: UserBlockType) {}
}

export type FindDisqusBlockedUsersResult = UserDisqusBlock[];
