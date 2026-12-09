import { User } from '@ehog90/spect-entities';
import { Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { describeDisqusBlock } from '../../../../utils/disqus-block-utils';
import { UserBlockerService } from '../../../disqus-fetcher/services/user-blocker/user-blocker.service';
import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { DisqusBlockExpiryStoreService } from '../../../redis-cache/services/disqus-block-expiry-store/disqus-block-expiry-store.service';
import { ExpireUserDisqusBlockCommand } from '../../commands/expire-user-disqus-block.command';
import { RefreshUserCacheCommand } from '../../commands/refresh-user-cache.command';

@CommandHandler(ExpireUserDisqusBlockCommand)
export class ExpireUserDisqusBlockHandler implements ICommandHandler<
  ExpireUserDisqusBlockCommand,
  User | null
> {
  private readonly logger = new Logger(ExpireUserDisqusBlockHandler.name);

  constructor(
    private readonly dao: UserModerationDaoService,
    private readonly expiryStore: DisqusBlockExpiryStoreService,
    private readonly commandBus: CommandBus,
    private readonly userBlocker: UserBlockerService,
  ) {}

  // Returns the unblocked user, or null when there was nothing to unblock.
  async execute({
    userId,
  }: ExpireUserDisqusBlockCommand): Promise<User | null> {
    const now = new Date();
    const due = await this.dao.findDisqusBlock(userId);
    const until = due?.disqusBlocked.until;
    if (until && new Date(until) <= now) {
      // Throws on failure, so the watcher retries the expiry later.
      await this.userBlocker.unblockUser(userId);
    }
    const user = await this.dao.clearExpiredDisqusBlock(userId, now);
    if (user) {
      this.logger.log(
        `⏰🔓 Disqus block of ${userId} expired, user unblocked 🎉`,
      );
      await this.commandBus.execute(new RefreshUserCacheCommand(userId, user));
      await this.expiryStore.publishChange(`disqus-unblock:${userId}`);
      return user;
    }
    await this.healSchedule(userId, now);
    return null;
  }

  // The claim was stale (re-blocked, unblocked or turned MEGA meanwhile). Re-schedule from MongoDB if a
  // later expiry exists, so a re-block that raced the claim is never left without an expiry.
  private async healSchedule(userId: string, now: Date): Promise<void> {
    const current = await this.dao.findDisqusBlock(userId);
    const until = current?.disqusBlocked.until;
    if (until && new Date(until) > now) {
      await this.expiryStore.schedule(userId, new Date(until));
      this.logger.log(
        `♻️ Stale expiry for ${userId}, re-scheduled: ${describeDisqusBlock(current.disqusBlocked)}`,
      );
      return;
    }
    this.logger.debug(
      `🤷 Nothing to unblock for ${userId}: ${current ? describeDisqusBlock(current.disqusBlocked) : 'not blocked'}`,
    );
  }
}
