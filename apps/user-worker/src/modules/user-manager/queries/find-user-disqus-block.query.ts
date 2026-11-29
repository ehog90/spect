import type { UserDisqusBlock } from '@spect-user-worker/types/user.type';

export class FindUserDisqusBlockQuery {
  constructor(public readonly userId: string) {}
}

export type FindUserDisqusBlockResult = UserDisqusBlock | null;
