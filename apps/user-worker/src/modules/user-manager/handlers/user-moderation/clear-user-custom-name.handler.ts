import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { ClearUserCustomNameCommand } from '../../commands/clear-user-custom-name.command';

@CommandHandler(ClearUserCustomNameCommand)
export class ClearUserCustomNameHandler
  implements ICommandHandler<ClearUserCustomNameCommand, User | null>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({ userId }: ClearUserCustomNameCommand): Promise<User | null> {
    return this.dao.clearCustomName(userId);
  }
}
