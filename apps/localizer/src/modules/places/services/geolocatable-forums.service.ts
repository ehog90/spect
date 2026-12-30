import { ForumRepositoryService } from '@ehog90/spect-db';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

/**
 * Which forums are geolocatable. Loaded before the app starts (the consumers start only after `onModuleInit`) and
 * refreshed every ten minutes, so no comment has to wait for it.
 */
@Injectable()
export class GeolocatableForums implements OnModuleInit {
  private readonly logger = new Logger(GeolocatableForums.name);
  private forumIds: ReadonlySet<string> = new Set();

  constructor(private readonly forums: ForumRepositoryService) {}

  /** A failure stops the start: without the list every comment would be skipped. */
  async onModuleInit(): Promise<void> {
    await this.load();
  }

  @Cron(CronExpression.EVERY_10_MINUTES, { name: 'refresh-forums' })
  async refresh(): Promise<void> {
    try {
      await this.load();
    } catch (error) {
      this.logger.warn(
        `⚠️ Could not refresh the forums, using the previous list: ${(error as Error).message}`,
      );
    }
  }

  has(forumId: string): boolean {
    return this.forumIds.has(forumId);
  }

  private async load(): Promise<void> {
    const forums = await this.forums.getAllWatchedForums();
    this.forumIds = new Set(
      forums
        .filter((forum) => forum.geolocatable === true)
        .map((forum) => forum.disqusId),
    );
    this.logger.log(
      `🗺️ Geolocatable forums: ${[...this.forumIds].join(', ') || 'none'}`,
    );
  }
}
