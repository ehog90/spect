import {
  AI_PIPELINE_STEPS,
  type AiPipelineStepName,
} from '@ehog90/spect-entities';
import { ForumRepositoryService } from '@ehog90/spect-db';
import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';

const NONE: ReadonlySet<AiPipelineStepName> = new Set();

/** Wait before loading again after a failed reload, so a signal is not lost while MongoDB is down. */
export const RELOAD_RETRY_MS = 30_000;

/**
 * Which steps are switched on for which forum (`aiPipeline` of the watched forum). Loaded before the app starts (the
 * consumers start only after `onModuleInit`), then only when `reload` is called: on the API's Redis signal that a
 * watched forum changed, and after a Redis reconnect (see `ForumChangesSubscriber`).
 */
@Injectable()
export class EnabledForums implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EnabledForums.name);
  private steps: ReadonlyMap<string, ReadonlySet<AiPipelineStepName>> =
    new Map();
  /** The running reload; a reload requested meanwhile runs once after it. */
  private loading: Promise<void> | null = null;
  private again = false;
  private retry: NodeJS.Timeout | null = null;

  constructor(private readonly forums: ForumRepositoryService) {}

  /** A failure stops the start: without the list every comment would be skipped. */
  async onModuleInit(): Promise<void> {
    await this.load();
  }

  onModuleDestroy(): void {
    this.clearRetry();
  }

  /**
   * Loads the forums again. Calls during a reload are merged into one more reload after it, which sees every change
   * signalled before it started. A failure keeps the previous list and tries again after `RELOAD_RETRY_MS`.
   */
  reload(reason: string): Promise<void> {
    if (this.loading) {
      this.again = true;
      return this.loading;
    }
    this.clearRetry();
    this.loading = (async () => {
      do {
        this.again = false;
        try {
          await this.load();
          this.logger.log(`🔄 Forums reloaded (${reason})`);
        } catch (error) {
          this.logger.warn(
            `⚠️ Could not reload the forums (${reason}), using the previous list and trying again in ` +
              `${RELOAD_RETRY_MS / 1000} s: ${(error as Error).message}`,
          );
          this.scheduleRetry(reason);
          return;
        }
      } while (this.again);
    })().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  /** The steps switched on for the forum; empty for a forum that is not watched. */
  stepsOf(forumId: string): ReadonlySet<AiPipelineStepName> {
    return this.steps.get(forumId) ?? NONE;
  }

  private scheduleRetry(reason: string): void {
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.reload(`retry after ${reason}`);
    }, RELOAD_RETRY_MS);
    this.retry.unref();
  }

  private clearRetry(): void {
    if (this.retry) {
      clearTimeout(this.retry);
      this.retry = null;
    }
  }

  private async load(): Promise<void> {
    const forums = await this.forums.getAllWatchedForums();
    const steps = new Map<string, ReadonlySet<AiPipelineStepName>>();
    for (const forum of forums) {
      const on = AI_PIPELINE_STEPS.filter(
        (step) => forum.aiPipeline?.[step] === true,
      );
      if (on.length > 0) {
        steps.set(forum.disqusId, new Set(on));
      }
    }
    this.steps = steps;
    for (const step of AI_PIPELINE_STEPS) {
      const ids = [...steps].filter(([, on]) => on.has(step)).map(([id]) => id);
      this.logger.log(`🗂️ ${step}: ${ids.join(', ') || 'no forum'}`);
    }
  }
}
