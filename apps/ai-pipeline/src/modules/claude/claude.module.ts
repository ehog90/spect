import { Module } from '@nestjs/common';

import { ClaudeOptions } from './config/claude-options';
import { anthropicProvider } from './providers/anthropic.provider';

/** The Claude client and the AI_PIPELINE_* settings. */
@Module({
  providers: [anthropicProvider, ClaudeOptions],
  exports: [anthropicProvider, ClaudeOptions],
})
export class ClaudeModule {}
