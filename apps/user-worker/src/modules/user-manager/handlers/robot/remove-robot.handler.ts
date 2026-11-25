import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { RobotDaoService } from '../../../mongo/services/robot-dao/robot-dao.service';
import { RemoveRobotCommand } from '../../commands/remove-robot.command';

@CommandHandler(RemoveRobotCommand)
export class RemoveRobotHandler implements ICommandHandler<
  RemoveRobotCommand,
  void
> {
  constructor(private readonly dao: RobotDaoService) {}

  async execute({ apiKey }: RemoveRobotCommand): Promise<void> {
    await this.dao.removeByApiKey(apiKey);
  }
}
