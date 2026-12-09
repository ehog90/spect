import { User } from '@ehog90/spect-entities';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { AddUserOtherNameCommand } from '../../commands/add-user-other-name.command';

@CommandHandler(AddUserOtherNameCommand)
export class AddUserOtherNameHandler implements ICommandHandler<
  AddUserOtherNameCommand,
  User | null
> {
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({
    userId,
    otherName,
  }: AddUserOtherNameCommand): Promise<User | null> {
    return this.dao.addOtherName(userId, otherName);
  }
}
