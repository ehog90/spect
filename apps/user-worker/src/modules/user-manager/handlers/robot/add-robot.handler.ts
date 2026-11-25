import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { RobotDaoService } from '../../../mongo/services/robot-dao/robot-dao.service';
import { AddRobotCommand } from '../../commands/add-robot.command';

@CommandHandler(AddRobotCommand)
export class AddRobotHandler implements ICommandHandler<AddRobotCommand, void> {
  constructor(private readonly dao: RobotDaoService) {}

  async execute({
    apiKey,
    accessToken,
    secret,
    notes,
  }: AddRobotCommand): Promise<void> {
    await this.dao.add({ apiKey, at: accessToken, secret, notes });
  }
}
