import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { ClearUserLabelCommand } from '../../commands/clear-user-label.command';

@CommandHandler(ClearUserLabelCommand)
export class ClearUserLabelHandler
  implements ICommandHandler<ClearUserLabelCommand, User | null>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({ userId }: ClearUserLabelCommand): Promise<User | null> {
    return this.dao.clearLabel(userId);
  }
}
