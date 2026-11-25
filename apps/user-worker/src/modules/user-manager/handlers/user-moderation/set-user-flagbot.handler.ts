import { User } from '@ehog90/spect-entities';
import { BadRequestException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { RedisCacheService } from '../../../redis-cache/services/redis-cache/redis-cache.service';
import { SetUserFlagbotCommand } from '../../commands/set-user-flagbot.command';

// The owner's profile (Regor): its flagbot status can't be changed through the API.
const OWNER_USER_ID = '278741749';

@CommandHandler(SetUserFlagbotCommand)
export class SetUserFlagbotHandler implements ICommandHandler<
  SetUserFlagbotCommand,
  User | null
> {
  constructor(
    private readonly dao: UserModerationDaoService,
    private readonly redisCacheService: RedisCacheService,
  ) {}

  async execute({
    userId,
    flagbot,
  }: SetUserFlagbotCommand): Promise<User | null> {
    if (userId === OWNER_USER_ID) {
      throw new BadRequestException(
        "Can't change flagbot status for own profile",
      );
    }
    const user = await this.dao.setFlagbot(userId, flagbot);
    // Published even when no user matched, which causes a harmless reactor reload.
    await this.redisCacheService.publishFlagbotChange(
      `${flagbot ? 'flagbot' : 'unflagbot'}:${userId}`,
    );
    return user;
  }
}
