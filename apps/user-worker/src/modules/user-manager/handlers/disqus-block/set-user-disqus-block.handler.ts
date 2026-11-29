import { getUserBlockExpiry, User } from '@ehog90/spect-entities';
import { BadRequestException, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import type { DisqusBlock } from '@spect-user-worker/types/user.type';
import { describeDisqusBlock } from '../../../../utils/disqus-block-utils';
import { UserBlockerService } from '../../../disqus-fetcher/services/user-blocker/user-blocker.service';
import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { DisqusBlockExpiryStoreService } from '../../../redis-cache/services/disqus-block-expiry-store/disqus-block-expiry-store.service';
import { SetUserDisqusBlockCommand } from '../../commands/set-user-disqus-block.command';

// The owner's profile: it can't be Disqus-blocked through the API.
const OWNER_USER_ID = '278741749';

@CommandHandler(SetUserDisqusBlockCommand)
export class SetUserDisqusBlockHandler implements ICommandHandler<
  SetUserDisqusBlockCommand,
  User | null
> {
  private readonly logger = new Logger(SetUserDisqusBlockHandler.name);

  constructor(
    private readonly dao: UserModerationDaoService,
    private readonly expiryStore: DisqusBlockExpiryStoreService,
    private readonly userBlocker: UserBlockerService,
  ) {}

  async execute({
    userId,
    type,
  }: SetUserDisqusBlockCommand): Promise<User | null> {
    if (userId === OWNER_USER_ID) {
      this.logger.warn(`🚫 Refused to Disqus-block the owner's profile`);
      throw new BadRequestException("Can't Disqus-block own profile");
    }
    // Disqus first: if it fails, nothing is stored and the caller sees the error.
    await this.userBlocker.blockUser(userId);
    const since = new Date();
    const block: DisqusBlock = {
      type,
      since,
      until: getUserBlockExpiry(type, since),
    };
    const user = await this.dao.setDisqusBlock(userId, block);
    if (!user) {
      this.logger.warn(`👻 Disqus block skipped: user ${userId} not found`);
      return null;
    }
    this.logger.log(
      `🔨 Disqus-blocked ${userId}: ${describeDisqusBlock(block)}`,
    );
    await this.updateSchedule(userId, block);
    await this.expiryStore.publishChange(`disqus-block:${userId}:${type}`);
    return user;
  }

  // A Redis failure is logged, not thrown: the block is stored, and the periodic reconcile re-seeds the schedule.
  // A leftover expiry after a switch to MEGA is harmless: the expiry only clears blocks whose `until` has passed.
  private async updateSchedule(userId: string, block: DisqusBlock) {
    try {
      if (block.until) {
        await this.expiryStore.schedule(userId, block.until);
      } else {
        await this.expiryStore.cancel(userId);
      }
    } catch (error) {
      this.logger.error(
        `⚠️ Could not update the expiry schedule of ${userId}, the reconcile will fix it: ${error}`,
      );
    }
  }
}
