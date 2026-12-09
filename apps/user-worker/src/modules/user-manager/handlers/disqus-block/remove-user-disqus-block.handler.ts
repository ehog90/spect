import { User } from '@ehog90/spect-entities';
import { BadRequestException, Logger } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UserBlockerService } from '../../../disqus-fetcher/services/user-blocker/user-blocker.service';
import { UserModerationDaoService } from '../../../mongo/services/user-moderation-dao/user-moderation-dao.service';
import { DisqusBlockExpiryStoreService } from '../../../redis-cache/services/disqus-block-expiry-store/disqus-block-expiry-store.service';
import { RemoveUserDisqusBlockCommand } from '../../commands/remove-user-disqus-block.command';

// The owner's profile: it can't be Disqus-blocked through the API.
const OWNER_USER_ID = '278741749';

@CommandHandler(RemoveUserDisqusBlockCommand)
export class RemoveUserDisqusBlockHandler implements ICommandHandler<
  RemoveUserDisqusBlockCommand,
  User | null
> {
  private readonly logger = new Logger(RemoveUserDisqusBlockHandler.name);

  constructor(
    private readonly dao: UserModerationDaoService,
    private readonly expiryStore: DisqusBlockExpiryStoreService,
    private readonly userBlocker: UserBlockerService,
  ) {}

  async execute({
    userId,
  }: RemoveUserDisqusBlockCommand): Promise<User | null> {
    if (userId === OWNER_USER_ID) {
      this.logger.warn(`🚫 Refused to Disqus-unblock the owner's profile`);
      throw new BadRequestException("Can't Disqus-unblock own profile");
    }
    // Disqus first: if it fails, the block stays stored and the caller sees the error.
    await this.userBlocker.unblockUser(userId);
    const user = await this.dao.clearDisqusBlock(userId);
    try {
      await this.expiryStore.cancel(userId);
    } catch (error) {
      // Harmless if left behind: the expiry only clears blocks whose `until` has passed.
      this.logger.warn(`⚠️ Could not cancel the expiry of ${userId}: ${error}`);
    }
    if (!user) {
      this.logger.warn(`👻 Disqus unblock skipped: user ${userId} not found`);
      return null;
    }
    this.logger.log(`🔓 Disqus-unblocked ${userId} manually 🙌`);
    await this.expiryStore.publishChange(`disqus-unblock:${userId}`);
    return user;
  }
}
