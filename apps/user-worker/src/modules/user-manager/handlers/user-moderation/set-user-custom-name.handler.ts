import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { SetUserCustomNameCommand } from '../../commands/set-user-custom-name.command';

@CommandHandler(SetUserCustomNameCommand)
export class SetUserCustomNameHandler
  implements ICommandHandler<SetUserCustomNameCommand, User | null>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({
    userId,
    customName,
  }: SetUserCustomNameCommand): Promise<User | null> {
    return this.dao.setCustomName(userId, customName);
  }
}
