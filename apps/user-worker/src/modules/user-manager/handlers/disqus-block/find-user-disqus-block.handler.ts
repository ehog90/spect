import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import {
  FindUserDisqusBlockQuery,
  FindUserDisqusBlockResult,
} from '../../queries/find-user-disqus-block.query';

@QueryHandler(FindUserDisqusBlockQuery)
export class FindUserDisqusBlockHandler implements IQueryHandler<
  FindUserDisqusBlockQuery,
  FindUserDisqusBlockResult
> {
  constructor(private readonly dao: UserModerationDaoService) {}

  execute({
    userId,
  }: FindUserDisqusBlockQuery): Promise<FindUserDisqusBlockResult> {
    return this.dao.findDisqusBlock(userId);
  }
}
