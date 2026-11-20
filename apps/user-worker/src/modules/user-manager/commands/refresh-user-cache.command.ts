import { User } from '@ehog90/spect-entities';

export class RefreshUserCacheCommand {
  constructor(
    public readonly userId: string,
    public readonly user: User,
  ) {}
}
