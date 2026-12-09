import { User } from '@ehog90/spect-entities';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import {
  FindFlagbottedUsersQuery,
  FindFlagbottedUsersResult,
} from '../../queries/find-flagbotted-users.query';

@QueryHandler(FindFlagbottedUsersQuery)
export class FindFlagbottedUsersHandler implements IQueryHandler<
  FindFlagbottedUsersQuery,
  FindFlagbottedUsersResult
> {
  constructor(private readonly dao: UserModerationDaoService) {}

  async execute(): Promise<FindFlagbottedUsersResult> {
    return this.dao.findFlagbottedUserIds();
  }
}
