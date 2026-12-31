import {
  AI_PIPELINE_STEPS,
  type AiPipelineStepName,
} from '@ehog90/spect-entities';
import { ForumRepositoryService } from '@ehog90/spect-db';
import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

const NONE: ReadonlySet<AiPipelineStepName> = new Set();

/**
 * Which steps are switched on for which forum (`aiPipeline` of the watched forum). Loaded before the app starts (the
 * consumers start only after `onModuleInit`) and refreshed every ten minutes, so no comment has to wait for it.
 */
@Injectable()
export class EnabledForums implements OnModuleInit {
  private readonly logger = new Logger(EnabledForums.name);
  private steps: ReadonlyMap<string, ReadonlySet<AiPipelineStepName>> =
    new Map();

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

  /** The steps switched on for the forum; empty for a forum that is not watched. */
  stepsOf(forumId: string): ReadonlySet<AiPipelineStepName> {
    return this.steps.get(forumId) ?? NONE;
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
