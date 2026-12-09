import { User } from '@ehog90/spect-entities';
import { BadRequestException } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { SetUserBlockedCommand } from '../../commands/set-user-blocked.command';

// The owner's profile: its block status can't be changed through the API.
const OWNER_USER_ID = '278741749';

@CommandHandler(SetUserBlockedCommand)
export class SetUserBlockedHandler
  implements ICommandHandler<SetUserBlockedCommand, User | null>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({ userId, blocked }: SetUserBlockedCommand): Promise<User | null> {
    if (userId === OWNER_USER_ID) {
      throw new BadRequestException(
        "Can't change watch/block status for own profile",
      );
    }
    return this.dao.setBlocked(userId, blocked);
  }
}
