import { Module } from '@nestjs/common';

import { LocalizerOptions } from './config/localizer-options';
import { anthropicProvider } from './providers/anthropic.provider';

/** The Claude client and the LOCALIZER_* settings. */
@Module({
  providers: [anthropicProvider, LocalizerOptions],
  exports: [anthropicProvider, LocalizerOptions],
})
export class ClaudeModule {}
