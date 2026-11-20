import { User } from '@ehog90/spect-entities';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import {
  FindUsersByLabelQuery,
  FindUsersByLabelResult,
} from '../../queries/find-users-by-label.query';

@QueryHandler(FindUsersByLabelQuery)
export class FindUsersByLabelHandler
  implements IQueryHandler<FindUsersByLabelQuery, FindUsersByLabelResult>
{
  constructor(private readonly dao: UserModerationDaoService) {}

  async execute({
    label,
    sections,
    excludedUserId,
  }: FindUsersByLabelQuery): Promise<User[]> {
    const users = await this.dao.findByLabel(label, sections);
    return users.filter((user) => user.userId !== excludedUserId);
  }
}
