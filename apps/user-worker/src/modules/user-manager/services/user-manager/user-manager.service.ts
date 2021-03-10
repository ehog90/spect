import { Injectable, Logger } from '@nestjs/common';
import { CommentSubscriberService } from 'src/modules/redis-cache/services/comment-subscriber/comment-subscriber.service';
import { bufferTime } from 'rxjs/operators';
import { uniq } from 'lodash';
import { UserFetcherService } from 'src/modules/disqus-fetcher/services/user-fetcher/user-fetcher.service';

@Injectable()
export class UserManagerService {
  private readonly logger = new Logger(UserManagerService.name);
  constructor(
    private readonly commentSubscriber: CommentSubscriberService,
    private readonly userFetcher: UserFetcherService,
  ) {
    this.commentSubscriber.incomingUsersSubject
      .pipe(bufferTime(60_000))
      .subscribe((userIds) => this.onUserIdsReceived(uniq(userIds)));
  }

  private async onUserIdsReceived(userIds: string[]) {
    this.logger.log(`Processing userdata for users: ${userIds.join(',')}`);
    for (const userId of userIds) {
      const [status, userInfo] = await this.userFetcher.getUserInfo(userId);
    }
  }
}
