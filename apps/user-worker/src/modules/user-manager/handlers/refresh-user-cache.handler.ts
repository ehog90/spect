import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { RedisCacheService } from '../../redis-cache/services/redis-cache/redis-cache.service';
import { RefreshUserCacheCommand } from '../commands/refresh-user-cache.command';

@CommandHandler(RefreshUserCacheCommand)
export class RefreshUserCacheHandler implements ICommandHandler<
  RefreshUserCacheCommand,
  string | null
> {
  constructor(private readonly redisCacheService: RedisCacheService) {}

  async execute({
    userId,
    user,
  }: RefreshUserCacheCommand): Promise<string | null> {
    return this.redisCacheService.updateUser(userId, user);
  }
}
