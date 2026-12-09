import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import {
  FindDisqusBlockedUsersQuery,
  FindDisqusBlockedUsersResult,
} from '../../queries/find-disqus-blocked-users.query';

@QueryHandler(FindDisqusBlockedUsersQuery)
export class FindDisqusBlockedUsersHandler implements IQueryHandler<
  FindDisqusBlockedUsersQuery,
  FindDisqusBlockedUsersResult
> {
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({
    type,
  }: FindDisqusBlockedUsersQuery): Promise<FindDisqusBlockedUsersResult> {
    return this.dao.findDisqusBlockedUsers(type);
  }
}
