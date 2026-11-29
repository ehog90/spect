import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { RemoveUserOtherNameCommand } from '../../commands/remove-user-other-name.command';

@CommandHandler(RemoveUserOtherNameCommand)
export class RemoveUserOtherNameHandler implements ICommandHandler<
  RemoveUserOtherNameCommand,
  User | null
> {
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({
    userId,
    otherName,
  }: RemoveUserOtherNameCommand): Promise<User | null> {
    return this.dao.removeOtherName(userId, otherName);
  }
}
