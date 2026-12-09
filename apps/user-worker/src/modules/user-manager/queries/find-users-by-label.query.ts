import { User } from '@ehog90/spect-entities';

import { UserSections } from '../../mongo/services/user-moderation-dao/user-moderation-dao.service';

export class FindUsersByLabelQuery {
  constructor(
    public readonly label: string,
    public readonly sections: UserSections,
    public readonly excludedUserId?: string,
  ) {}
}

export type FindUsersByLabelResult = User[];
