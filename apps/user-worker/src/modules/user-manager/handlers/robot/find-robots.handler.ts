import { Robot } from '@ehog90/spect-entities';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { RobotDaoService } from '../../../mongo/services/robot-dao/robot-dao.service';
import { FindRobotsQuery } from '../../queries/find-robots.query';

@QueryHandler(FindRobotsQuery)
export class FindRobotsHandler implements IQueryHandler<
  FindRobotsQuery,
  Robot[]
> {
  constructor(private readonly dao: RobotDaoService) {}

  async execute(): Promise<Robot[]> {
    return this.dao.findAll();
  }
}
