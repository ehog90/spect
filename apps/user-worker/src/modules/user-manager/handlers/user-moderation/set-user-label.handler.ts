import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { SetUserLabelCommand } from '../../commands/set-user-label.command';

@CommandHandler(SetUserLabelCommand)
export class SetUserLabelHandler
  implements ICommandHandler<SetUserLabelCommand, User | null>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({ userId, label }: SetUserLabelCommand): Promise<User | null> {
    return this.dao.setLabel(userId, label);
  }
}
